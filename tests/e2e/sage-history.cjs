/**
 * Sage's chat history, end to end:
 *   node tests/e2e/sage-history.cjs
 * A parent asks Sage, switches to another tab and comes back: the conversation is still there. She leaves while Sage
 * is still answering: the server finishes and saves the answer, and it appears when she returns. Past chats are
 * listed under "Chats", can be reopened and continued, and deleted. Nobody else can open them. A fresh app session
 * starts with a new chat (the old one stays in Chats). Needs Ollama (two real answers: about a minute).
 * It only deletes the conversations it created.
 */
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Sage chat history");
const tid = (id) => `[data-testid="${id}"]`;
const MARK = `H${Date.now().toString(36).toUpperCase()}`;

async function domClick(page, sel, timeout = 20000) { const el = await page.waitForSelector(sel, { timeout }); await el.evaluate((b) => b.click()); }
async function ask(page, text) {
  const input = await page.waitForSelector(tid("sage-input"), { timeout: 20000 });
  await input.type(text);
  await domClick(page, tid("sage-send"));
}
/** Waits until the newest answer is finished (its Listen buttons appear only then). */
const answered = (page, count, timeout = 180000) => page.waitForFunction((n) => {
  const cards = [...document.querySelectorAll('[data-testid="sage-answer"]')];
  return cards.length >= n && !!cards[n - 1].querySelector('[data-testid^="listen-"]');
}, { polling: 500, timeout }, count).then(() => true).catch(() => false);
async function goTab(page, id, path) {
  await domClick(page, tid(`tab-${id}`));
  await page.waitForFunction((p) => location.pathname === p, { polling: 200, timeout: 60000 }, path);
  await sleep(800);
}
/** Slow internet for the saved chats: each request for one waits `ms`. Returns a function that ends it. */
async function slowChats(page, ms) {
  const onRequest = (q) => {
    const go = () => q.continue().catch(() => {});
    if (q.method() === "GET" && /\/api\/conversations\/[^/]+$/.test(q.url())) setTimeout(go, ms); else go();
  };
  await page.setRequestInterception(true);
  page.on("request", onRequest);
  return async () => { await sleep(ms + 500); page.off("request", onRequest); await page.setRequestInterception(false); };
}
const texts = (page, id) => page.$$eval(tid(id), (els) => els.map((e) => e.innerText.replace(/\s+/g, " ").trim()));

