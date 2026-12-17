/**
 * The community and AI safety tools Google Play asks for, end to end:
 *   node tests/e2e/play-safety.cjs
 * 0. Community rules: a new member must agree before a first post (screen and server).
 * 1. Community blocking (lib/blocks.ts): Fatima blocks Ayesha; Ayesha's messages vanish from Fatima's chat, stay hidden
 *    after a reload, in the live stream, the group API and the group list preview; Ayesha still sees her own; Settings
 *    lists Ayesha and unblocking brings her messages back.
 * 2. Reporting a Sage answer (components/sage/ReportAnswer.tsx): Fatima reports an answer with a reason and a note; the
 *    registry admin sees it in /admin and marks it done; parents can't use the admin route. Needs Ollama (one answer).
 * It only deletes what it created (its posts, blocks, reports and the new member).
 */
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Play safety tools");
const tid = (id) => `[data-testid="${id}"]`;
const MARK = `PS${Date.now().toString(36).toUpperCase()}`; // base-36: a 13-digit number would be masked as a CNIC
const GROUP = "newborn";
// A number with no account: signs up as a new member (deleted at the end) to see the rules before a first post
const NEW_PHONE = `0399${String(Date.now()).slice(-7)}`;

async function domClick(page, sel, timeout = 20000) { const el = await page.waitForSelector(sel, { timeout }); await el.evaluate((b) => b.click()); }
async function openGroup(page) {
  await page.goto(`${BASE}/community/${GROUP}`, { waitUntil: "networkidle2", timeout: 120000 });
  await page.waitForSelector(tid("community-input"), { timeout: 60000 });
  await page.waitForFunction(() => document.querySelector('[data-testid="community-chat"]')?.getAttribute("data-live") === "on", { polling: 300, timeout: 20000 }).catch(() => null);
  await sleep(1500);
}
async function post(page, text) {
  const input = await page.waitForSelector(tid("community-input"));
  await input.click({ clickCount: 3 });
  await input.type(text);
  await domClick(page, tid("community-send"));
  await page.waitForFunction(() => document.querySelector('[data-testid="community-input"]')?.value === "", { polling: 300, timeout: 60000 }).catch(() => null);
}
const sees = (page, text) => page.evaluate((t) => document.body.innerText.includes(t), text);
async function waitSee(page, text, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await sees(page, text)) return true; await sleep(250); }
  return false;
}
const api = (page, path, init) => page.evaluate(async (p, i) => {
  const res = await fetch(p, i ? { ...i, headers: { "Content-Type": "application/json" } } : undefined);
  let body = null; try { body = await res.json(); } catch { /* not JSON */ }
  return { status: res.status, body };
}, path, init || null);

