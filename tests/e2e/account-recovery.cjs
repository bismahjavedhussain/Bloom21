/**
 * Account recovery and management, end to end (lib/recovery.ts):
 *   node tests/e2e/account-recovery.cjs   (with npm run dev: in development the server writes emails to
 *   .email-outbox.jsonl instead of sending them, and this test reads the links there)
 * A new family adds and confirms a recovery email, changes its PIN (other phones signed out), forgets it and resets it
 * with the emailed link (used once, expires), asks the team for a call, gets a one-time code from an admin (5 tries,
 * once), signs out other phones, sees its account activity, and removes the email. The demo and staff accounts can't
 * have a PIN or email. Security headers are on every page. Deleting the account removes its links, codes and records.
 * It only deletes what it created (its account, callbacks and emails in the outbox are filtered by its address).
 */
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, TEST_PIN, COLLAB_CODE, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Account recovery and management");
const tid = (id) => `[data-testid="${id}"]`;
const OUTBOX = path.resolve(__dirname, "..", "..", process.env.EMAIL_OUTBOX_FILE || ".email-outbox.jsonl");
const STAMP = String(Date.now()).slice(-7);
const PHONE = `0399${STAMP}`; // a new family account (the helper signs it up with TEST_PIN)
const UNKNOWN = `0398${STAMP}`; // a number with no account
const EMAIL = `bloom21.e2e.${STAMP}@example.com`;
const PIN1 = "135790", PIN2 = "246813", PIN3 = "975310";
const SIGNUP_PHONE = `0394${STAMP}`, SIGNUP_PHONE2 = `0393${STAMP}`; // section 9: the email asked at sign-up
const SIGNUP_EMAIL = `bloom21.e2e.signup.${STAMP}@example.com`;

const mails = () => {
  try { return fs.readFileSync(OUTBOX, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((m) => m.to === EMAIL); } catch { return []; }
};
async function waitMail(after, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const m = mails(); if (m.length > after) return m[m.length - 1]; await sleep(300); }
  return null;
}
const signupMails = () => {
  try { return fs.readFileSync(OUTBOX, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((m) => m.to === SIGNUP_EMAIL); } catch { return []; }
};
async function waitSignupMail(after, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const m = signupMails(); if (m.length > after) return m[m.length - 1]; await sleep(300); }
  return null;
}
/** The link in an email, pointed at this test's server (the path and query are what matter). */
function linkIn(mail) {
  const m = mail && mail.text.match(/https?:\/\/[^\s]+?\/(reset-pin|verify-email)\?token=[\w-]+/);
  return m ? BASE + new URL(m[0]).pathname + new URL(m[0]).search : null;
}
const api = (page, p, init) => page.evaluate(async (url, i) => {
  const res = await fetch(url, i ? { ...i, headers: { "Content-Type": "application/json" } } : undefined);
  let body = null; try { body = await res.json(); } catch { /* not JSON */ }
  return { status: res.status, body };
}, p, init || null);
const signInStatus = (page, pin) => api(page, "/api/auth/signin", { method: "POST", body: JSON.stringify({ phone: PHONE, pin }) });
async function go(page, p) { await page.goto(`${BASE}${p}`, { waitUntil: "networkidle2", timeout: 120000 }); await sleep(1200); }
async function click(page, id) { const el = await page.waitForSelector(tid(id), { timeout: 20000 }); await el.evaluate((b) => b.click()); }
/** Replaces a field's text. Focus + select, not a mouse click: a sheet may still be sliding in. */
async function typeIn(page, id, text) {
  const el = await page.waitForSelector(tid(id), { timeout: 20000, visible: true });
  await el.evaluate((e) => { e.focus(); e.select?.(); });
  await el.type(text);
}
const visible = (page, id, ms = 15000) => page.waitForSelector(tid(id), { timeout: ms }).then(() => true).catch(() => false);
const events = async (userId) => (await prisma.accountEvent.findMany({ where: { userId }, orderBy: { createdAt: "asc" } })).map((e) => e.type);
/** A signed-out page on the site (a public page first, so fetch has an origin). */
async function anon(browser) { const u = await userPage(browser, null); await go(u.page, "/privacy"); return u; }