(async () => {
  const fatima = await prisma.user.findUnique({ where: { phone: DEMO.newMother } });
  const started = new Date(Date.now() - 1000);
  const { browser, close } = await launchBrowser();
  try {
    const P = await userPage(browser, DEMO.newMother, { width: 390, height: 844 });
    const Q = await userPage(browser, DEMO.mentor);
    const anon = await userPage(browser, null);
    await P.page.goto(`${BASE}/sage`, { waitUntil: "networkidle2", timeout: 120000 });
    await sleep(1500);
    r.check("Sage's welcome screen has a Chats button", !!(await P.page.$(`${tid("sage-welcome")} ${tid("sage-history")}`)));

    // 1. Ask, switch tab, come back: the conversation is still there
    const q1 = `${MARK} How can I help my baby's neck muscles get stronger at home?`;
    await ask(P.page, q1);
    const a1 = await answered(P.page, 1);
    r.check("Sage answers the first question", a1);
    const answer1 = (await texts(P.page, "sage-answer-text"))[0] || "";
    await goTab(P.page, "community", "/community");
    await goTab(P.page, "sage", "/sage");
    const back = await P.page.waitForFunction((m) => [...document.querySelectorAll('[data-testid="user-msg"]')].some((e) => e.innerText.includes(m)), { polling: 300, timeout: 20000 }, MARK).then(() => true).catch(() => false);
    const answerBack = (await texts(P.page, "sage-answer-text"))[0] || "";
    r.check("After switching tabs and coming back, the question and Sage's answer are still there", back && answerBack.slice(0, 60) === answer1.slice(0, 60), answerBack.slice(0, 70));

    // 2. Leave while Sage is still answering: the answer is finished on the server and appears on return
    await ask(P.page, "And how many times a day should we do that?");
    await sleep(1500); // the question is on its way; Sage has not finished
    await goTab(P.page, "child", "/child");
    await sleep(2000);
    const endSlow = await slowChats(P.page, 3000);
    await goTab(P.page, "sage", "/sage");
    const waitingOrDone = await P.page.waitForFunction(() => document.querySelectorAll('[data-testid="user-msg"]').length >= 2, { polling: 300, timeout: 20000 }).then(() => true).catch(() => false);
    const a2 = await answered(P.page, 2);
    const cards = await texts(P.page, "sage-answer-text");
    r.check("Leaving mid-answer doesn't lose it: back on Sage, the second answer arrives", waitingOrDone && a2 && cards.length >= 2 && !/still being prepared/i.test(cards[1] || ""), (cards[1] || "").slice(0, 70));
    const conv = await prisma.conversation.findFirst({ where: { userId: fatima.id, createdAt: { gte: started } }, include: { messages: { orderBy: { createdAt: "asc" } } }, orderBy: { createdAt: "asc" } });
    r.check("Both questions and both answers are saved in one conversation, with what's needed to redraw them", conv?.messages.length === 4 && conv.messages.filter((m) => m.role === "assistant").every((m) => !!m.view), `${conv?.messages.length} messages`);

    // 3. An emergency in a new chat comes back too (fixed text, coral card)
    await domClick(P.page, tid("sage-new"));
    await P.page.waitForSelector(tid("sage-welcome"), { timeout: 10000 });
    await endSlow();
    r.check("New chat stays a new chat, though a late reply about the old one arrives (slow internet)", !!(await P.page.$(tid("sage-welcome"))), (await texts(P.page, "user-msg")).join(" | ").slice(0, 80));
    await ask(P.page, `${MARK} my baby's lips are blue and he is breathing very fast`);
    await P.page.waitForSelector(tid("sage-emergency"), { timeout: 30000 });
    await answered(P.page, 1, 60000);
    await goTab(P.page, "doctors", "/doctors");
    await goTab(P.page, "sage", "/sage");
    const emergencyBack = await P.page.waitForSelector(tid("sage-emergency"), { timeout: 20000 }).then((e) => e.evaluate((x) => x.innerText)).catch(() => "");
    r.check("An emergency answer comes back as the coral card, with 1122", /1122/.test(emergencyBack));

    // 4. Chats: both conversations listed by their first question; reopen the first and continue it
    await domClick(P.page, tid("sage-history"));
    await P.page.waitForSelector(tid("chat-item"), { timeout: 20000 });
    const items = await P.page.$$eval(tid("chat-item"), (els) => els.map((e) => ({ id: e.dataset.conversationId, text: e.innerText.replace(/\s+/g, " ") })));
    const mine = items.filter((i) => i.text.includes(MARK));
    r.check("Chats lists both conversations, newest first, titled by their first question", mine.length === 2 && /lips are blue/.test(mine[0].text) && /neck muscles/.test(mine[1].text), mine.map((m) => m.text.slice(0, 50)).join(" | "));
    await domClick(P.page, `${tid("chat-item")}[data-conversation-id="${mine[1]?.id}"] ${tid("chat-open")}`);
    await P.page.waitForFunction(() => !document.querySelector('[data-testid="chat-history"]'), { polling: 300, timeout: 10000 }).catch(() => {});
    const reopened = await texts(P.page, "user-msg");
    r.check("Opening a past chat shows its questions and answers again", reopened.length === 2 && reopened[0].includes(MARK) && (await texts(P.page, "sage-answer-text")).length === 2);

    // 5. Delete a chat
    await domClick(P.page, tid("sage-history"));
    await P.page.waitForSelector(tid("chat-item"), { timeout: 20000 });
    await domClick(P.page, `${tid("chat-item")}[data-conversation-id="${mine[0]?.id}"] ${tid("chat-delete")}`);
    await domClick(P.page, tid("chat-delete-confirm"));
    await sleep(1200);
    const left = await P.page.$$eval(tid("chat-item"), (els) => els.map((e) => e.dataset.conversationId));
    r.check("A chat can be deleted (gone from the list and from the database)", !left.includes(mine[0]?.id) && !(await prisma.conversation.findUnique({ where: { id: mine[0]?.id || "x" } })));
    await P.page.keyboard.press("Escape");

    // 5b. Slow internet: she comes back and asks before the old chat has loaded. Her question must stay on screen.
    const endSlow2 = await slowChats(P.page, 3000);
    await goTab(P.page, "doctors", "/doctors");
    await goTab(P.page, "sage", "/sage");
    await ask(P.page, `${MARK} he is having a fit right now`);
    await endSlow2();
    const onScreen = await texts(P.page, "user-msg");
    r.check("A question asked before the old chat has loaded isn't replaced by it", onScreen.length === 1 && /fit right now/.test(onScreen[0]) && !!(await P.page.$(tid("sage-emergency"))), onScreen.join(" | ").slice(0, 120));

    // 6. Privacy: only the parent can see her chats
    const status = (page, url, method = "GET") => page.evaluate(async (u, m) => (await fetch(u, { method: m })).status, url, method);
    const other = await status(Q.page, `/api/conversations/${mine[1]?.id}`);
    const otherDelete = await status(Q.page, `/api/conversations/${mine[1]?.id}`, "DELETE");
    const otherList = await Q.page.evaluate(async () => (await (await fetch("/api/conversations")).json()).conversations.map((c) => c.id));
    await anon.page.goto(`${BASE}/emergency`, { waitUntil: "domcontentloaded" });
    const signedOut = await status(anon.page, "/api/conversations");
    r.check("Another parent can't open, delete or list her chats; signed out gets 401", other === 404 && otherDelete === 404 && !otherList.includes(mine[1]?.id) && signedOut === 401, `${other}, ${otherDelete}, ${signedOut}`);

    // 7. A fresh app session starts with a new chat; the old one waits in Chats
    const P2 = await userPage(browser, DEMO.newMother, { width: 390, height: 844 });
    await P2.page.goto(`${BASE}/sage`, { waitUntil: "networkidle2", timeout: 120000 });
    await sleep(1500);
    const fresh = !!(await P2.page.$(tid("sage-welcome")));
    await domClick(P2.page, tid("sage-history"));
    const listed = await P2.page.waitForSelector(`${tid("chat-item")}[data-conversation-id="${mine[1]?.id}"]`, { timeout: 20000 }).then(() => true).catch(() => false);
    r.check("Opening the app fresh starts a new chat, and the old one is in Chats", fresh && listed);

    // 8. The sign-in ended while Sage was open (signed out in another tab, or the account deleted on another phone).
    //    Sage's chat answers signed-in accounts only (401), so the next question opens sign-in, which returns to Sage.
    const P3 = await userPage(browser, DEMO.newMother, { width: 390, height: 844 });
    await P3.page.goto(`${BASE}/sage`, { waitUntil: "networkidle2", timeout: 120000 });
    await sleep(1500);
    await P3.page.evaluate(() => fetch("/api/auth/logout", { method: "POST" }));
    await ask(P3.page, `${MARK} What is tummy time?`);
    const toJoin = await P3.page.waitForFunction(() => location.pathname === "/join", { polling: 300, timeout: 30000 }).then(() => true).catch(() => false);
    const nextPath = (() => { try { return new URL(P3.page.url()).searchParams.get("next"); } catch { return null; } })();
    r.check("If the sign-in has ended, asking Sage opens sign-in, set to come back to Sage", toJoin && nextPath === "/sage", P3.page.url().replace(BASE, ""));

    const errs = [P, Q, anon, P2, P3].flatMap((x) => x.page.__errors);
    r.check("No page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    const del = await prisma.conversation.deleteMany({ where: { userId: fatima.id, createdAt: { gte: started } } });
    console.log(`(cleaned up ${del.count} test conversations)`);
    await prisma.$disconnect();
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
