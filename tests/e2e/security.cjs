/**
 * Privacy & access-control tests (HTTP level, several users).
 *   node tests/e2e/security.cjs
 * Every request carries b21_langs=en (as a browser that finished the welcome screen would).
 */
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, TEST_PIN, staffPassword, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Security & privacy");
const LANGS = "b21_langs=en";

async function signInCookie(phone) {
  const otp = (body) => fetch(`${BASE}/api/auth/otp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const a = await otp({ phone }).then((x) => x.json());
  let res = await otp({ phone, code: a.devCode });
  // After the code: the staff password (staff) or the PIN (families), as helpers.signIn does (lib/pin.ts)
  const step = await res.clone().json().catch(() => ({}));
  if (step.needsNewPin) res = await otp({ phone, code: a.devCode, newPin: TEST_PIN });
  else if (step.needsPin) res = await otp({ phone, code: a.devCode, pin: step.staff ? staffPassword() : TEST_PIN });
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).find((c) => c.startsWith("b21_session="));
  if (!cookie) throw new Error(`no session for ${phone}`);
  return cookie;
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
  const raw = await (async () => {
    const a = await fetch(`${BASE}/api/auth/otp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: DEMO.mentor }) }).then((x) => x.json());
    const res = await fetch(`${BASE}/api/auth/otp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: DEMO.mentor, code: a.devCode }) });
    return res.headers.getSetCookie().find((c) => c.startsWith("b21_session=")) || "";
  })();
  r.check("The session cookie is httpOnly and SameSite=Lax (scripts can't read it)", /HttpOnly/i.test(raw) && /SameSite=Lax/i.test(raw));
  const maxAge = Number((raw.match(/Max-Age=(\d+)/i) || [])[1] || 0);
  r.check("Sign-in is remembered for a year (Max-Age 365 days)", maxAge >= 364 * 86400, `${Math.round(maxAge / 86400)} days`);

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

  // --- OTP brute force: after 5 wrong codes the code must stop working
  const victim = "03007777777";
  const otp = await fetch(`${BASE}/api/auth/otp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: victim }) }).then((x) => x.json());
  for (let i = 0; i < 6; i++) await send("POST", "/api/auth/otp", { phone: victim, code: String(100000 + i) });
  const late = await send("POST", "/api/auth/otp", { phone: victim, code: otp.devCode });
  r.check("A sign-in code stops working after repeated wrong guesses", late.status !== 200, `status ${late.status}`);

  // --- logout ends the session
  const tmp = await signInCookie(DEMO.newMother);
  r.check("A fresh session opens the Child tab", (await get("/child", tmp)).status === 200);
  await fetch(`${BASE}/api/auth/logout`, { method: "POST", headers: { cookie: jar(tmp) }, redirect: "manual" });
  r.check("After signing out, the old session no longer works", isRedirect(await get("/child", tmp)));

  // cleanup test users/registrations
  await prisma.otp.deleteMany({ where: { phone: victim } });
  await prisma.user.deleteMany({ where: { phone: victim } });
  await prisma.$disconnect();
  r.done();
})().catch(async (e) => { console.error("TEST CRASHED:", e); await prisma.$disconnect(); process.exit(1); });
