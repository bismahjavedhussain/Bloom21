/**
 * Privacy & access-control tests (HTTP level, several users).
 *   node tests/e2e/security.cjs
 * Every request carries b21_langs=en (as a browser that finished the welcome screen would).
 */
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, TEST_PIN, COLLAB_CODE, staffPassword, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Security & privacy");
const LANGS = "b21_langs=en";

/** Number + PIN (staff: the staff password), as /join does (lib/pin.ts). Returns the raw response. */
const signInRes = (phone, pin) => fetch(`${BASE}/api/auth/signin`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, pin }) });
async function signInCookie(phone) {
  const staff = phone === DEMO.admin || phone === DEMO.healthWorker;
  const res = await signInRes(phone, staff ? staffPassword(phone) : TEST_PIN);
  // the session, and this phone's key to the account's sealed chats (lib/chatkey.ts): without it the session is
  // signed out (the shared demo families have no key)
  const got = res.headers.getSetCookie().map((c) => c.split(";")[0]);
  const cookie = got.find((c) => c.startsWith("b21_session="));
  if (!cookie) throw new Error(`no session for ${phone}`);
  return [cookie, got.find((c) => c.startsWith("b21_ck="))].filter(Boolean).join("; ");
}
const jar = (cookie) => [LANGS, cookie].filter(Boolean).join("; ");
const get = (path, cookie) => fetch(`${BASE}${path}`, { headers: { cookie: jar(cookie) }, redirect: "manual" });
const send = (method, path, body, cookie) => fetch(`${BASE}${path}`, { method, headers: { "Content-Type": "application/json", cookie: jar(cookie) }, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
const isRedirect = (res) => [302, 303, 307, 308].includes(res.status);

(async () => {
  const fatima = await signInCookie(DEMO.newMother); // parent of Hamza
  const ayesha = await signInCookie(DEMO.mentor); // parent of Ali
  const lhw = await signInCookie(DEMO.healthWorker);
  const ali = await prisma.child.findFirst({ where: { name: "Ali" }, include: { careTasks: true } });

  // --- the session cookie
  const raw = (await signInRes(DEMO.mentor, TEST_PIN)).headers.getSetCookie().find((c) => c.startsWith("b21_session=")) || "";
  r.check("The session cookie is httpOnly and SameSite=Lax (scripts can't read it)", /HttpOnly/i.test(raw) && /SameSite=Lax/i.test(raw));
  const maxAge = Number((raw.match(/Max-Age=(\d+)/i) || [])[1] || 0);
  r.check("Sign-in is remembered for a year (Max-Age 365 days)", maxAge >= 364 * 86400, `${Math.round(maxAge / 86400)} days`);
  const ck = (await signInRes(DEMO.healthWorker, staffPassword(DEMO.healthWorker))).headers.getSetCookie().find((c) => c.startsWith("b21_ck=")) || "";
  r.check("The chat-key cookie is httpOnly too, and lasts as long as the session", /HttpOnly/i.test(ck) && Number((ck.match(/Max-Age=(\d+)/i) || [])[1] || 0) >= 364 * 86400);

  // --- child records
  r.check("A parent can open their own child's record", (await get(`/child/${ali.id}`, ayesha)).status === 200);
  r.check("A parent CANNOT open another family's child record", (await get(`/child/${ali.id}`, fatima)).status === 404);
  const anon = await get(`/child/${ali.id}`);
  const anonBody = await anon.text();
  r.check("Signed-out visitors are sent to sign in and see no personal details", isRedirect(anon) && /^\/join/.test(new URL(anon.headers.get("location"), BASE).pathname) && !anonBody.includes("03002222222") && !anonBody.includes(ali.registryNo), `${anon.status} → ${anon.headers.get("location")}`);
  r.check("A health worker can open any record (to follow up)", (await get(`/child/${ali.id}`, lhw)).status === 200);

  // --- care tasks
  const task = ali.careTasks[0];
  r.check("A parent CANNOT tick off another family's checkup", (await send("PATCH", `/api/care/${task.id}`, { status: "done" }, fatima)).status === 403);
  r.check("Signed-out visitors cannot change checkups", (await send("PATCH", `/api/care/${task.id}`, { status: "done" })).status === 401);
  const own = await send("PATCH", `/api/care/${task.id}`, { status: task.status === "done" ? "done" : "pending" }, ayesha);
  r.check("A parent can update their own child's checkup", own.status === 200);

  // --- admin
  r.check("Parents are redirected away from the registry dashboard", isRedirect(await get("/admin", fatima)));
  r.check("Parents cannot run the Care Navigator", (await send("POST", "/api/admin/care-scan", null, fatima)).status === 403);
  const cb = await prisma.callback.findFirst();
  if (cb) r.check("Parents cannot close callbacks", (await send("POST", `/api/admin/callback/${cb.id}`, null, fatima)).status === 403);
  r.check("Health workers can run the Care Navigator", (await send("POST", "/api/admin/care-scan", null, lhw)).status === 200);

  // --- community: members only
  r.check("Signed-out visitors cannot post in the community", (await send("POST", "/api/community/newborn", { content: "hi" })).status === 401);
  r.check("Signed-out visitors cannot read the community", (await get("/api/community/newborn")).status === 401);

  // --- registration
  const reg = { dateOfBirth: "2026-12-01", sex: "female", district: "Lahore", province: "Punjab", diagnosisStatus: "suspected", knownConditions: [], motherName: "Test Mother", guardianName: "Test Mother", guardianPhone: "03219999999", relationship: "mother", consent: true };
  r.check("Signed-out visitors cannot register a child", (await send("POST", "/api/register", reg)).status === 401);
  r.check("Signed-out visitors cannot use the registration agent", (await send("POST", "/api/register/extract", { text: "baby girl born today in Lahore" })).status === 401);
  r.check("Registration without consent is refused", (await send("POST", "/api/register", { ...reg, consent: false }, lhw)).status === 400);
  r.check("Registration with a bad phone number is refused", (await send("POST", "/api/register", { ...reg, guardianPhone: "12345" }, lhw)).status === 400);
  r.check("Registration with a future birth date is refused", (await send("POST", "/api/register", { ...reg, dateOfBirth: "2099-01-01" }, lhw)).status === 400);

  // --- chat cannot use another family's child profile
  const chat = await send("POST", "/api/chat", { message: "salam", childId: ali.id }, fatima);
  await chat.text();
  r.check("Chat with another family's child id is handled safely", chat.status === 200);

  // --- breathing check cannot be attached to another family's child
  const bc = await send("POST", "/api/breathing/check", { ageMonths: 6, dangerSigns: [], tapBpm: 30, childId: ali.id }, fatima).then((x) => x.json());
  const row = bc.savedId ? await prisma.breathCheck.findUnique({ where: { id: bc.savedId } }) : null;
  r.check("A breathing check cannot be saved onto another family's child", row && row.childId === null);
  if (row) await prisma.breathCheck.delete({ where: { id: row.id } });

  // --- photo upload validation
  const badImg = await send("POST", "/api/chat", { message: "look", image: "data:text/html;base64,PHNjcmlwdD4=" }, fatima);
  r.check("Non-image 'photos' are rejected", badImg.status === 400);

  // --- Sage answers signed-in accounts only: anyone else would use up the free AI allowance every family shares,
  //     without counting towards any family's daily limit (lib/fairuse.ts). Emergency help doesn't use Sage's AI.
  const anonChat = await send("POST", "/api/chat", { message: "What is tummy time?" });
  const anonChatBody = await anonChat.json().catch(() => ({}));
  r.check("Sage's chat refuses a request without a sign-in (401)", anonChat.status === 401 && anonChatBody.code === "signin", `${anonChat.status} ${JSON.stringify(anonChatBody)}`);
  const anonEmergency = await send("POST", "/api/chat", { message: "my baby's lips are turning blue" });
  r.check("…even an emergency sentence there (emergency help is on the public SOS page, by rules on the phone)", anonEmergency.status === 401);

  // --- No sign-in codes any more (user, 2026-12-12): the old code route is gone
  const oldOtp = await send("POST", "/api/auth/otp", { phone: DEMO.mentor });
  r.check("The old 'send a code' route no longer exists (404)", oldOtp.status === 404, `status ${oldOtp.status}`);

  // --- A family account made through the real sign-up (collaboration code), so its PIN is TEST_PIN
  const victim = "03007777777";
  const nobody = `03008${String(Date.now()).slice(-6)}`; // no account; new each run (the server remembers its tries for 30 minutes)
  await prisma.user.deleteMany({ where: { phone: { in: [victim, nobody] } } });
  const made = await send("POST", "/api/auth/signup", { phone: victim, name: "E2E Victim", relationship: "mother", childSex: "female", childBorn: "2025-06", newPin: TEST_PIN, collabCode: COLLAB_CODE });
  r.check("(setup) a family account is created with a PIN", made.status === 200, `status ${made.status}`);
  const json = async (res) => ({ status: res.status, ...(await res.json()) });

  // --- Privacy: a wrong PIN and a number with no account look exactly the same (no telling who has a DS child)
  const someone = await json(await signInRes(victim, "9999"));
  const noAccount = await json(await signInRes(nobody, "9999"));
  r.check("A wrong PIN and an unknown number get the same answer", someone.status === 401 && someone.status === noAccount.status && someone.code === noAccount.code && someone.error === noAccount.error,
    `${JSON.stringify(someone)} vs ${JSON.stringify(noAccount)}`);

  // --- PIN guessing: five wrong PINs lock the account, even against the right PIN afterwards
  let fifth = null;
  for (let i = 0; i < 4; i++) fifth = await json(await signInRes(victim, String(1000 + i))); // tries 2-5
  const late = await json(await signInRes(victim, TEST_PIN));
  r.check("Five wrong PINs in a row lock the account for 30 minutes", fifth.code === "pin_locked" && fifth.minutes === 30, JSON.stringify(fifth));
  r.check("…and while locked, even the right PIN is refused", late.status === 429 && late.code === "pin_locked", JSON.stringify(late));
  let ghost = null;
  for (let i = 0; i < 4; i++) ghost = await json(await signInRes(nobody, String(5000 + i)));
  r.check("…an unknown number 'locks' after five tries too, exactly like a real account", ghost.code === "pin_locked" && ghost.minutes === 30 && ghost.status === fifth.status, JSON.stringify(ghost));
  r.check("No account was created by trying to sign in", !(await prisma.user.findUnique({ where: { phone: nobody } })));

  // --- logout ends the session
  const tmp = await signInCookie(DEMO.newMother);
  r.check("A fresh session opens the Child tab", (await get("/child", tmp)).status === 200);
  const out = await fetch(`${BASE}/api/auth/logout`, { method: "POST", headers: { cookie: jar(tmp) }, redirect: "manual" });
  r.check("Signing out leads to a path on this site, never the server's own address (behind a proxy the browser blocks that)", out.status === 303 && out.headers.get("location") === "/join", String(out.headers.get("location")));
  r.check("After signing out, the old session no longer works", isRedirect(await get("/child", tmp)));

  // cleanup test users/registrations
  await prisma.user.deleteMany({ where: { phone: { in: [victim, nobody] } } });
  await prisma.$disconnect();
  r.done();
})().catch(async (e) => { console.error("TEST CRASHED:", e); await prisma.$disconnect(); process.exit(1); });
