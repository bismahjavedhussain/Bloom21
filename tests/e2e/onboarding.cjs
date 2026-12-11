/**
 * Onboarding and remembered sign-in, as a family meets them: languages first → create an account → code → Sage;
 * still signed in after closing and reopening the browser; the session slides; the gates; errors; sign-out.
 *   node tests/e2e/onboarding.cjs
 * Creates one new account (deleted at the end) and restores the demo users' language settings it touches.
 */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, TEST_PIN, staffPassword, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Onboarding & sign-in");
const NEW_PHONE = "03215550202";
const NAME = "E2E Onboard Mother";
const tid = (id) => `[data-testid='${id}']`;
const click = async (page, id) => (await page.waitForSelector(tid(id), { timeout: 20000 })).evaluate((b) => b.click());
const settle = () => sleep(1200); // fresh pages: let React attach its handlers
const pathOf = (page) => new URL(page.url()).pathname;
const DAY = 86400000;

/** The code step of /join: read the demo code shown on screen, type it, verify. */
async function enterCode(page, code) {
  await page.waitForSelector(tid("join-code"), { timeout: 20000 });
  const shown = code || (await page.$eval(tid("dev-code"), (e) => (e.innerText.match(/\d{6}/) || [])[0]).catch(() => null));
  await page.type(tid("join-code"), shown || "");
  await click(page, "join-verify");
  return shown;
}
/**
 * The PIN step after the code (lib/pin.ts), if it appears: a new account creates TEST_PIN, an account with a PIN
 * gives it, staff give the staff password. Returns the mode shown ("create" | "enter" | "staff"), or null (no step:
 * e.g. the shared demo family accounts in demo mode).
 */
