/**
 * The Sage helper on every screen, and Sage's chats panel on desktop (user, 2026-12-11).
 *   node tests/e2e/sage-helper.cjs
 * Signed in as the demo new mother. Asks the real assistant two questions through the helper (an app question and a
 * danger sign); deletes only the conversations this test creates.
 */
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Sage helper & chats panel");
const tid = (id) => `[data-testid='${id}']`;
const box = (page, sel) => page.$eval(sel, (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), right: Math.round(b.right), bottom: Math.round(b.bottom) }; }).catch(() => null);
const APP_Q = "How do I save my appointment?";
const DANGER_Q = "My baby's lips are turning blue";

(async () => {
  const { browser, close } = await launchBrowser();
  const startedAt = new Date();
  const mother = await prisma.user.findUnique({ where: { phone: DEMO.newMother } });
  try {
    // ---------------------------------------------------------------- phone
    const { page } = await userPage(browser, DEMO.newMother, { width: 390, height: 844 });
    await page.goto(`${BASE}/doctors`, { waitUntil: "networkidle2", timeout: 120000 });
    await page.waitForSelector(tid("helper-orb"), { timeout: 20000 });
    r.check("The Sage orb is on the Doctors screen", true);
    const bubble = await page.waitForSelector(tid("helper-bubble"), { timeout: 8000 }).then(() => page.$eval(tid("helper-bubble"), (e) => e.innerText)).catch(() => "");
    r.check("…with a thought bubble: 'Have a question? Ask Sage now!'", /Have a question\? Ask Sage now!/.test(bubble), bubble.replace(/\s+/g, " "));
    const orb = await box(page, tid("helper-orb")), tab = await box(page, tid("tabbar"));
    r.check("The orb sits bottom-right, above the tab bar", !!orb && !!tab && orb.right > 390 - 40 && orb.bottom <= tab.y, JSON.stringify({ orb, tabTop: tab?.y }));
    await page.$eval(tid("helper-bubble-close"), (b) => b.click());
    await sleep(300);
    r.check("The bubble can be closed", !(await page.$(tid("helper-bubble"))));
    await page.goto(`${BASE}/community`, { waitUntil: "networkidle2" });
    r.check("A new screen shows the bubble again (Community)", await page.waitForSelector(tid("helper-bubble"), { timeout: 8000 }).then(() => true).catch(() => false));
    await page.goto(`${BASE}/doctors`, { waitUntil: "networkidle2" });
    await sleep(3500);
    r.check("…but one screen doesn't repeat it in the same visit", !(await page.$(tid("helper-bubble"))));
    for (const p of ["/sage", "/emergency"]) {
      await page.goto(`${BASE}${p}`, { waitUntil: "networkidle2" });
      await sleep(1500);
      r.check(`No helper on ${p}`, !(await page.$(tid("helper-orb"))));
    }

    // In a group chat the orb must not cover the message box.
    await page.goto(`${BASE}/community/newborn`, { waitUntil: "networkidle2" });
    await page.waitForSelector(tid("helper-orb"), { timeout: 15000 });
    await sleep(1200);
    const orb2 = await box(page, tid("helper-orb"));
    const composerTop = await page.evaluate(() => { const el = document.querySelector("textarea, [data-testid='post-input']"); return el ? Math.round(el.closest("form, div")?.getBoundingClientRect().top ?? 9999) : 9999; });
    r.check("In a group chat the orb sits above the message box, not over Send", !!orb2 && orb2.bottom <= composerTop, JSON.stringify({ orbBottom: orb2?.bottom, composerTop }));

    // The small chat, on the Doctors screen (phone: a bottom sheet).
    await page.goto(`${BASE}/doctors`, { waitUntil: "networkidle2" });
    await sleep(1500);
    await page.$eval(tid("helper-orb"), (b) => b.click());
    await page.waitForSelector(tid("helper-chat"), { timeout: 8000 });
    const chat = await page.$eval(tid("helper-chat"), (e) => ({ modal: e.getAttribute("aria-modal"), page: document.querySelector("[data-testid='helper-page']")?.textContent || "", qs: document.querySelectorAll("[data-testid^='helper-q-']").length, w: Math.round(e.getBoundingClientRect().width), vw: document.documentElement.clientWidth }));
    r.check("Tapping the orb opens Sage's small chat, as a full-width sheet on a phone", chat.modal === "true" && chat.w >= chat.vw - 1, JSON.stringify(chat));
    r.check("…that knows the screen ('Helping with: Doctors') and offers 3 questions about it", /Helping with: Doctors/.test(chat.page) && chat.qs === 3, chat.page);

    await page.$eval(tid("helper-q-0"), (b) => b.click()); // "How do I save my appointment?"
    const guided = await page.waitForSelector(`${tid("helper-chat")} ${tid("from-guide")}`, { timeout: 240000 }).then(() => true).catch(() => false);
    await sleep(800);
    const ans = await page.$$eval(`${tid("helper-chat")} [data-testid='sage-answer-text']`, (els) => els.map((e) => e.innerText).join(" ")).catch(() => "");
    r.check("An app question is answered from Bloom 21's guide to that screen", guided);
    r.check("…naming the real buttons (Save appointment / Add an appointment)", /save appointment|add an appointment/i.test(ans), ans.replace(/\s+/g, " ").slice(0, 180));
    r.check("…with no medical sources attached", !(await page.$(`${tid("helper-chat")} #sources`)));

    await page.type(tid("helper-input"), DANGER_Q);
    await page.$eval(tid("helper-send"), (b) => b.click());
    const emergency = await page.waitForFunction(() => /1122/.test([...document.querySelectorAll("[data-testid='helper-chat'] [data-testid='sage-emergency']")].map((e) => e.innerText).join(" ")), { timeout: 60000, polling: 500 }).then(() => true).catch(() => false);
    r.check("A danger sign asked in the helper gets the fixed emergency message with 1122", emergency);

    await page.$eval(tid("helper-open-sage"), (b) => b.click());
    await page.waitForFunction((q) => location.pathname === "/sage" && [...document.querySelectorAll("[data-testid='user-msg']")].some((e) => e.innerText.includes(q)), { timeout: 30000, polling: 500 }, APP_Q).catch(() => {});
    const inSage = await page.evaluate((q) => location.pathname === "/sage" && [...document.querySelectorAll("[data-testid='user-msg']")].some((e) => e.innerText.includes(q)), APP_Q);
    r.check("'Open in Sage' continues the same conversation in Sage", inSage);

    // Urdu first: everything mirrors, so the orb moves to the bottom-left.
    const ur = await userPage(browser, DEMO.newMother, { width: 390, height: 844 }, { langs: "ur" });
    await ur.page.goto(`${BASE}/doctors`, { waitUntil: "networkidle2", timeout: 120000 });
    await ur.page.waitForSelector(tid("helper-orb"), { timeout: 20000 });
    const urOrb = await box(ur.page, tid("helper-orb"));
    const urBubble = await ur.page.waitForSelector(tid("helper-bubble"), { timeout: 8000 }).then(() => ur.page.$eval(tid("helper-bubble"), (e) => e.innerText)).catch(() => "");
    r.check("Urdu first: the orb is bottom-left (mirrored like the rest of the screen)", !!urOrb && urOrb.x < 60, JSON.stringify(urOrb));
    r.check("…and the bubble is in Urdu: «کوئی سوال ہے؟ ابھی سیج سے پوچھیں!»", urBubble.includes("کوئی سوال ہے؟") && !/[A-Za-z]{3}/.test(urBubble), urBubble.replace(/\s+/g, " "));

    // ---------------------------------------------------------------- desktop
    const d = await userPage(browser, DEMO.newMother, { width: 1366, height: 900 });
    await d.page.goto(`${BASE}/doctors`, { waitUntil: "networkidle2", timeout: 120000 });
    await d.page.waitForSelector(tid("helper-orb"), { timeout: 20000 });
    // Warm redesign v3 (user, 2026-12-11): the app is a centred phone-width frame on wide screens, tabs inside it.
    const frame = await box(d.page, tid("app-frame"));
    const bar = await box(d.page, tid("tabbar"));
    r.check("Desktop: the app sits in a centred frame no wider than 480px", !!frame && frame.w <= 480 && Math.abs(frame.x + frame.w / 2 - 683) <= 12, JSON.stringify(frame));
    r.check("…with the bottom tab bar inside the frame, the Doctors tab marked as current", !!bar && bar.x >= frame.x - 1 && bar.right <= frame.right + 1 && (await d.page.$$eval("[data-testid^='tab-']", (els) => els.length)) === 4 && (await d.page.$eval(tid("tab-doctors"), (e) => e.getAttribute("aria-current"))) === "page", JSON.stringify(bar));
    await d.page.$eval(tid("helper-orb"), (b) => b.click());
    await d.page.waitForSelector(tid("helper-chat"), { timeout: 8000 });
    const panel = await box(d.page, tid("helper-chat"));
    r.check("Desktop: the small chat opens as a sheet inside the frame", !!panel && panel.x >= frame.x - 1 && panel.right <= frame.right + 1 && panel.bottom >= 900 - 4, JSON.stringify(panel));
    await d.page.keyboard.press("Escape");
    await sleep(400);
    r.check("Esc closes it", !(await d.page.$(tid("helper-chat"))));

    // Sage's chats panel.
    await d.page.goto(`${BASE}/sage`, { waitUntil: "networkidle2", timeout: 120000 });
    await d.page.waitForSelector(tid("chat-panel"), { timeout: 20000 });
    const cp = await box(d.page, tid("chat-panel"));
    r.check("Desktop Sage: the chats have a panel of their own, to the left of the frame", !!cp && cp.right <= frame.x - 8 && cp.w >= 280, JSON.stringify(cp));
    await d.page.waitForSelector(tid("panel-chat-open"), { timeout: 15000 });
    await d.page.$eval(tid("panel-chat-open"), (b) => b.click());
    const opened = await d.page.waitForSelector(tid("user-msg"), { timeout: 15000 }).then(() => true).catch(() => false);
    const current = await d.page.$eval(`${tid("panel-chat-item")}[data-current]`, () => true).catch(() => false);
    r.check("Clicking a chat opens it, and the panel marks it as the open one", opened && current);
    const chatsBtnHidden = await d.page.$eval(tid("sage-history"), (b) => getComputedStyle(b).display === "none").catch(() => true);
    r.check("While the panel is open, the Chats button isn't repeated", chatsBtnHidden);
    await d.page.$eval(tid("chat-panel-close"), (b) => b.click());
    await sleep(400);
    r.check("The panel can be closed…", !(await d.page.$(tid("chat-panel"))));
    await d.page.reload({ waitUntil: "networkidle2" });
    await sleep(1500);
    r.check("…and stays closed after a reload (remembered)", !(await d.page.$(tid("chat-panel"))));
    await d.page.$eval(tid("sage-history"), (b) => b.click());
    r.check("The Chats button opens it again", await d.page.waitForSelector(tid("chat-panel"), { timeout: 8000 }).then(() => true).catch(() => false));
    const cp2 = await box(d.page, tid("chat-panel"));
    const frame2 = await box(d.page, tid("app-frame"));
    r.check("The panel never covers the conversation (it sits outside the frame)", !!cp2 && !!frame2 && cp2.right <= frame2.x, `${JSON.stringify(cp2)} / ${JSON.stringify(frame2)}`);

    const errs = [page, ur.page, d.page].flatMap((p) => p.__errors || []);
    r.check("No page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    if (mother) {
      const convs = await prisma.conversation.findMany({ where: { userId: mother.id, createdAt: { gte: startedAt }, messages: { some: { role: "user", content: { in: [APP_Q, DANGER_Q] } } } }, select: { id: true } });
      const del = await prisma.conversation.deleteMany({ where: { id: { in: convs.map((c) => c.id) } } });
      // the call-back says why to call, never the parent's words (lib/agent/assistant.ts)
      await prisma.callback.deleteMany({ where: { userId: mother.id, createdAt: { gte: startedAt }, reason: { startsWith: "EMERGENCY: Sage gave emergency advice" } } }).catch(() => null);
      console.log(`(cleaned up ${del.count} test conversation(s))`);
    }
    await prisma.$disconnect();
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