(async () => {
  const ayesha = await prisma.user.findUnique({ where: { phone: DEMO.mentor } });
  const fatima = await prisma.user.findUnique({ where: { phone: DEMO.newMother } });
  const started = new Date(Date.now() - 1000);
  // A block left by an earlier, interrupted run would hide the messages this run checks for.
  await prisma.block.deleteMany({ where: { blockerId: fatima.id, blockedId: ayesha.id } });
  const { browser, close } = await launchBrowser();
  try {
    const A = await userPage(browser, DEMO.mentor);
    const F = await userPage(browser, DEMO.newMother, { width: 390, height: 844 });
    F.page.on("dialog", (d) => d.accept()); // the "Block Ayesha?" confirm

    // ---------- 0. Community rules before a first post (a new member) ----------
    const N = await userPage(browser, NEW_PHONE, { width: 360, height: 780 }, { rules: false });
    await N.page.goto(`${BASE}/community/${GROUP}`, { waitUntil: "networkidle2", timeout: 120000 });
    await sleep(1500);
    r.check("A new member sees the rules instead of the message box", !!(await N.page.$(tid("rules-open"))) && !(await N.page.$(tid("community-input"))));
    const early = await api(N.page, `/api/community/${GROUP}`, { method: "POST", body: JSON.stringify({ content: `${MARK} before the rules` }) });
    r.check("The server refuses a post before the rules are agreed", early.status === 403 && early.body?.code === "rules", String(early.status));
    const earlyVoice = await N.page.evaluate(async (g) => (await fetch(`/api/community/${g}/voice`, { method: "POST", body: new FormData() })).status, GROUP);
    r.check("…and a voice note", earlyVoice === 403, String(earlyVoice));
    await domClick(N.page, tid("rules-open"));
    await N.page.waitForSelector(tid("rules-sheet"), { timeout: 10000 });
    const nRules = await N.page.$$eval(`${tid("rules-sheet")} li`, (els) => els.length);
    r.check("The rules sheet lists the rules", nRules === 6, String(nRules));
    await sleep(500); // past the sheet's focus step, which once scrolled it down to "I agree"
    const atTop = await N.page.$eval('[role="dialog"]', (d) => ({ top: d.scrollTop, scrolls: d.scrollHeight > d.clientHeight }));
    r.check("The rules open at their top, not at the \"I agree\" button", atTop.top === 0, `scrollTop ${atTop.top}${atTop.scrolls ? ", the sheet scrolls" : ""}`);
    await domClick(N.page, tid("rules-agree"));
    const box = await N.page.waitForSelector(tid("community-input"), { timeout: 10000 }).then(() => true).catch(() => false);
    r.check("After \"I agree\" the message box appears", box);
    const newUser = await prisma.user.findUnique({ where: { phone: NEW_PHONE } });
    r.check("The agreement is saved", !!newUser?.communityRulesAt);
    const m0 = `${MARK} first post after the rules`;
    await post(N.page, m0);
    r.check("The new member can post now", await waitSee(N.page, m0));
    await N.page.goto(`${BASE}/community/${GROUP}`, { waitUntil: "networkidle2", timeout: 120000 });
    r.check("The rules aren't asked again", !!(await N.page.waitForSelector(tid("community-input"), { timeout: 20000 }).catch(() => null)) && !(await N.page.$(tid("rules-open"))));

    // ---------- 1. Blocking ----------
    await openGroup(A.page);
    await openGroup(F.page);
    const m1 = `${MARK} first message from Ayesha`;
    await post(A.page, m1);
    r.check("Fatima sees Ayesha's message before blocking", await waitSee(F.page, m1));

    const blockBtn = await F.page.evaluate((t) => {
      const row = [...document.querySelectorAll("[data-post-id]")].find((d) => d.innerText.includes(t));
      const b = row?.querySelector('[data-testid="block-member"]');
      return b ? b.getAttribute("aria-label") : null;
    }, m1);
    r.check("A Block button sits under another member's message", !!blockBtn, blockBtn || "missing");
    const ownBlock = await A.page.evaluate((t) => {
      const row = [...document.querySelectorAll("[data-post-id]")].find((d) => d.innerText.includes(t));
      return !!row?.querySelector('[data-testid="block-member"]');
    }, m1);
    r.check("No Block button under your own message", !ownBlock);

    await F.page.evaluate((t) => {
      const row = [...document.querySelectorAll("[data-post-id]")].find((d) => d.innerText.includes(t));
      row.querySelector('[data-testid="block-member"]').click();
    }, m1);
    await F.page.waitForFunction((t) => !document.body.innerText.includes(t), { polling: 300, timeout: 10000 }, m1).catch(() => null);
    r.check("After blocking, Ayesha's message disappears at once", !(await sees(F.page, m1)));
    const notice = await F.page.$eval(tid("community-notice"), (e) => e.innerText).catch(() => "");
    r.check("Fatima is told how to unblock", /Settings/.test(notice), notice.replace(/\s+/g, " ").slice(0, 90));
    const row = await prisma.block.findUnique({ where: { blockerId_blockedId: { blockerId: fatima.id, blockedId: ayesha.id } } });
    r.check("The block is saved", !!row);

    const m2 = `${MARK} second message from Ayesha`;
    await post(A.page, m2);
    r.check("Ayesha still sees her own messages", await waitSee(A.page, m2));
    r.check("Ayesha's new message doesn't reach Fatima live", !(await waitSee(F.page, m2, 6000)));
    await openGroup(F.page);
    r.check("After a reload Fatima still doesn't see Ayesha's messages", !(await sees(F.page, m1)) && !(await sees(F.page, m2)));
    const list = await api(F.page, `/api/community/${GROUP}`);
    r.check("The group API leaves Ayesha's posts out for Fatima", list.status === 200 && !list.body.some((p) => p.userId === ayesha.id), `${list.status}, ${Array.isArray(list.body) ? list.body.length : "?"} posts`);
    const forA = await api(A.page, `/api/community/${GROUP}`);
    r.check("Others still get Ayesha's posts", forA.status === 200 && forA.body.some((p) => (p.content || "").includes(m2)));
    await F.page.goto(`${BASE}/community`, { waitUntil: "networkidle2", timeout: 120000 });
    r.check("The group list preview doesn't show Ayesha's message to Fatima", !(await sees(F.page, m2)));
    const self = await api(F.page, "/api/blocks", { method: "POST", body: JSON.stringify({ userId: fatima.id }) });
    r.check("You can't block yourself", self.status === 400);
    const anon = await userPage(browser, null);
    await anon.page.goto(`${BASE}/privacy`, { waitUntil: "domcontentloaded", timeout: 120000 }); // a public page, so fetch has an origin
    const anonRes = await api(anon.page, "/api/blocks", { method: "POST", body: JSON.stringify({ userId: ayesha.id }) }).catch(() => ({ status: 0 }));
    r.check("Signed-out visitors can't block", anonRes.status === 401, String(anonRes.status));

    await F.page.goto(`${BASE}/settings`, { waitUntil: "networkidle2", timeout: 120000 });
    await sleep(1200);
    const listed = await F.page.$$eval(tid("blocked-member"), (els) => els.map((e) => e.innerText.replace(/\s+/g, " ").trim())).catch(() => []);
    r.check("Settings lists the blocked member", listed.some((t) => t.includes(ayesha.name || "")), listed.join(" | ") || "no list");
    await domClick(F.page, tid("unblock"));
    await F.page.waitForFunction(() => !document.querySelector('[data-testid="blocked-members"]'), { polling: 300, timeout: 10000 }).catch(() => null);
    r.check("Unblock empties the list", !(await F.page.$(tid("blocked-members"))));
    r.check("The block is removed", !(await prisma.block.findUnique({ where: { blockerId_blockedId: { blockerId: fatima.id, blockedId: ayesha.id } } })));
    await openGroup(F.page);
    r.check("After unblocking, Ayesha's messages are back", (await sees(F.page, m1)) && (await sees(F.page, m2)));

    // ---------- 2. Reporting a Sage answer ----------
    await F.page.goto(`${BASE}/sage`, { waitUntil: "networkidle2", timeout: 120000 });
    await sleep(1500);
    const q = `${MARK} What is tummy time?`;
    const input = await F.page.waitForSelector(tid("sage-input"), { timeout: 20000 });
    await input.type(q);
    await domClick(F.page, tid("sage-send"));
    const done = await F.page.waitForFunction(() => {
      const c = [...document.querySelectorAll('[data-testid="sage-answer"]')].at(-1);
      return !!c?.querySelector('[data-testid^="listen-"]');
    }, { polling: 500, timeout: 240000 }).then(() => true).catch(() => false);
    r.check("Sage answers (Ollama)", done);
    r.check("The answer has a Report button", !!(await F.page.$(tid("answer-report"))));
    await domClick(F.page, tid("answer-report"));
    await F.page.waitForSelector(tid("answer-report-sheet"), { timeout: 10000 });
    const disabled = await F.page.$eval(tid("report-send"), (b) => b.disabled);
    r.check("Send waits until a reason is picked", disabled);
    await domClick(F.page, tid("report-reason-unsafe"));
    const note = `${MARK} note from the test`;
    await (await F.page.$(tid("report-note"))).type(note);
    await domClick(F.page, tid("report-send"));
    const sent = await F.page.waitForSelector(tid("answer-reported"), { timeout: 15000 }).then(() => true).catch(() => false);
    r.check("The family sees that the report was sent", sent);
    const rep = await prisma.answerReport.findFirst({ where: { userId: fatima.id, note }, orderBy: { createdAt: "desc" } });
    r.check("The report is saved with the reason, question and answer", !!rep && rep.reason === "unsafe" && (rep.question || "").includes(MARK) && rep.answer.length > 40,
      rep ? `${rep.reason}, answer ${rep.answer.length} chars, chat ${rep.conversationId ? "linked" : "not linked"}` : "none");
    r.check("The report is linked to the family's chat", !!rep?.conversationId);
    const bad = await api(F.page, "/api/answer-report", { method: "POST", body: JSON.stringify({ reason: "nonsense", answer: "x" }) });
    r.check("An unknown reason is refused", bad.status === 400);
    const forged = await api(F.page, "/api/answer-report", { method: "POST", body: JSON.stringify({ reason: "other", answer: `${MARK} forged`, conversationId: "not-mine" }) });
    const forgedRow = await prisma.answerReport.findFirst({ where: { answer: `${MARK} forged` } });
    r.check("Someone else's chat id is not kept", forged.status === 200 && forgedRow && forgedRow.conversationId === null);
    const parentDone = await api(F.page, `/api/admin/answer-report/${rep?.id}`, { method: "POST" });
    r.check("A parent can't use the admin route", parentDone.status === 403);

    const Ad = await userPage(browser, DEMO.admin, { width: 1200, height: 1000 });
    await Ad.page.goto(`${BASE}/admin`, { waitUntil: "networkidle2", timeout: 120000 });
    await sleep(1500);
    const shown = await Ad.page.$eval(`[data-report-id="${rep?.id}"]`, (e) => e.innerText).catch(() => "");
    r.check("The admin sees the report with the family's note", shown.includes(note) && shown.includes(MARK));
    await domClick(Ad.page, `[data-report-id="${rep?.id}"] ${tid("answer-report-done")}`);
    await Ad.page.waitForFunction((id) => !document.querySelector(`[data-report-id="${id}"]`), { polling: 300, timeout: 15000 }, rep?.id).catch(() => null);
    const after = await prisma.answerReport.findUnique({ where: { id: rep?.id || "" } });
    r.check("Done closes the report", after?.status === "done" && !(await Ad.page.$(`[data-report-id="${rep?.id}"]`)), after?.reviewedBy || "");
    const HW = await userPage(browser, DEMO.healthWorker, { width: 1200, height: 1000 });
    await HW.page.goto(`${BASE}/admin`, { waitUntil: "networkidle2", timeout: 120000 });
    r.check("Health workers don't see reported answers (families' questions)", !(await HW.page.$(tid("answer-reports"))));

    const errors = [A, F, Ad, HW].flatMap((u) => u.page.__errors);
    r.check("No page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  } catch (e) {
    r.check("Test ran without crashing", false, e.message);
  } finally {
    await close();
    await prisma.block.deleteMany({ where: { blockerId: fatima.id, blockedId: ayesha.id } });
    await prisma.answerReport.deleteMany({ where: { createdAt: { gte: started }, OR: [{ note: { contains: MARK } }, { answer: { contains: MARK } }, { question: { contains: MARK } }] } });
    await prisma.post.deleteMany({ where: { content: { contains: MARK } } });
    // the new member: its chats first (they're sealed, so the MARK search below can't find them), then the account
    const member = await prisma.user.findUnique({ where: { phone: NEW_PHONE }, select: { id: true } });
    if (member) await prisma.conversation.deleteMany({ where: { userId: member.id } });
    await prisma.user.deleteMany({ where: { phone: NEW_PHONE } }); // sessions cascade
    const convs = await prisma.message.findMany({ where: { content: { contains: MARK } }, select: { conversationId: true } });
    await prisma.conversation.deleteMany({ where: { id: { in: [...new Set(convs.map((c) => c.conversationId))] } } });
    await prisma.$disconnect();
    r.done();
  }
})();