async function answerPin(page) {
  const step = await page.waitForSelector(tid("join-pin-step"), { timeout: 8000 }).catch(() => null);
  if (!step) return null;
  const mode = await step.evaluate((e) => e.dataset.mode);
  await sleep(300);
  await page.type(tid("join-pin"), mode === "staff" ? staffPassword() : TEST_PIN);
  if (mode === "create") await page.type(tid("join-pin2"), TEST_PIN);
  await click(page, "join-pin-submit");
  return mode;
}
async function signInViaJoin(page, phone, next) {
  await page.goto(`${BASE}/join${next ? `?next=${encodeURIComponent(next)}` : ""}`, { waitUntil: "networkidle2", timeout: 120000 });
  await settle();
  await click(page, "mode-back");
  await page.type(tid("join-phone"), phone);
  await click(page, "join-submit");
  await enterCode(page);
  return answerPin(page);
}
const waitPath = (page, re, ms = 30000) => page.waitForFunction((src) => new RegExp(src).test(location.pathname), { polling: 300, timeout: ms }, re.source).then(() => true).catch(() => false);

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "bloom21-onboarding-"));
  const restore = await prisma.user.findMany({ where: { phone: { in: [DEMO.newMother, DEMO.healthWorker] } }, select: { id: true, language: true } });
  let b1 = null, b2 = null, others = null;
  try {
    // ------------------------------------------------- A. first visit, in a browser whose profile we keep
    b1 = await launchBrowser({ profile });
    const page = await b1.browser.newPage(); // the default context: its cookies persist in the profile
    page.__errors = []; page.on("pageerror", (e) => page.__errors.push(e.message));
    await page.setViewport({ width: 390, height: 844 });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle2", timeout: 120000 });
    r.check("A first visit opens the language screen", pathOf(page) === "/welcome", pathOf(page));
    await settle();
    const urCard = await page.$eval(tid("lang-ur"), (e) => e.innerText).catch(() => "");
    r.check("Each language is offered in its own script (اردو for Urdu)", urCard.includes("اردو"));
    // English or Urdu, one of them; no Roman Urdu on screen (user, 2026-12-11)
    r.check("Only English and Urdu are offered (no Roman Urdu)", !(await page.$(tid("lang-roman"))) && !!(await page.$(tid("lang-en"))) && !!(await page.$(tid("lang-ur"))));
    await click(page, "lang-ur");
    await click(page, "lang-en"); // a second tap replaces the first: one language
    const pressed = await page.$$eval("[data-testid^='lang-'][aria-pressed='true']", (els) => els.map((e) => e.dataset.testid));
    r.check("Choosing a second language replaces the first (one at a time)", JSON.stringify(pressed) === JSON.stringify(["lang-en"]), pressed.join(" "));
    await click(page, "lang-continue");
    await waitPath(page, /^\/join$/);
    const langCookie = (await page.cookies()).find((c) => c.name === "b21_langs");
    r.check("Choosing English stores English alone", langCookie?.value === "en", langCookie?.value);
    r.check("…and leads to sign-up", pathOf(page) === "/join");
    await settle();
    r.check("The sign-up screen is in English only", (await page.evaluate(() => document.documentElement.lang)) === "en" && !(await page.$("[lang='ur-Latn']")) && !(await page.$("[lang='ur']:not([data-testid])")));

    // sign up
    await click(page, "mode-new");
    await page.type(tid("join-name"), NAME);
    await page.type(tid("join-phone"), "0321 555 0202"); // with spaces, as people type it
    await page.$eval("[role='radiogroup'] [role='radio']", (b) => b.click()); // first relationship: mother
    await click(page, "join-consent");
    // The child's sex and birth month are required: the family's community tag (lib/community-tag.ts)
    await click(page, "join-submit");
    const childAsked = await page.waitForFunction(() => /Choose boy or girl/.test(document.body.innerText) && /month and year your child was born/.test(document.body.innerText), { polling: 300, timeout: 8000 }).then(() => true).catch(() => false);
    r.check("Sign-up needs the child's sex and birth month (the community tag) before a code is sent", childAsked && pathOf(page) === "/join" && !(await page.$(tid("join-code"))));
    await click(page, "join-child-male");
    await page.select(tid("join-child-month"), "03");
    await page.select(tid("join-child-year"), "2024");
    await click(page, "join-submit");
    const code = await enterCode(page);
    r.check("A 6-digit code is sent (shown on screen in demo mode)", /^\d{6}$/.test(code || ""));
    const pinMode = await answerPin(page);
    r.check("A new account must create a PIN after the code (codes are on screen; the PIN protects the account)", pinMode === "create", String(pinMode));
    const atSage = await waitPath(page, /^\/sage$/);
    r.check("The code and the new PIN sign the new parent in and open Sage", atSage, pathOf(page));
    await settle();
    const welcome = await page.$eval(tid("sage-welcome-line"), (e) => e.innerText).catch(() => "");
    r.check("Sage greets: 'Hi, I’m Sage' (in English only, no Roman Urdu)", welcome.includes("Hi, I’m Sage") && !welcome.includes("Salaam! Main Sage hoon"), welcome.replace(/\s+/g, " "));
    const u = await prisma.user.findUnique({ where: { phone: NEW_PHONE } });
    r.check("The account keeps the name, relationship and language", u?.name === NAME && u?.relationship === "mother" && u?.language === "en", u ? `${u.name}, ${u.relationship}, ${u.language}` : "no account");
    r.check("…and the child's sex and birth month, for the community tag", u?.childSex === "male" && u?.childBorn === "2024-03", u ? `${u.childSex}, ${u.childBorn}` : "no account");
    const sess = (await page.cookies()).find((c) => c.name === "b21_session");
    r.check("The sign-in cookie lasts a year (so families don't sign in again and again)", !!sess && sess.expires * 1000 > Date.now() + 360 * DAY && sess.httpOnly, sess ? `${Math.round((sess.expires * 1000 - Date.now()) / DAY)} days` : "none");

    // ------------------------------------------------- B. close the browser completely and open it again
    await b1.close(); b1 = null;
    await sleep(2500); // the profile is locked until the browser has exited
    b2 = await launchBrowser({ profile });
    const again = await b2.browser.newPage();
    again.__errors = []; again.on("pageerror", (e) => again.__errors.push(e.message));
    await again.goto(`${BASE}/`, { waitUntil: "networkidle2", timeout: 120000 });
    r.check("After closing and reopening the browser, the parent is still signed in (straight to Sage)", pathOf(again) === "/sage", pathOf(again));
    r.check("…and the language is remembered too (English)", (await again.evaluate(() => document.documentElement.lang)) === "en");

    // ------------------------------------------------- C. the session slides forward
    const row = await prisma.session.findFirst({ where: { userId: u.id }, orderBy: { createdAt: "desc" } });
    await prisma.session.update({ where: { id: row.id }, data: { expiresAt: new Date(Date.now() + 100 * DAY) } });
    await again.goto(`${BASE}/sage`, { waitUntil: "networkidle2" });
    let slid = null;
    for (let i = 0; i < 20; i++) { slid = await prisma.session.findUnique({ where: { id: row.id } }); if (slid.expiresAt.getTime() > Date.now() + 360 * DAY) break; await sleep(300); }
    r.check("Using the app moves the session's end a year ahead again (sliding)", slid.expiresAt.getTime() > Date.now() + 360 * DAY, `${Math.round((slid.expiresAt.getTime() - Date.now()) / DAY)} days left`);
    await again.deleteCookie({ name: "b21_fresh", url: BASE });
    await again.goto(`${BASE}/community`, { waitUntil: "networkidle2" });
    const fresh = await again.cookies();
    const s2 = fresh.find((c) => c.name === "b21_session");
    r.check("Once a day the cookie is re-issued for another year", !!fresh.find((c) => c.name === "b21_fresh") && s2 && s2.expires * 1000 > Date.now() + 360 * DAY);
    // A signed-in family that opens /join goes straight on
    await again.goto(`${BASE}/join`, { waitUntil: "networkidle2" });
    r.check("A signed-in parent opening the sign-in page goes straight to Sage", pathOf(again) === "/sage", pathOf(again));

    // Settings: change the languages, then sign out
    await again.goto(`${BASE}/settings`, { waitUntil: "networkidle2" });
    await settle();
    await click(again, "change-languages");
    await waitPath(again, /^\/welcome$/);
    await settle();
    await click(again, "lang-ur"); // choose Urdu (it replaces English)
    await click(again, "lang-continue");
    await waitPath(again, /^\/settings$/);
    await settle();
    r.check("The language can be changed from Settings (Urdu → right-to-left)", (await again.evaluate(() => document.documentElement.dir)) === "rtl");
    const u2 = await prisma.user.findUnique({ where: { phone: NEW_PHONE } });
    r.check("…and the choice is saved to the account for other devices", u2?.language === "ur", u2?.language);
    await click(again, "sign-out");
    await sleep(2000);
    await again.goto(`${BASE}/sage`, { waitUntil: "networkidle2" });
    r.check("After signing out, Sage asks to sign in again", pathOf(again) === "/join", pathOf(again));
    const errsA = [...page.__errors, ...again.__errors];
    await b2.close(); b2 = null;

    // ------------------------------------------------- D. gates, next=, errors, staff
    others = await launchBrowser();
    const v = await userPage(others.browser, null); // English chosen, signed out
    await v.page.goto(`${BASE}/child`, { waitUntil: "networkidle2" });
    r.check("Signed out, a private page sends you to sign-in and remembers where you were going", v.page.url().includes("/join?next=%2Fchild"), v.page.url().replace(BASE, ""));
    const bare = await userPage(others.browser, null, undefined, { langs: null }); // no language chosen yet
    await bare.page.goto(`${BASE}/sage`, { waitUntil: "networkidle2" });
    r.check("Without a language yet, the gate starts at the language screen", pathOf(bare.page) === "/welcome", pathOf(bare.page));
    for (const p of ["/emergency", "/breathing"]) {
      await bare.page.goto(`${BASE}${p}`, { waitUntil: "networkidle2" });
      r.check(`${p} opens without an account or a language choice`, pathOf(bare.page) === p);
    }
    const files = await bare.page.evaluate(async () => {
      const out = {};
      for (const f of ["/sw.js", "/offline.html", "/manifest.webmanifest", "/icon-192.png", "/apple-touch-icon.png"]) { const res = await fetch(f, { redirect: "manual" }); out[f] = res.status; }
      return out;
    });
    r.check("App files (service worker, offline page, manifest, icons) are never redirected", Object.values(files).every((s) => s === 200), JSON.stringify(files));

    await signInViaJoin(v.page, DEMO.newMother, "/child");
    r.check("After signing in, the parent lands where they were going (/child)", await waitPath(v.page, /^\/child$/), pathOf(v.page));
    const evil = await userPage(others.browser, null);
    await signInViaJoin(evil.page, DEMO.newMother, "/\\evil.example");
    await waitPath(evil.page, /^\/sage$/, 20000);
    r.check("A next= link can't send a parent to another site (/\\evil.example)", new URL(evil.page.url()).origin === new URL(BASE).origin && pathOf(evil.page) === "/sage", evil.page.url());

    // wrong code, then the right one
    const w = await userPage(others.browser, null);
    await w.page.goto(`${BASE}/join`, { waitUntil: "networkidle2" });
    await settle();
    await click(w.page, "mode-back");
    await w.page.type(tid("join-phone"), DEMO.newMother);
    await click(w.page, "join-submit");
    const real = await w.page.waitForSelector(tid("dev-code")).then((e) => e.evaluate((x) => (x.innerText.match(/\d{6}/) || [])[0]));
    await enterCode(w.page, real === "111111" ? "222222" : "111111");
    r.check("A wrong code shows a clear message", await w.page.waitForFunction(() => /not right/i.test(document.body.innerText), { polling: 300, timeout: 10000 }).then(() => true).catch(() => false));
    await w.page.$eval(tid("join-code"), (e) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; s.call(e, ""); e.dispatchEvent(new Event("input", { bubbles: true })); });
    await enterCode(w.page, real);
    r.check("The right code then works", await waitPath(w.page, /^\/sage$/));

    // invalid number
    const n = await userPage(others.browser, null);
    await n.page.goto(`${BASE}/join`, { waitUntil: "networkidle2" });
    await settle();
    await click(n.page, "mode-back");
    await n.page.type(tid("join-phone"), "12345");
    await click(n.page, "join-submit");
    r.check("An invalid number gets a helpful message", await n.page.waitForFunction(() => /Pakistani mobile number/.test(document.body.innerText), { polling: 300, timeout: 10000 }).then(() => true).catch(() => false));

    // a health worker gives the staff password, then lands on the registry
    const hw = await userPage(others.browser, null);
    const hwMode = await signInViaJoin(hw.page, DEMO.healthWorker);
    r.check("A health worker is asked for the staff password after the code", hwMode === "staff", String(hwMode));
    r.check("…and with it lands on the registry dashboard", await waitPath(hw.page, /^\/admin$/), pathOf(hw.page));

    // ------------------------------------------------- E. the PIN and staff password protect accounts (lib/pin.ts)
    const api = await userPage(others.browser, null);
    await api.page.goto(`${BASE}/join`, { waitUntil: "networkidle2" });
    const tryPin = (phone, extra) => api.page.evaluate(async (ph, ex) => {
      const otp = (b) => fetch("/api/auth/otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
      const a = await otp({ phone: ph });
      return otp({ phone: ph, code: a.devCode, ...ex });
    }, phone, extra);
    const noPw = await tryPin(DEMO.admin, {});
    r.check("The admin's on-screen code alone doesn't sign in: the staff password is asked for", noPw.needsPin === true && noPw.staff === true && !noPw.ok, JSON.stringify(noPw));
    const badPw = await tryPin(DEMO.admin, { pin: "not-the-password" });
    r.check("A wrong staff password is refused", badPw.status === 401 && badPw.code === "wrong_pin", JSON.stringify(badPw));
    await prisma.user.update({ where: { phone: DEMO.admin }, data: { pinFails: 0 } }); // don't leave the demo admin a strike down
    const famNoPin = await tryPin(NEW_PHONE, {});
    r.check("A family account with a PIN: the code alone asks for the PIN", famNoPin.needsPin === true && !famNoPin.staff && !famNoPin.ok, JSON.stringify(famNoPin));
    let last = null;
    for (let i = 0; i < 5; i++) last = await tryPin(NEW_PHONE, { pin: "0000" });
    r.check("Five wrong PINs in a row lock the account for 30 minutes", last.status === 429 && last.code === "pin_locked" && last.minutes === 30, JSON.stringify(last));
    const evenRight = await tryPin(NEW_PHONE, { pin: TEST_PIN });
    r.check("…and while locked, even the right PIN is refused", evenRight.status === 429 && evenRight.code === "pin_locked", JSON.stringify(evenRight));
    const stored = await prisma.user.findUnique({ where: { phone: NEW_PHONE }, select: { pinHash: true } });
    r.check("Only a hash of the PIN is stored", !!stored?.pinHash && stored.pinHash.startsWith("s1$") && !stored.pinHash.includes(TEST_PIN));
    const demoFam = await tryPin(DEMO.newMother, {});
    r.check("The shared demo family account (demo mode only) signs in without a PIN", demoFam.ok === true, JSON.stringify(demoFam));

    const errs = [...errsA, ...[v, bare, evil, w, n, hw, api].flatMap((x) => x.page.__errors)];
    r.check("No page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    for (const b of [b1, b2, others]) if (b) await b.close();
    setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ } }, 2500);
    for (const x of restore) await prisma.user.update({ where: { id: x.id }, data: { language: x.language } }).catch(() => {});
    const gone = await prisma.user.deleteMany({ where: { phone: NEW_PHONE } }); // sessions go with it
    await prisma.otp.deleteMany({ where: { phone: NEW_PHONE } });
    console.log(`(cleaned up ${gone.count} test account; restored ${restore.length} demo users' languages)`);
    await prisma.$disconnect();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
