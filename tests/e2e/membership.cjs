/**
 * Paid membership (lib/membership.ts), as a family and the admin meet it: sign up paying 2000 PKR by bank transfer;
 * nothing but /membership (and emergency help) until the admin confirms; sending a mistyped reference again; the admin
 * confirming (health workers can't); the renewal reminder; the grace week; a month that runs out; paying by card;
 * a rejected payment; the collaboration code on /membership; the sign-up API's rules.
 *   node tests/e2e/membership.cjs
 * Needs this PC's test payment settings in .env (CARD_PAYMENT_URL, BANK_ACCOUNT_TITLE, BANK_IBAN; never real ones).
 * Creates two test accounts and deletes them (with their payments) at the end.
 */
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, TEST_PIN, COLLAB_CODE, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Paid membership");
const stamp = String(Date.now()).slice(-7);
const PHONE = `0347${stamp}`; // the family who pays by bank transfer
const PHONE2 = `0346${stamp}`; // API checks
const tid = (id) => `[data-testid='${id}']`;
const click = async (page, sel) => (await page.waitForSelector(sel.startsWith("[") || sel.startsWith("li") ? sel : tid(sel), { timeout: 20000 })).evaluate((b) => b.click());
const settle = () => sleep(1200);
const pathOf = (page) => new URL(page.url()).pathname;
const waitPath = (page, re, ms = 30000) => page.waitForFunction((src) => new RegExp(src).test(location.pathname), { polling: 300, timeout: ms }, re.source).then(() => true).catch(() => false);
const waitText = (page, re, ms = 10000) => page.waitForFunction((src) => new RegExp(src).test(document.body.innerText), { polling: 300, timeout: ms }, re.source).then(() => true).catch(() => false);
const clear = (page, id) => page.$eval(tid(id), (e) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(e, ""); e.dispatchEvent(new Event("input", { bubbles: true })); });
const stateOf = (page) => page.$eval(tid("membership-page"), (e) => e.dataset.state).catch(() => null);
const DAY = 86400000;
const envFile = (() => { try { return fs.readFileSync(path.join(__dirname, "..", "..", ".env"), "utf8"); } catch { return ""; } })();
const envVal = (k) => process.env[k] || (envFile.match(new RegExp(`^${k}=(.*)$`, "m")) || [])[1]?.trim() || "";
// The pilot note (PILOT_NOTE=true) shows while codes are on (as lib/membership.ts collabCodes: unset = 7671, "none" =
// off) and never shows a code.
const CODES = ((raw) => (raw.toLowerCase() === "none" ? [] : raw.split(",").map((s) => s.trim()).filter(Boolean)))(envVal("COLLAB_CODES") || "7671");
const PILOT_SHOWN = envVal("PILOT_NOTE").toLowerCase() === "true" && CODES.length > 0;
const api = (page, url, body, method = "POST") => page.evaluate(async (u, b, m) => {
  const res = await fetch(u, { method: m, headers: { "Content-Type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
}, url, body, method);
async function poll(fn, ms = 15000) { const end = Date.now() + ms; let v; while (Date.now() < end) { v = await fn(); if (v) return v; await sleep(300); } return v; }

(async () => {
  let b = null;
  const pages = [];
  try {
    if (!envVal("BANK_IBAN") || !envVal("CARD_PAYMENT_URL")) throw new Error("set the test CARD_PAYMENT_URL and BANK_IBAN in .env (see .env.example)");
    b = await launchBrowser();
    await prisma.user.deleteMany({ where: { phone: { in: [PHONE, PHONE2] } } });

    // ------------------------------------------------- A. sign up, paying by bank transfer
    const fam = await userPage(b.browser, null, { width: 390, height: 900 });
    const page = fam.page;
    pages.push(page);
    await page.goto(`${BASE}/join`, { waitUntil: "networkidle2", timeout: 120000 });
    await settle();
    await page.type(tid("join-name"), "E2E Paying Mother");
    await page.type(tid("join-phone"), PHONE);
    await click(page, "join-child-female");
    await page.select(tid("join-child-month"), "06");
    await page.select(tid("join-child-year"), "2025");
    await click(page, "join-consent");
    await click(page, "join-submit");
    await page.waitForSelector(tid("join-pin-step"), { timeout: 20000 });
    await page.type(tid("join-pin"), TEST_PIN);
    await page.type(tid("join-pin2"), TEST_PIN);
    await click(page, "join-pin-submit");
    await page.waitForSelector(tid("join-payment-step"), { timeout: 20000 });
    const pilotText = await page.$eval(tid("pay-pilot"), (e) => e.innerText).catch(() => "");
    r.check(PILOT_SHOWN ? "During the pilot the payment step says it's free with your code, without showing any code" : "PILOT_NOTE not set: no pilot note on the payment step",
      PILOT_SHOWN ? /Free during the pilot/.test(pilotText) && /your code/.test(pilotText) && /after the pilot/.test(pilotText) && !CODES.some((c) => pilotText.includes(c)) : !pilotText, pilotText.replace(/\s+/g, " "));
    await click(page, "pay-bank");
    const iban = await page.$eval(tid("pay-iban"), (e) => e.innerText).catch(() => "");
    const bankText = await page.$eval(tid("pay-bank-details"), (e) => e.innerText).catch(() => "");
    r.check("Bank transfer shows the account to pay (IBAN from the server's settings) and Rs 2,000", iban === envVal("BANK_IBAN") && /Rs 2,000/.test(bankText), `${iban} | ${bankText.replace(/\s+/g, " ")}`);
    await click(page, "pay-card");
    const link = await page.$eval(tid("pay-card-link"), (a) => ({ href: a.href, target: a.target, rel: a.rel })).catch(() => null);
    r.check("Card opens the payment partner's own page in a new tab (CARD_PAYMENT_URL)", link?.href === envVal("CARD_PAYMENT_URL") && link?.target === "_blank" && /noopener/.test(link?.rel || ""), JSON.stringify(link));
    r.check("Bloom 21 never asks for a card number itself", !(await page.$("input[autocomplete^='cc-']")) && !(await waitText(page, /CVV|CVC|expiry/i, 500)));
    await click(page, "pay-bank");
    await page.type(tid("pay-reference"), "ab");
    await click(page, "pay-submit");
    r.check("A transaction ID that's too short is caught on the phone", await waitText(page, /at least 4 letters or digits/));
    r.check("…and no account is made yet", !(await prisma.user.findUnique({ where: { phone: PHONE } })));
    await clear(page, "pay-reference");
    await page.type(tid("pay-reference"), "TXN-E2E-12345");
    await click(page, "pay-submit");
    r.check("Sending the payment details creates the account and opens /membership", await waitPath(page, /^\/membership$/), pathOf(page));
    await settle();
    r.check("/membership: 'We're checking your payment', with the reference", (await stateOf(page)) === "pending" && /TXN-E2E-12345/.test(await page.$eval(tid("membership-waiting"), (e) => e.innerText).catch(() => "")));
    const u = await prisma.user.findUnique({ where: { phone: PHONE }, include: { payments: true } });
    r.check("The account is paid, not yet open (no paidUntil); one payment waiting: bank, 2000", u?.plan === "paid" && !u.paidUntil && u.payments.length === 1 && u.payments[0].status === "pending" && u.payments[0].method === "bank" && u.payments[0].amountPkr === 2000,
      JSON.stringify(u?.payments?.map((p) => [p.method, p.amountPkr, p.status])));

    // ------------------------------------------------- B. while the payment waits
    const blocked = [];
    for (const p of ["/sage", "/community", "/child", "/settings", "/doctors"]) {
      await page.goto(`${BASE}${p}`, { waitUntil: "networkidle2" });
      if (pathOf(page) !== "/membership") blocked.push(`${p} → ${pathOf(page)}`);
    }
    r.check("Until it's confirmed, every app screen sends the family to /membership", blocked.length === 0, blocked.join(", "));
    await page.goto(`${BASE}/emergency`, { waitUntil: "networkidle2" });
    r.check("…but emergency help opens", pathOf(page) === "/emergency");
    const chat = await api(page, "/api/chat", { message: "What is tummy time?" });
    const convs = await api(page, "/api/conversations", null, "GET");
    r.check("…and the APIs treat the account as signed out (Sage's chat 401, chat history 401)", chat.status === 401 && convs.status === 401, `${chat.status} ${convs.status}`);
    await page.goto(`${BASE}/join`, { waitUntil: "networkidle2" });
    r.check("…and /join sends them back to /membership", pathOf(page) === "/membership", pathOf(page));

    // ------------------------------------------------- C. a mistyped transaction ID: send it again
    await settle();
    await click(page, "membership-resend");
    await page.waitForSelector(tid("pay-reference"), { timeout: 10000 });
    await page.type(tid("pay-reference"), "TXN-E2E-67890");
    await click(page, "pay-submit");
    await page.waitForSelector(tid("membership-sent"), { timeout: 15000 }).catch(() => null);
    const again = await prisma.payment.findMany({ where: { user: { phone: PHONE } } });
    r.check("Sending it again corrects the waiting payment (no second payment)", again.length === 1 && again[0].reference === "TXN-E2E-67890" && again[0].status === "pending", JSON.stringify(again.map((p) => p.reference)));

    // ------------------------------------------------- D. sign out, sign in again: still /membership
    await page.goto(`${BASE}/membership`, { waitUntil: "networkidle2" });
    await settle();
    await click(page, "membership-sign-out");
    r.check("Signing out on /membership opens 'Create your account'", await waitPath(page, /^\/join$/), pathOf(page));
    await settle();
    await click(page, "mode-back");
    await page.type(tid("join-phone"), PHONE);
    await page.type(tid("join-signin-pin"), TEST_PIN);
    await click(page, "join-submit");
    r.check("Signing in while the payment waits opens /membership (number + PIN, no code)", await waitPath(page, /^\/membership$/), pathOf(page));

    // ------------------------------------------------- E. the admin confirms
    const adm = await userPage(b.browser, DEMO.admin, { width: 1200, height: 1000 });
    pages.push(adm.page);
    await adm.page.goto(`${BASE}/admin`, { waitUntil: "networkidle2" });
    await settle();
    const pid = again[0].id;
    const listed = await adm.page.$eval(tid("payments"), (e) => e.innerText).catch(() => "");
    r.check("The admin's 'Payments to check' lists it: name, number, bank transfer, Rs 2,000, first month, reference", listed.includes("E2E Paying Mother") && listed.includes(PHONE) && /Bank transfer/.test(listed) && /Rs 2,000/.test(listed) && /First month/.test(listed) && listed.includes("TXN-E2E-67890"), listed.slice(0, 200).replace(/\s+/g, " "));
    // the list of new sign-ups (app/(app)/admin/page.tsx): the newest first, and how each one stands
    const signup = async () => {
      const id = (await prisma.user.findUnique({ where: { phone: PHONE }, select: { id: true } }))?.id;
      const older = (await prisma.user.findUnique({ where: { phone: DEMO.newMother }, select: { id: true } }))?.id; // not "the very first": another test may sign a family up at the same moment
      return adm.page.$$eval(`${tid("signups")} li`, (els, uid, old) => ({ newer: els.findIndex((e) => e.dataset.userId === uid) < els.findIndex((e) => e.dataset.userId === old), text: (els.find((e) => e.dataset.userId === uid)?.innerText || "").replace(/\s+/g, " ") }), id, older).catch(() => ({ newer: false, text: "" }));
    };
    const nCounts = async () => (await adm.page.$$eval(`${tid("signup-counts")} dd`, (els) => els.map((e) => Number(e.innerText)))).join(" ");
    const joined = await signup();
    r.check("'New sign-ups' shows the new family above older ones: name, number, payment to check", joined.newer && joined.text.includes("E2E Paying Mother") && joined.text.includes(PHONE) && /Payment to check/.test(joined.text), joined.text);
    const midnight = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date())}T00:00:00+05:00`);
    const parents = (gte) => prisma.user.count({ where: { role: "parent", ...(gte ? { createdAt: { gte } } : {}) } });
    const expected = [await parents(midnight), await parents(new Date(midnight.getTime() - 6 * DAY)), await parents()].join(" ");
    r.check("…with how many joined today, in the last 7 days and in all (families only, no staff)", (await nCounts()) === expected, `${await nCounts()} (expected ${expected})`);
    const hwp = await userPage(b.browser, DEMO.healthWorker, { width: 1200, height: 1000 });
    pages.push(hwp.page);
    await hwp.page.goto(`${BASE}/admin`, { waitUntil: "networkidle2" });
    r.check("A health worker doesn't see the list of sign-ups, nor the family's number", !(await hwp.page.$(tid("signups"))) && !(await hwp.page.content()).includes(PHONE));
    const hwTry = await api(hwp.page, `/api/admin/payment/${pid}`, { action: "confirm" });
    r.check("A health worker doesn't see payments and can't confirm one (403)", !(await hwp.page.$(tid("payments"))) && hwTry.status === 403, String(hwTry.status));
    const famTry = await api(page, `/api/admin/payment/${pid}`, { action: "confirm" });
    r.check("…nor can the family confirm their own (403)", famTry.status === 403, String(famTry.status));
    await click(adm.page, `li[data-payment-id='${pid}'] [data-testid='payment-confirm']`);
    const confirmed = await poll(async () => { const p = await prisma.payment.findUnique({ where: { id: pid } }); return p.status === "confirmed" ? p : null; });
    const after = await prisma.user.findUnique({ where: { phone: PHONE } });
    const days = after?.paidUntil ? Math.round((after.paidUntil.getTime() - confirmed.createdAt.getTime()) / DAY) : null;
    r.check("Confirming opens the account for one month from the day they paid", !!confirmed && days >= 28 && days <= 31 && confirmed.reviewedBy, `${days} days, by ${confirmed?.reviewedBy}`);
    const twice = await api(adm.page, `/api/admin/payment/${pid}`, { action: "confirm" });
    const stillOneMonth = (await prisma.user.findUnique({ where: { phone: PHONE } })).paidUntil.getTime() === after.paidUntil.getTime();
    r.check("Confirming twice can't add a second month (409)", twice.status === 409 && stillOneMonth, String(twice.status));
    await adm.page.reload({ waitUntil: "networkidle2" });
    r.check("…and it leaves the admin's list", !(await adm.page.$(`li[data-payment-id='${pid}']`)));
    r.check("…while 'New sign-ups' now says Paid", /Paid$/.test((await signup()).text), (await signup()).text);

    // ------------------------------------------------- F. the family can use Bloom 21
    await page.goto(`${BASE}/sage`, { waitUntil: "networkidle2" });
    r.check("Once confirmed, Sage opens", pathOf(page) === "/sage", pathOf(page));
    await page.goto(`${BASE}/membership`, { waitUntil: "networkidle2" });
    r.check("/membership: active, 'Paid until …'", (await stateOf(page)) === "active" && /Paid until/.test(await page.$eval(tid("membership-status"), (e) => e.innerText)));
    await page.goto(`${BASE}/settings`, { waitUntil: "networkidle2" });
    r.check("Settings shows the membership: 'Paid until …'", /Paid until/.test(await page.$eval(tid("membership-row"), (e) => e.innerText).catch(() => "")));

    // ------------------------------------------------- G. the month's end: reminder, then the grace week
    await prisma.user.update({ where: { phone: PHONE }, data: { paidUntil: new Date(Date.now() + 3 * DAY) } });
    await page.goto(`${BASE}/sage`, { waitUntil: "networkidle2" });
    r.check("Three days before the end: a reminder at the top with Renew", /ends on/.test(await page.$eval(tid("renew-banner"), (e) => e.innerText).catch(() => "")));
    await prisma.user.update({ where: { phone: PHONE }, data: { paidUntil: new Date(Date.now() - 2 * DAY) } });
    await page.goto(`${BASE}/sage`, { waitUntil: "networkidle2" });
    r.check("Two days after the end: Sage still opens (grace week) and the reminder says it ended", pathOf(page) === "/sage" && /ended on/.test(await page.$eval(tid("renew-banner"), (e) => e.innerText).catch(() => "")));
    await page.goto(`${BASE}/membership`, { waitUntil: "networkidle2" });
    r.check("/membership shows the grace week with the last day to renew", (await stateOf(page)) === "grace" && /Renew by/.test(await page.$eval(tid("membership-status"), (e) => e.innerText)));

    // ------------------------------------------------- H. the month ran out: pay by card; a rejected payment
    await prisma.user.update({ where: { phone: PHONE }, data: { paidUntil: new Date(Date.now() - 8 * DAY) } });
    await page.goto(`${BASE}/sage`, { waitUntil: "networkidle2" });
    r.check("A week after the end: Sage sends the family to /membership", pathOf(page) === "/membership", pathOf(page));
    r.check("…'Your membership has ended … Nothing has been deleted'", (await stateOf(page)) === "expired" && /Nothing has been deleted/.test(await page.$eval(tid("membership-status"), (e) => e.innerText)));
    r.check(PILOT_SHOWN ? "…and /membership's payment form has the pilot note too" : "…and /membership has no pilot note", PILOT_SHOWN === !!(await page.$(tid("pay-pilot"))));
    await settle();
    await click(page, "pay-card");
    await page.type(tid("pay-reference"), "RCPT-E2E-1");
    await click(page, "pay-submit");
    r.check("Paying by card: the receipt number is sent and the page says it will be checked", await page.waitForSelector(tid("membership-sent"), { timeout: 15000 }).then(() => true).catch(() => false));
    const card = await prisma.payment.findFirst({ where: { user: { phone: PHONE }, status: "pending" } });
    r.check("…a card payment of 2000 waits for the admin", card?.method === "card" && card?.amountPkr === 2000 && card?.reference === "RCPT-E2E-1");
    const rej = await api(adm.page, `/api/admin/payment/${card.id}`, { action: "reject" });
    await page.goto(`${BASE}/membership`, { waitUntil: "networkidle2" });
    r.check("When the admin rejects it, the family sees 'We couldn't confirm your payment' and can send it again", rej.status === 200 && (await stateOf(page)) === "rejected" && !!(await page.$(tid("pay-submit"))));

    // ------------------------------------------------- I. a collaboration code, later, on /membership
    await settle();
    await click(page, "pay-has-code");
    await page.type(tid("pay-code"), "0000");
    await click(page, "pay-submit");
    r.check("A wrong collaboration code is refused on /membership too", await waitText(page, /code isn't right/));
    await clear(page, "pay-code");
    await page.type(tid("pay-code"), COLLAB_CODE);
    await click(page, "pay-submit");
    r.check("7671 on /membership makes the account free and opens Sage", await waitPath(page, /^\/sage$/), pathOf(page));
    const freed = await prisma.user.findUnique({ where: { phone: PHONE } });
    r.check("…plan: collaboration, open with no end date", freed?.plan === "collab");
    await adm.page.reload({ waitUntil: "networkidle2" });
    r.check("…and 'New sign-ups' says Free with a code", /Free with a code$/.test((await signup()).text), (await signup()).text);

    // ------------------------------------------------- J. the sign-up API's rules
    const anon = await userPage(b.browser, null);
    pages.push(anon.page);
    await anon.page.goto(`${BASE}/join`, { waitUntil: "networkidle2" });
    const base = { phone: PHONE2, name: "E2E API Parent", relationship: "father", childSex: "male", childBorn: "2024-01", newPin: TEST_PIN };
    const noPay = await api(anon.page, "/api/auth/signup", base);
    const badMethod = await api(anon.page, "/api/auth/signup", { ...base, method: "paypal", reference: "X12345" });
    const noRef = await api(anon.page, "/api/auth/signup", { ...base, method: "card" });
    const badCode = await api(anon.page, "/api/auth/signup", { ...base, collabCode: "1111" });
    const noChild = await api(anon.page, "/api/auth/signup", { ...base, childSex: undefined, collabCode: COLLAB_CODE });
    const badPin = await api(anon.page, "/api/auth/signup", { ...base, newPin: "12", collabCode: COLLAB_CODE });
    r.check("No account without a payment or a code (payment_required)", noPay.status === 400 && noPay.code === "payment_required", JSON.stringify(noPay));
    r.check("…an unknown way of paying is refused", badMethod.status === 400 && badMethod.code === "payment_required", JSON.stringify(badMethod));
    r.check("…a payment needs its receipt number", noRef.status === 400 && noRef.code === "bad_reference", JSON.stringify(noRef));
    r.check("…a wrong code is refused", badCode.status === 400 && badCode.code === "bad_collab", JSON.stringify(badCode));
    r.check("…the child's details and a 4–6 digit PIN are still required", noChild.code === "child_info" && badPin.code === "bad_pin", `${noChild.code} ${badPin.code}`);
    r.check("…and none of these made an account", !(await prisma.user.findUnique({ where: { phone: PHONE2 } })));
    const viaCard = await api(anon.page, "/api/auth/signup", { ...base, method: "card", reference: "RCPT 7777" });
    r.check("A sign-up paying by card: a paid account waiting, sent to /membership", viaCard.ok && viaCard.next === "/membership" && viaCard.plan === "paid", JSON.stringify(viaCard));
    const taken = await api(anon.page, "/api/auth/signup", { ...base, step: "check" });
    r.check("…and the number is now taken", taken.status === 409 && taken.code === "phone_taken");
    const staffPay = await api(adm.page, "/api/membership", { method: "bank", reference: "TX99999" });
    r.check("Staff accounts have nothing to pay", staffPay.status === 400 && staffPay.code === "no_payment_needed", JSON.stringify(staffPay));
    await anon.page.goto(`${BASE}/privacy`, { waitUntil: "networkidle2" });
    r.check("The privacy policy says what's kept about payments, and that card numbers never reach Bloom 21", await waitText(anon.page, /Card numbers never reach Bloom 21/, 3000));

    const errs = pages.flatMap((p) => p.__errors || []);
    r.check("No page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    if (b) await b.close();
    const gone = await prisma.user.deleteMany({ where: { phone: { in: [PHONE, PHONE2] } } }); // sessions and payments cascade
    await prisma.user.update({ where: { phone: DEMO.admin }, data: { pinFails: 0 } }).catch(() => {});
    console.log(`(cleaned up ${gone.count} test accounts)`);
    await prisma.$disconnect();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