(async () => {
  const { browser, close } = await launchBrowser();
  let userId = null;
  const pages = [];
  try {
    // ---------- 0. The server writes emails to the outbox ----------
    const A = await anon(browser); pages.push(A.page);
    await go(A.page, "/forgot-pin");
    const emailOn = !!(await A.page.$(tid("forgot-email")));
    r.check("The server writes emails to the outbox (development)", emailOn, emailOn ? "" : "the dev server has EMAIL_PROVIDER=off");
    if (!emailOn) throw new Error("email is off on the server");

    // ---------- 1. A new family; a second phone signed in too ----------
    const P = await userPage(browser, PHONE, { width: 390, height: 844 }); pages.push(P.page);
    P.page.on("dialog", (d) => d.accept());
    const Q = await userPage(browser, PHONE); pages.push(Q.page);
    const u0 = await prisma.user.findUnique({ where: { phone: PHONE } });
    userId = u0.id;
    r.check("Sign-up records when the PIN was set and the last sign-in", !!u0.pinChangedAt && !!u0.lastSignInAt);
    r.check("Sign-up is in the account activity", (await events(userId)).includes("signed_up"));

    // ---------- 2. Settings → Account and security ----------
    await go(P.page, "/settings");
    r.check("Settings has Account and security", await visible(P.page, "account-security"));
    const emailText = await P.page.$eval(tid("recovery-email-value"), (e) => e.innerText).catch(() => "");
    r.check("No recovery email yet", /Not added/.test(emailText), emailText);
    const others = await P.page.$eval(tid("other-sessions"), (e) => Number(e.getAttribute("data-count"))).catch(() => -1);
    r.check("It counts the other signed-in phone", others === 1, String(others));

    // ---------- 3. Add a recovery email (saved only after the link is opened) ----------
    const before = mails().length;
    await click(P.page, "recovery-email-edit");
    await typeIn(P.page, "email-input", "not-an-email");
    await click(P.page, "email-send");
    r.check("A wrong email address is refused", await P.page.$eval(tid("email-form"), (f) => /valid email/.test(f.innerText)).catch(() => false));
    await typeIn(P.page, "email-input", EMAIL);
    await click(P.page, "email-send");
    r.check("The family is told a link was sent", await visible(P.page, "email-link-sent"));
    const verifyMail = await waitMail(before);
    r.check("A confirmation email goes to the address", !!verifyMail && /confirm/i.test(verifyMail.subject), verifyMail ? verifyMail.subject : "none");
    r.check("The email is in English and Urdu", !!verifyMail && /تصدیق/.test(verifyMail.text) && /Please confirm/.test(verifyMail.text));
    r.check("The address isn't saved before the link is opened", !(await prisma.user.findUnique({ where: { id: userId } })).email);
    const badEmail = await api(P.page, "/api/account/email", { method: "POST", body: JSON.stringify({ email: "x@y" }) });
    r.check("The server refuses a bad address", badEmail.status === 400);

    const verifyLink = linkIn(verifyMail);
    await go(A.page, verifyLink.replace(BASE, ""));
    // Owner, 2026-12-17: opening the link only shows a Confirm email button (an email app scanning links can't confirm).
    r.check("The link opens a page with one Confirm email button (no sign-in needed)", await visible(A.page, "verify-confirm"));
    r.check("…opening it saves nothing yet, and the secret leaves the address bar", !(await prisma.user.findUnique({ where: { id: userId } })).email && new URL(A.page.url()).search === "", A.page.url().replace(BASE, ""));
    await click(A.page, "verify-confirm");
    r.check("Tapping it confirms the email", await visible(A.page, "verify-ok"));
    const open1 = await A.page.$eval(tid("verify-open"), (a) => ({ text: a.innerText, href: a.getAttribute("href"), focused: document.activeElement === a })).catch(() => null);
    r.check("…and the button turns into Open Bloom 21 (to sign-in: this browser isn't signed in)", /Open Bloom 21/.test(open1?.text || "") && open1?.href === "/join?have=1" && open1.focused && !(await A.page.$(tid("verify-confirm"))), JSON.stringify(open1));
    const u1 = await prisma.user.findUnique({ where: { id: userId } });
    r.check("The confirmed email is saved", u1.email === EMAIL && !!u1.emailVerifiedAt);
    await click(A.page, "verify-open");
    const toSignIn = await A.page.waitForFunction(() => location.pathname === "/join", { polling: 300, timeout: 20000 }).then(() => true).catch(() => false);
    r.check("Open Bloom 21 opens sign-in with \"I have an account\" chosen", toSignIn && (await visible(A.page, "join-signin-pin", 10000)), A.page.url().replace(BASE, ""));
    await go(A.page, verifyLink.replace(BASE, ""));
    r.check("Opening the link again shows it confirmed", await visible(A.page, "verify-ok"));
    await go(A.page, "/verify-email?token=" + "x".repeat(43));
    r.check("A made-up link is refused", await visible(A.page, "verify-bad"));
    const fake = await api(A.page, "/api/auth/verify-email", { method: "POST", body: JSON.stringify({ token: "x".repeat(43) }) });
    r.check("…by the server too", fake.status === 400 && fake.body?.code === "bad_link", JSON.stringify(fake));
    await go(P.page, "/settings");
    const shown = await P.page.$eval(tid("recovery-email-value"), (e) => e.innerText).catch(() => "");
    r.check("Settings shows the confirmed email", shown.includes(EMAIL) && /Confirmed/.test(shown), shown);

    // ---------- 4. Change the PIN (the other phone is signed out) ----------
    await click(P.page, "change-pin-open");
    await typeIn(P.page, "pin-current", "999999");
    await typeIn(P.page, "pin-new", PIN1);
    await typeIn(P.page, "pin-new2", PIN1);
    await click(P.page, "pin-save");
    // wait for the answer (a slow server took more than a fixed pause), then for Save to be usable again
    const refused = await P.page.waitForFunction(() => /isn't your current PIN/.test(document.querySelector('[data-testid="pin-form"]')?.textContent || ""), { polling: 300, timeout: 20000 }).then(() => true).catch(() => false);
    r.check("A wrong current PIN is refused", refused);
    await P.page.waitForFunction(() => !document.querySelector('[data-testid="pin-save"]')?.disabled, { polling: 200, timeout: 20000 }).catch(() => null);
    await typeIn(P.page, "pin-current", TEST_PIN);
    await click(P.page, "pin-save");
    await P.page.waitForFunction(() => !document.querySelector('[data-testid="pin-form"]'), { polling: 300, timeout: 20000 }).catch(() => null);
    const changedNote = await P.page.$eval(tid("account-notice"), (e) => e.innerText).catch(() => "");
    r.check("The family is told the PIN changed", /PIN changed/.test(changedNote), changedNote);
    r.check("This phone stays signed in", (await api(P.page, "/api/community/newborn")).status === 200);
    const qAfter = await api(Q.page, "/api/community/newborn");
    r.check("The other phone is signed out", qAfter.status === 401, String(qAfter.status));
    r.check("The old PIN no longer works", (await signInStatus(A.page, TEST_PIN)).status === 401);
    r.check("The new PIN works", (await signInStatus(A.page, PIN1)).status === 200);

    // ---------- 5. Forgot the PIN: the emailed link ----------
    const C = await anon(browser); pages.push(C.page);
    await go(C.page, "/join");
    await click(C.page, "mode-back");
    r.check("The sign-in screen links to Forgot your PIN?", await visible(C.page, "join-forgot-pin"));
    await click(C.page, "join-forgot-pin");
    await C.page.waitForFunction(() => location.pathname === "/forgot-pin", { polling: 300, timeout: 20000 }).catch(() => null);
    await sleep(1000);
    const n5 = mails().length;
    await typeIn(C.page, "forgot-phone", PHONE);
    await click(C.page, "forgot-email");
    r.check("The family is told to check its email", await visible(C.page, "forgot-done"));
    const resetMail = await waitMail(n5);
    r.check("A reset email arrives, in English and Urdu", !!resetMail && /new PIN/.test(resetMail.subject) && /نیا پن/.test(resetMail.text), resetMail ? resetMail.subject : "none");
    const resetLink = linkIn(resetMail);
    await go(C.page, resetLink.replace(BASE, ""));
    r.check("The link opens the new-PIN form", await visible(C.page, "reset-pin"));
    r.check("The secret is taken out of the address bar", await C.page.evaluate(() => location.search === ""));
    await typeIn(C.page, "reset-new-pin", PIN2);
    await typeIn(C.page, "reset-new-pin2", PIN2);
    await click(C.page, "reset-submit");
    r.check("The new PIN is saved", await visible(C.page, "reset-done"));
    await C.page.waitForFunction(() => location.pathname === "/sage", { polling: 300, timeout: 20000 }).catch(() => null);
    r.check("…and the phone is signed in (lands in Sage)", C.page.url().endsWith("/sage"), C.page.url().replace(BASE, ""));
    r.check("Every other phone is signed out", (await api(P.page, "/api/community/newborn")).status === 401);
    r.check("Sign in works with the new PIN, not the old", (await signInStatus(A.page, PIN2)).status === 200 && (await signInStatus(A.page, PIN1)).status === 401);
    await go(A.page, resetLink.replace(BASE, ""));
    r.check("The link works only once", await visible(A.page, "reset-link-bad"));
    // an expired link
    const n5b = mails().length;
    await api(A.page, "/api/auth/forgot-pin", { method: "POST", body: JSON.stringify({ phone: PHONE, method: "email" }) });
    const late = await waitMail(n5b);
    await prisma.accountToken.updateMany({ where: { userId, purpose: "reset_pin_link", usedAt: null }, data: { expiresAt: new Date(Date.now() - 60000) } });
    await go(A.page, linkIn(late).replace(BASE, ""));
    r.check("An expired link is refused", await visible(A.page, "reset-link-bad"));
    const lateApi = await api(A.page, "/api/auth/reset-pin", { method: "POST", body: JSON.stringify({ token: new URL(linkIn(late)).searchParams.get("token"), newPin: "111111" }) });
    r.check("…by the server too", lateApi.status === 400 && lateApi.body?.code === "bad_link");
    // an unknown number gets the same answer, and nothing is sent
    const n5c = fs.existsSync(OUTBOX) ? fs.readFileSync(OUTBOX, "utf8").split("\n").filter(Boolean).length : 0;
    const unk = await api(A.page, "/api/auth/forgot-pin", { method: "POST", body: JSON.stringify({ phone: UNKNOWN, method: "email" }) });
    await sleep(1500);
    const n5d = fs.existsSync(OUTBOX) ? fs.readFileSync(OUTBOX, "utf8").split("\n").filter(Boolean).length : 0;
    r.check("An unknown number gets the same answer, and no email is sent", unk.status === 200 && unk.body?.ok === true && n5d === n5c);

    // ---------- 6. Forgot the PIN: ask the team to call ----------
    await go(A.page, "/forgot-pin");
    await typeIn(A.page, "forgot-phone", PHONE);
    await click(A.page, "forgot-call");
    r.check("Asking for a call is confirmed", await A.page.waitForSelector(`${tid("forgot-done")}[data-method="callback"]`, { timeout: 15000 }).then(() => true).catch(() => false));
    // the server queues it after answering: poll
    let call = null;
    for (let i = 0; i < 40 && !call; i++) { call = await prisma.callback.findFirst({ where: { userId, status: "open", reason: { startsWith: "PIN reset" } } }); if (!call) await sleep(250); }
    r.check("A callback for the team is queued", !!call);
    const callsBefore = await prisma.callback.count({ where: { phone: UNKNOWN } });
    await api(A.page, "/api/auth/forgot-pin", { method: "POST", body: JSON.stringify({ phone: UNKNOWN, method: "callback" }) });
    await sleep(800);
    r.check("An unknown number queues nothing", (await prisma.callback.count({ where: { phone: UNKNOWN } })) === callsBefore);

    // ---------- 7. The admin makes a one-time code; the family uses it ----------
    const Ad = await userPage(browser, DEMO.admin, { width: 1200, height: 1000 }); pages.push(Ad.page);
    await go(Ad.page, "/admin");
    r.check("Admins have Reset a family's PIN", await visible(Ad.page, "reset-tool"));
    await typeIn(Ad.page, "reset-tool-phone", PHONE);
    await click(Ad.page, "reset-tool-find");
    r.check("Find shows the family", await visible(Ad.page, "reset-tool-found"));
    await click(Ad.page, "reset-tool-make");
    const code = await Ad.page.waitForSelector(`${tid("reset-tool-code")} [data-code]`, { timeout: 15000 }).then((el) => el.evaluate((e) => e.getAttribute("data-code"))).catch(() => null);
    r.check("A 6-digit code is shown once", /^\d{6}$/.test(code || ""), code || "none");
    r.check("The code is recorded on the account, with who made it", (await prisma.accountEvent.findFirst({ where: { userId, type: "reset_code_made" } }))?.actor === "Registry Admin");
    r.check("The family's call request is closed", (await prisma.callback.findUnique({ where: { id: call.id } })).status === "done");
    const HW = await userPage(browser, DEMO.healthWorker); pages.push(HW.page);
    r.check("Health workers can't make codes", (await api(HW.page, "/api/admin/reset-code", { method: "POST", body: JSON.stringify({ phone: PHONE, action: "make" }) })).status === 403);
    r.check("Families can't either", (await api(C.page, "/api/admin/reset-code", { method: "POST", body: JSON.stringify({ phone: PHONE, action: "make" }) })).status === 403);

    const B = await anon(browser); pages.push(B.page);
    await go(B.page, "/reset-pin");
    await typeIn(B.page, "reset-phone", PHONE);
    await typeIn(B.page, "reset-code", code === "000000" ? "111111" : "000000");
    await typeIn(B.page, "reset-new-pin", PIN3);
    await typeIn(B.page, "reset-new-pin2", PIN3);
    await click(B.page, "reset-submit");
    r.check("A wrong code is refused", await B.page.waitForFunction(() => /code isn't right/.test(document.querySelector('[data-testid="reset-error"]')?.textContent || ""), { polling: 300, timeout: 15000 }).then(() => true).catch(() => false));
    await typeIn(B.page, "reset-code", code);
    await click(B.page, "reset-submit");
    r.check("The right code sets the new PIN", await visible(B.page, "reset-done"));
    r.check("…recorded as a reset with the team's code", (await events(userId)).includes("pin_reset_code"));
    r.check("The new PIN works", (await signInStatus(A.page, PIN3)).status === 200);
    const again = await api(A.page, "/api/auth/reset-pin", { method: "POST", body: JSON.stringify({ phone: PHONE, code, newPin: "222222" }) });
    r.check("A code works only once", again.status === 400 && again.body?.code === "bad_code");
    // five wrong tries end a code
    const made = await api(Ad.page, "/api/admin/reset-code", { method: "POST", body: JSON.stringify({ phone: PHONE, action: "make" }) });
    const good = made.body?.code;
    const wrong = good === "123456" ? "654321" : "123456";
    for (let i = 0; i < 5; i++) await api(A.page, "/api/auth/reset-pin", { method: "POST", body: JSON.stringify({ phone: PHONE, code: wrong, newPin: "222222" }) });
    const afterTries = await api(A.page, "/api/auth/reset-pin", { method: "POST", body: JSON.stringify({ phone: PHONE, code: good, newPin: "222222" }) });
    r.check("Five wrong tries end the code", afterTries.status === 400 && afterTries.body?.code === "bad_code");
    const unkCode = await api(A.page, "/api/auth/reset-pin", { method: "POST", body: JSON.stringify({ phone: UNKNOWN, code: "123456", newPin: "222222" }) });
    r.check("An unknown number gets the same answer as a wrong code", unkCode.status === 400 && unkCode.body?.code === "bad_code");

    // ---------- 8. Sign out of other phones ----------
    // (the helper signs in with TEST_PIN, which isn't this account's PIN any more: sign in with the current one)
    const P2 = await anon(browser); pages.push(P2.page);
    P2.page.on("dialog", (d) => d.accept());
    await signInStatus(P2.page, PIN3);
    const Q2 = await anon(browser); pages.push(Q2.page);
    await signInStatus(Q2.page, PIN3);
    await go(P2.page, "/settings");
    const o2 = await P2.page.$eval(tid("other-sessions"), (e) => Number(e.getAttribute("data-count"))).catch(() => -1);
    r.check("Settings counts the other phones", o2 >= 1, String(o2));
    await click(P2.page, "sign-out-others-btn");
    await P2.page.waitForFunction(() => document.querySelector('[data-testid="other-sessions"]')?.getAttribute("data-count") === "0", { polling: 300, timeout: 15000 }).catch(() => null);
    r.check("Sign out of other phones ends them", (await api(Q2.page, "/api/community/newborn")).status === 401 && (await api(B.page, "/api/community/newborn")).status === 401);
    r.check("…and keeps this phone signed in", (await api(P2.page, "/api/community/newborn")).status === 200);

    // ---------- 9. Account activity, removing the email ----------
    await go(P2.page, "/settings");
    const shownEvents = await P2.page.$$eval(`${tid("account-activity")} [data-event]`, (els) => els.map((e) => e.getAttribute("data-event")));
    r.check("Account activity lists what happened", ["signed_out_others", "pin_reset_code", "reset_code_made", "pin_reset_email"].every((t) => shownEvents.includes(t)), shownEvents.join(", "));
    await click(P2.page, "recovery-email-remove");
    await P2.page.waitForFunction(() => /Not added/.test(document.querySelector('[data-testid="recovery-email-value"]')?.textContent || ""), { polling: 300, timeout: 15000 }).catch(() => null);
    r.check("Removing the email clears it", !(await prisma.user.findUnique({ where: { id: userId } })).email);
    const n9 = mails().length;
    await api(A.page, "/api/auth/forgot-pin", { method: "POST", body: JSON.stringify({ phone: PHONE, method: "email" }) });
    r.check("Without an email, no reset link is sent", !(await waitMail(n9, 2500)));

    // ---------- 10. Five wrong PINs are recorded ----------
    for (let i = 0; i < 5; i++) await signInStatus(A.page, "000001");
    r.check("Five wrong PINs are in the account activity", (await events(userId)).includes("pin_locked"));
    await prisma.user.update({ where: { id: userId }, data: { pinLockedUntil: null, pinFails: 0 } });

    // ---------- 11. Demo and staff accounts ----------
    const F = await userPage(browser, DEMO.newMother); pages.push(F.page);
    await go(F.page, "/settings");
    const fNote = await F.page.$eval(tid("account-note"), (e) => e.innerText).catch(() => "");
    r.check("A shared demo account has no PIN or email to manage", /shared demo account/.test(fNote) && !(await F.page.$(tid("recovery-email"))), fNote.slice(0, 60));
    r.check("…and the server refuses one", (await api(F.page, "/api/account/email", { method: "POST", body: JSON.stringify({ email: "a@b.co" }) })).status === 403);
    await go(Ad.page, "/settings");
    r.check("Staff are told they use the staff password", /staff password/.test(await Ad.page.$eval(tid("account-note"), (e) => e.innerText).catch(() => "")));

    // ---------- 12. Security headers ----------
    const h = await A.page.evaluate(async () => { const r = await fetch("/privacy"); return Object.fromEntries([...r.headers.entries()]); });
    r.check("Pages send a content security policy", /default-src 'self'/.test(h["content-security-policy"] || "") && /frame-ancestors 'none'/.test(h["content-security-policy"] || ""));
    r.check("…and nosniff, no framing, a referrer policy and a permissions policy",
      h["x-content-type-options"] === "nosniff" && h["x-frame-options"] === "DENY" && h["referrer-policy"] === "strict-origin-when-cross-origin" && /camera=\(self\)/.test(h["permissions-policy"] || ""));
    r.check("The server doesn't announce its framework", !h["x-powered-by"]);

    // ---------- 13. Deleting the account removes its links, codes and records ----------
    const del = await api(P2.page, "/api/me", { method: "DELETE", body: JSON.stringify({ confirm: "delete" }) });
    const leftTokens = await prisma.accountToken.count({ where: { userId } });
    const leftEvents = await prisma.accountEvent.count({ where: { userId } });
    r.check("Deleting the account removes its recovery links, codes and activity", del.status === 200 && leftTokens === 0 && leftEvents === 0, `${del.status}, ${leftTokens} tokens, ${leftEvents} events`);
    if (del.status === 200) userId = null;

    const errors = pages.flatMap((p) => p.__errors || []);
    r.check("No page errors", errors.length === 0, errors.slice(0, 3).join(" | "));

    // ---------- 14. The email asked at sign-up, with the PIN ----------
    const S = await userPage(browser, null, { width: 390, height: 844 }); pages.push(S.page);
    // As an iPhone (owner, 2026-12-18): the city list never opened there, and the add-to-home-screen card was missing.
    await S.page.setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1");
    await go(S.page, "/join");
    await S.page.evaluate(() => localStorage.setItem("b21_install_dismissed", String(Date.now()))); // "Not now" earlier on this phone
    const cityOptions = () => S.page.$$eval(`${tid("join-city-list")} [role=option]`, (o) => o.map((x) => x.querySelector("span")?.textContent?.trim())).catch(() => []);
    const pickCity = async (name) => { const names = await cityOptions(); const el = (await S.page.$$(`${tid("join-city-list")} [role=option]`))[names.indexOf(name)]; if (el) await el.click(); };
    await S.page.click(tid("join-city"));
    const cityList9 = await visible(S.page, "join-city-list", 5000);
    const allCities9 = (await cityOptions()).length;
    await S.page.type(tid("join-city"), "lah");
    const lah9 = await cityOptions();
    await pickCity("Lahore");
    const picked9 = await S.page.$eval(tid("join-city"), (e) => e.value);
    await S.page.$eval(tid("join-city"), (e) => { e.focus(); e.select(); });
    await S.page.type(tid("join-city"), "کراچ");
    const urdu9 = await cityOptions();
    await pickCity("Karachi");
    const picked9b = await S.page.$eval(tid("join-city"), (e) => e.value);
    r.check("On an iPhone, the city list opens when the field is tapped", cityList9 && allCities9 > 20, `${allCities9} cities`);
    r.check("…typing narrows it (lah → Lahore; Urdu کراچ → Karachi) and a tap fills the field", lah9.includes("Lahore") && picked9 === "Lahore" && urdu9.includes("Karachi") && picked9b === "Karachi", `${JSON.stringify(lah9)} ${picked9} / ${JSON.stringify(urdu9)} ${picked9b}`);
    await typeIn(S.page, "join-name", "Signup Email Parent");
    await typeIn(S.page, "join-phone", SIGNUP_PHONE);
    await click(S.page, "join-child-female");
    await S.page.select(tid("join-child-month"), "05");
    await S.page.select(tid("join-child-year"), "2025");
    await click(S.page, "join-consent");
    await click(S.page, "join-submit");
    const pinStep9 = await visible(S.page, "join-pin-step", 20000);
    const stepText9 = pinStep9 ? await S.page.$eval(tid("join-pin-step"), (e) => e.innerText) : "";
    r.check("Sign-up asks for an email with the PIN, marked optional", pinStep9 && (await visible(S.page, "join-email", 5000)) && /optional/i.test(stepText9));
    await typeIn(S.page, "join-pin", TEST_PIN);
    await typeIn(S.page, "join-pin2", TEST_PIN);
    await typeIn(S.page, "join-email", "not-an-email");
    await click(S.page, "join-pin-submit");
    const caught9 = await S.page.waitForFunction(() => /valid email address, or leave it empty/.test(document.body.innerText), { polling: 300, timeout: 8000 }).then(() => true).catch(() => false);
    r.check("A mistyped email is caught on that step", caught9 && !(await S.page.$(tid("join-payment-step"))));
    await typeIn(S.page, "join-email", SIGNUP_EMAIL);
    await click(S.page, "join-pin-submit");
    await S.page.waitForSelector(tid("join-payment-step"), { timeout: 20000 });
    await click(S.page, "pay-has-code");
    await typeIn(S.page, "pay-code", COLLAB_CODE);
    const before9 = signupMails().length;
    await click(S.page, "pay-submit");
    await S.page.waitForFunction(() => location.pathname === "/sage", { polling: 300, timeout: 30000 }).catch(() => {});
    r.check("The account is made and the family lands in Sage", new URL(S.page.url()).pathname === "/sage");
    const card9 = await S.page.waitForSelector('[data-testid="install-app"][data-kind="ios-safari"]', { timeout: 15000 }).then(() => true).catch(() => false);
    r.check("…and, a new account, sees how to add Bloom 21 to the home screen (whatever was dismissed on this phone before)", card9);
    // The card's schedule is per account (lib/install-card.ts; owner, 2026-12-18): its ✕ is saved, it's back 2 days
    // later during the first two weeks, and never once the app is installed.
    const u9id = (await prisma.user.findUnique({ where: { phone: SIGNUP_PHONE }, select: { id: true } }))?.id;
    if (card9) await click(S.page, "install-later");
    await sleep(800);
    const dis9 = await prisma.user.findUnique({ where: { id: u9id }, select: { installDismissedAt: true } });
    await go(S.page, "/sage");
    const hidden9 = !(await S.page.$(tid("install-app")));
    await prisma.user.update({ where: { id: u9id }, data: { installDismissedAt: new Date(Date.now() - 2.2 * 86400000) } });
    await go(S.page, "/sage");
    const back9 = await visible(S.page, "install-app", 10000);
    const told9 = await api(S.page, "/api/me", { method: "PATCH", body: JSON.stringify({ install: "installed" }) });
    await go(S.page, "/sage");
    const inst9 = await prisma.user.findUnique({ where: { id: u9id }, select: { installedAt: true } });
    r.check("Its ✕ is saved to the account: hidden after a reload, and back 2 days later (first two weeks)", !!dis9?.installDismissedAt && hidden9 && back9, `saved ${!!dis9?.installDismissedAt}, hidden ${hidden9}, back ${back9}`);
    r.check("Once the account reports the app installed, the card never shows again", told9.status === 200 && !!inst9?.installedAt && !(await S.page.$(tid("install-app"))));
    const m9 = await waitSignupMail(before9);
    r.check("A link to confirm the email goes out at once", !!m9 && /verify-email\?token=/.test(m9.text));
    const u9 = await prisma.user.findUnique({ where: { phone: SIGNUP_PHONE } });
    r.check("…but the email isn't saved until the family opens the link", !!u9 && !u9.email && !u9.emailVerifiedAt);
    await go(S.page, "/settings");
    const again9 = await S.page.$eval(tid("recovery-email-edit"), (e) => e.innerText).catch(() => "");
    r.check("Settings shows the link is waiting, with Send again", (await visible(S.page, "recovery-email-pending", 10000)) && /Send again/.test(again9), again9);
    const l9 = linkIn(m9);
    if (l9) { await go(S.page, l9.replace(BASE, "")); await click(S.page, "verify-confirm"); }
    const ok9 = await visible(S.page, "verify-ok");
    const u9b = await prisma.user.findUnique({ where: { phone: SIGNUP_PHONE } });
    r.check("Confirming it saves the email: resetting the PIN by email is on", ok9 && u9b?.email === SIGNUP_EMAIL && !!u9b?.emailVerifiedAt);
    const open9 = await S.page.$eval(tid("verify-open"), (a) => a.getAttribute("href")).catch(() => null);
    if (open9) await click(S.page, "verify-open");
    const inApp9 = await S.page.waitForFunction(() => location.pathname === "/sage", { polling: 300, timeout: 20000 }).then(() => true).catch(() => false);
    r.check("Signed in on this phone, Open Bloom 21 goes straight into the app", open9 === "/sage" && inApp9, `${open9} → ${S.page.url().replace(BASE, "")}`);
    const before9b = signupMails().length;
    const fp9 = await api(S.page, "/api/auth/forgot-pin", { method: "POST", body: JSON.stringify({ phone: SIGNUP_PHONE, method: "email" }) });
    const m9b = await waitSignupMail(before9b);
    r.check("Forgot your PIN? then emails this family a link to set a new PIN", fp9.status === 200 && !!m9b && /reset-pin\?token=/.test(m9b.text));
    const bad9 = await api(S.page, "/api/auth/signup", { method: "POST", body: JSON.stringify({ phone: SIGNUP_PHONE2, name: "X", relationship: "mother", childSex: "male", childBorn: "2025-01", newPin: TEST_PIN, email: "nope@", collabCode: COLLAB_CODE }) });
    r.check("The server refuses a bad email too, before making any account", bad9.status === 400 && bad9.body?.code === "bad_email" && !(await prisma.user.findUnique({ where: { phone: SIGNUP_PHONE2 } })));
  } catch (e) {
    r.check("Test ran without crashing", false, e.message);
  } finally {
    await close();
    await prisma.callback.deleteMany({ where: { phone: { in: [PHONE, UNKNOWN, SIGNUP_PHONE, SIGNUP_PHONE2] } } });
    await prisma.user.deleteMany({ where: { phone: { in: [PHONE, UNKNOWN, SIGNUP_PHONE, SIGNUP_PHONE2] } } });
    await prisma.$disconnect();
    r.done();
  }
})();
