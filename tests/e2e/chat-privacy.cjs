/**
 * Sealed chats, end to end (lib/chatkey.ts; owner, 2026-12-16: "I should not reach their chats"). A new family asks
 * Sage; the database holds only sealed text; the family's own phone reads its history without typing the PIN again;
 * a phone without the key is signed out; the registry page and call-backs never show the family's words; a PIN
 * change keeps the chats, a new phone opens them with the PIN, and a forgotten-PIN reset clears them.
 * Needs the dev server and the AI (Ollama) for one ordinary answer.
 *   node tests/e2e/chat-privacy.cjs
 * Deletes only what it created (its account under a 0392… number).
 */
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, TEST_PIN, launchBrowser, userPage, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Sealed chats");
const STAMP = String(Date.now()).slice(-7);
const PHONE = `0392${STAMP}`;
const MARK = `(chat privacy ${STAMP})`;
const Q = `What soft foods can I give my one year old? ${MARK}`;
const DANGER = `My baby's lips are turning blue right now ${MARK}`;
const PIN2 = "135791", PIN3 = "246802";

const api = (page, url, body, method = "POST") => page.evaluate(async (u, b, m) => {
  const res = await fetch(u, { method: m, headers: { "Content-Type": "application/json" }, ...(b === undefined ? {} : { body: JSON.stringify(b) }) });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* a stream */ }
  return { status: res.status, json, text };
}, url, body, method);
const ask = (page, message) => api(page, "/api/chat", { message, langs: ["en"] }); // reads the whole answer stream
async function anon(browser) { const u = await userPage(browser, null); await u.page.goto(`${BASE}/privacy`, { waitUntil: "networkidle2", timeout: 120000 }); return u; }
async function cleanup() {
  const u = await prisma.user.findUnique({ where: { phone: PHONE } });
  if (!u) return;
  await prisma.callback.deleteMany({ where: { userId: u.id } });
  await prisma.conversation.deleteMany({ where: { userId: u.id } });
  await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
}

(async () => {
  const { browser, close } = await launchBrowser();
  try {
    // ---------- a new family asks Sage ----------
    const F = await userPage(browser, PHONE); // signs up with TEST_PIN, signed in
    const a1 = await ask(F.page, Q);
    r.check("The family asks Sage and gets an answer", a1.status === 200 && /"type":"done"/.test(a1.text), String(a1.status));
    const user = await prisma.user.findUnique({ where: { phone: PHONE } });
    const msgs = await prisma.message.findMany({ where: { conversation: { userId: user.id } }, orderBy: { createdAt: "asc" } });
    r.check("The account has a chat key, stored only locked", !!user.chatKey && !!user.chatSalt);
    r.check("The question and answer are saved sealed", msgs.length >= 2 && msgs.every((m) => m.content.startsWith("enc1:")), `${msgs.length} messages`);
    r.check("…with the answer's details sealed too (only a plain urgency level)", msgs.filter((m) => m.role === "assistant").every((m) => m.view?.startsWith("enc1:") && m.triage?.startsWith("enc1:") && m.level === "none"));
    const plainHits = await prisma.message.count({ where: { OR: [{ content: { contains: "soft foods" } }, { view: { contains: "soft foods" } }, { texts: { contains: "soft foods" } }] } });
    r.check("Nothing in the database reads the family's words", plainHits === 0, `${plainHits} plain copies`);

    // ---------- the family's own phone reads its chats without the PIN ----------
    const list = await api(F.page, "/api/conversations", undefined, "GET");
    const conv = list.json?.conversations?.[0];
    r.check("The family's chat list shows the question (no PIN asked)", list.status === 200 && conv?.title?.includes("soft foods"), conv?.title);
    const one = await api(F.page, `/api/conversations/${conv?.id}`, undefined, "GET");
    const answer = Object.values(one.json?.conversation?.messages?.[1]?.texts || {})[0] || "";
    r.check("…and opens the whole conversation", one.json?.conversation?.messages?.[0]?.text?.includes("soft foods") && answer.length > 40);

    // ---------- a phone with the session but not the key is signed out ----------
    const cookies = await F.page.cookies();
    const session = cookies.find((c) => c.name === "b21_session");
    const N = await anon(browser);
    await N.page.setCookie({ ...session });
    r.check("The session without this phone's key counts as signed out", (await api(N.page, "/api/conversations", undefined, "GET")).status === 401);
    await N.page.setCookie({ name: "b21_ck", value: Buffer.alloc(32, 7).toString("base64url"), url: BASE });
    r.check("…and so does a made-up key", (await api(N.page, "/api/conversations", undefined, "GET")).status === 401);

    // ---------- the team never sees the family's words ----------
    const A = await userPage(browser, DEMO.admin);
    const admin = await api(A.page, "/admin", undefined, "GET");
    r.check("The registry page doesn't show the family's words", admin.status === 200 && !admin.text.includes("soft foods") && !admin.text.includes(MARK));
    const a2 = await ask(F.page, DANGER);
    r.check("(an emergency question gets the fixed emergency answer)", a2.status === 200 && /"type":"emergency"/.test(a2.text));
    const call = await prisma.callback.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
    r.check("Its call-back tells staff why to call, without the parent's words", !!call && call.reason.startsWith("EMERGENCY: Sage gave emergency advice") && !call.reason.includes(MARK) && !call.reason.includes("right now"), call?.reason.slice(0, 90));
    const sealedLevel = await prisma.message.findFirst({ where: { conversation: { userId: user.id }, role: "assistant", level: "emergency" } });
    r.check("The emergency is counted (plain level) while its text stays sealed", !!sealedLevel && sealedLevel.content.startsWith("enc1:"));

    // ---------- PIN change keeps the chats; a new phone opens them with the PIN ----------
    const ch = await api(F.page, "/api/account/pin", { currentPin: TEST_PIN, newPin: PIN2 });
    const afterChange = await api(F.page, `/api/conversations/${conv?.id}`, undefined, "GET");
    r.check("After changing the PIN the chats still open", ch.status === 200 && afterChange.json?.conversation?.messages?.[0]?.text?.includes("soft foods"));
    const P2 = await anon(browser);
    const si = await api(P2.page, "/api/auth/signin", { phone: PHONE, pin: PIN2 });
    const list2 = await api(P2.page, "/api/conversations", undefined, "GET");
    r.check("Signing in on a new phone with the PIN opens the same chats", si.status === 200 && list2.json?.conversations?.some((c) => c.title.includes("soft foods")));

    // ---------- a forgotten-PIN reset (the team's code) clears them ----------
    const made = await api(A.page, "/api/admin/reset-code", { phone: PHONE, action: "make" });
    const R = await anon(browser);
    const reset = await api(R.page, "/api/auth/reset-pin", { phone: PHONE, code: made.json?.code, newPin: PIN3 });
    const list3 = await api(R.page, "/api/conversations", undefined, "GET");
    r.check("After a forgotten-PIN reset the family is signed in with a fresh, empty chat history", reset.status === 200 && list3.status === 200 && list3.json?.conversations?.length === 0);
    r.check("…and the old chats are gone from the database (nobody could open them)", (await prisma.conversation.count({ where: { userId: user.id } })) === 0);
    r.check("Even the team that made the code never saw the chats", !(made.text || "").includes("soft foods"));

    for (const u of [F, N, A, P2, R]) await u.ctx.close();
  } catch (e) {
    r.check("Test ran without crashing", false, e.message);
  } finally {
    await cleanup().catch((e) => console.error("cleanup failed:", e.message));
    console.log("(cleaned up the test account and its chats)");
    await prisma.$disconnect();
    await close();
    r.done();
  }
})();
