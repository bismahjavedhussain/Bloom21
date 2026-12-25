/**
 * Privacy policy, account deletion and the Android app link, end to end:
 *   node tests/e2e/account.cjs
 * Signed out: /privacy and /delete-account open without an account; /.well-known/assetlinks.json is valid JSON.
 * The policy's red ✕ goes back to the page before, closes a tab opened just for it, or else goes home. On the
 * sign-up form the policy opens in a sheet (the form keeps what was typed).
 * A fresh parent (a new number) gets a child they registered, a child a health worker registered for them, a chat,
 * a community post, an appointment, a report, a breathing check and a callback. Settings → Delete account (with
 * the confirmation) removes every one of them and signs out; the health worker's child stays, unlinked. The shared
 * demo accounts refuse deletion in demo mode. It creates and deletes only its own test data.
 */
const { spawnSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Privacy & account deletion");
const tid = (id) => `[data-testid="${id}"]`;
const MARK = `A${Date.now().toString(36).toUpperCase()}`; // base 36: a 13-digit number would be masked as a CNIC
const PHONE = `0349${String(Date.now()).slice(-7)}`;
const domClick = async (page, sel) => (await page.waitForSelector(sel, { timeout: 20000 })).evaluate((b) => b.click());
const settle = () => sleep(1500); // React attaches its handlers after the page loads

(async () => {
  const { browser, close } = await launchBrowser();
  const made = { hwChild: null, userId: null };
  try {
    // ---------------------------------------------- A. public pages, signed out
    const anon = await userPage(browser, null, { width: 390, height: 900 }, { langs: null });
    const p0 = anon.page;
    const res = await p0.goto(`${BASE}/privacy`, { waitUntil: "networkidle2" });
    const privacy = await p0.$eval(tid("privacy-page"), (e) => e.innerText).catch(() => "");
    r.check("The privacy policy opens without an account", res.status() === 200 && p0.url().endsWith("/privacy"), `${res.status()} ${p0.url().replace(BASE, "")}`);
    r.check("…before a language is chosen, in English and Urdu", /What the app keeps/.test(privacy) && /ایپ کیا رکھتی ہے/.test(privacy));
    r.check("…says what goes to Google, Microsoft and the hosting", /Google's Gemini API is used for Sage/.test(privacy) && /Microsoft/.test(privacy) && /servers we rent in Singapore/.test(privacy));
    r.check("…and that the registration form's quick fill goes to Gemini too", /Quick fill by voice.*is also sent to it, to fill in the form/.test(privacy));
    r.check("…without naming the hosting or email companies", !/\b(Render|Neon|Resend)\b/.test(privacy));
    r.check("…says Sage chats are locked with the family's PIN", /only your PIN opens/.test(privacy));
    r.check("…and how to delete (link to /delete-account)", !!(await p0.$(tid("privacy-delete-link"))));
    // Owner, 2026-12-17: a red ✕ leaves the policy (components/ui/CloseBack.tsx).
    const xb = await p0.evaluate(() => {
      const b = document.querySelector('[data-testid="privacy-close"]'), sos = document.querySelector('[data-testid="sos"]');
      if (!b) return null;
      const probe = document.createElement("i"); probe.style.background = "var(--alert)"; document.body.append(probe);
      const red = getComputedStyle(probe).backgroundColor; probe.remove();
      const rb = b.getBoundingClientRect(), rs = sos?.getBoundingClientRect();
      return { label: b.getAttribute("aria-label"), red: getComputedStyle(b).backgroundColor === red, size: Math.round(Math.min(rb.width, rb.height)), awayFromSos: !rs || rb.right < rs.left };
    });
    r.check("…with a red ✕ (\"Close\") at the start of the bar, away from SOS", /Close/.test(xb?.label || "") && xb.red && xb.size >= 44 && xb.awayFromSos, JSON.stringify(xb));
    const noScroll = await p0.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    r.check("No sideways scrolling on a 390 px phone", noScroll <= 0, `${noScroll}px`);
    await p0.goto(`${BASE}/delete-account`, { waitUntil: "networkidle2" });
    r.check("/delete-account opens without an account and offers sign-in", p0.url().endsWith("/delete-account") && !!(await p0.$(tid("delete-sign-in"))));
    await settle();
    await domClick(p0, 'a[href="/privacy"]'); // "Read the privacy policy"
    await p0.waitForSelector(tid("privacy-close"), { timeout: 20000 });
    await settle();
    await p0.$eval(tid("privacy-close"), (b) => b.click());
    const backToDelete = await p0.waitForFunction(() => location.pathname === "/delete-account", { polling: 300, timeout: 15000 }).then(() => true).catch(() => false);
    r.check("The ✕ goes back to the page before (Delete account → policy → ✕)", backToDelete, p0.url().replace(BASE, ""));
    const links = await p0.evaluate(async () => { const x = await fetch("/.well-known/assetlinks.json"); return { status: x.status, type: x.headers.get("content-type"), body: await x.json().catch(() => "bad") }; });
    r.check("/.well-known/assetlinks.json is public JSON (empty until the app's key is set)", links.status === 200 && /json/.test(links.type || "") && Array.isArray(links.body), JSON.stringify(links));

    // With the Android settings filled in, the file names the app and its key (the route itself, run with env).
    const out = spawnSync(process.execPath, ["--import", "tsx", "-e",
      "import('./app/api/assetlinks/route.ts').then(async (m) => console.log(JSON.stringify(await m.GET().json())))"],
      { env: { ...process.env, ANDROID_PACKAGE_NAME: "org.bloom21.app", ANDROID_CERT_SHA256: ` ${"ab:".repeat(31)}CD , not-a-print` }, encoding: "utf8", shell: false });
    let filled = null; try { filled = JSON.parse(out.stdout.trim().split("\n").pop()); } catch { /* shown below */ }
    const t = filled?.[0]?.target;
    r.check("With ANDROID_PACKAGE_NAME and ANDROID_CERT_SHA256 set, it lists the app and only the valid fingerprint", t?.package_name === "org.bloom21.app" && t?.sha256_cert_fingerprints?.length === 1 && t.sha256_cert_fingerprints[0] === `${"AB:".repeat(31)}CD`, out.stdout.trim().slice(0, 200) || out.stderr.slice(0, 200));

    // Sign-up: Read the privacy policy opens it in a sheet on the same page (owner, 2026-12-18: on an iPhone the old
    // new-tab link came back as a fresh sign-up page, so everything typed seemed lost). Its red ✕ closes it.
    const j = await userPage(browser, null, { width: 390, height: 900 }, { langs: "en" });
    await j.page.goto(`${BASE}/join`, { waitUntil: "networkidle2" });
    await settle();
    await j.page.type(tid("join-name"), "Sheet Test");
    const tabsBefore = (await j.ctx.pages()).length;
    await j.page.click(tid("join-privacy"));
    const sheetText = await j.page.waitForSelector(tid("privacy-sheet-body"), { timeout: 10000 }).then((el) => el.evaluate((e) => e.innerText)).catch(() => "");
    const tabsNow = (await j.ctx.pages()).length;
    r.check("On the sign-up form, Read the privacy policy opens it on the same page, no new tab", /What the app keeps/.test(sheetText) && tabsNow === tabsBefore && j.page.url().endsWith("/join"), `${tabsNow} tab(s)`);
    const redX = await j.page.$eval(tid("join-privacy-close"), (b) => {
      const probe = document.createElement("i"); probe.style.background = "var(--alert)"; document.body.append(probe);
      const red = getComputedStyle(probe).backgroundColor; probe.remove();
      return getComputedStyle(b).backgroundColor === red;
    }).catch(() => false);
    await j.page.$eval(tid("join-privacy-close"), (b) => b.click());
    await sleep(500);
    const kept = await j.page.$eval(tid("join-name"), (e) => e.value).catch(() => "");
    r.check("…its red ✕ closes it, and the form keeps what was typed", redX && !(await j.page.$(tid("privacy-sheet-body"))) && kept === "Sheet Test", `red ${redX}, name "${kept}"`);

    // A tab opened just for the policy (a shared link): the ✕ on /privacy closes that tab.
    const opened = j.ctx.waitForTarget((x) => x.url().endsWith("/privacy"), { timeout: 20000 });
    await j.page.evaluate(() => { window.open("/privacy", "_blank"); });
    const tab = await (await opened).page();
    await tab.waitForSelector(tid("privacy-close"), { timeout: 20000 });
    await settle();
    const closed = new Promise((res) => tab.once("close", () => res(true)));
    await tab.$eval(tid("privacy-close"), (b) => b.click());
    r.check("In a tab opened just for the policy, the ✕ closes that tab", await Promise.race([closed, sleep(8000).then(() => false)]));

    // A browser that won't let the page close its tab (here: closing switched off): home instead.
    const opened2 = j.ctx.waitForTarget((x) => x.url().endsWith("/privacy"), { timeout: 20000 });
    await j.page.evaluate(() => { window.open("/privacy", "_blank"); });
    const tab2 = await (await opened2).page();
    await tab2.waitForSelector(tid("privacy-close"), { timeout: 20000 });
    await settle();
    await tab2.evaluate(() => { window.close = () => {}; });
    await tab2.$eval(tid("privacy-close"), (b) => b.click());
    const home = await tab2.waitForFunction(() => ["/welcome", "/join"].includes(location.pathname), { polling: 300, timeout: 15000 }).then(() => true).catch(() => false);
    r.check("…and where the tab can't close, it goes to the home screen", home, tab2.url().replace(BASE, ""));
    await j.ctx.close();
    await anon.ctx.close();

    // ---------------------------------------------- B. a fresh parent with data of every kind
    const u = await userPage(browser, PHONE, { width: 390, height: 900 }, { langs: "en" });
    const page = u.page;
    const user = await prisma.user.findUnique({ where: { phone: PHONE } });
    made.userId = user?.id;
    r.check("A new parent signs up (test number)", !!user);
    const lhw = await prisma.user.findUnique({ where: { phone: DEMO.healthWorker } });
    const dob = new Date(Date.now() - 40 * 86400000);
    const child = (no, by, role) => ({ registryNo: `DS-PK-E2E-${MARK}-${no}`, dateOfBirth: dob, sex: "female", district: "Lahore", province: "Punjab", motherName: `${MARK} Mother`, registeredById: by, registeredByRole: role });
    const own = await prisma.child.create({ data: { ...child(1, user.id, "parent"), guardians: { create: { name: `${MARK} Mother`, phone: PHONE, relationship: "mother", consentAt: new Date(), userId: user.id } }, careTasks: { create: { code: "echo_newborn", title: "Echo", titleUr: "ایکو", dueDate: new Date() } } } });
    const hw = await prisma.child.create({ data: { ...child(2, lhw.id, "health_worker"), guardians: { create: { name: `${MARK} Mother`, phone: PHONE, relationship: "mother", consentAt: new Date(), userId: user.id } } } });
    made.hwChild = hw.id;
    await prisma.conversation.create({ data: { userId: user.id, childId: own.id, messages: { create: [{ role: "user", content: `${MARK} question` }, { role: "assistant", content: "answer" }] } } });
    await prisma.post.create({ data: { groupId: "newborn", userId: user.id, authorName: "E2E Parent", content: `${MARK} hello` } });
    await prisma.appointment.create({ data: { userId: user.id, childId: hw.id, placeName: "Test Hospital", specialty: "pediatrics", startsAt: new Date(Date.now() + 86400000) } });
    await prisma.report.create({ data: { childId: hw.id, createdById: user.id, kind: "thyroid", status: "saved", readNote: "typed" } });
    await prisma.breathCheck.create({ data: { childId: hw.id, userId: user.id, ageMonths: 1, tapBpm: 40, threshold: 60, result: "not_fast_by_count" } });
    await prisma.callback.create({ data: { childId: hw.id, phone: PHONE, reason: `${MARK} callback` } });
    await prisma.payment.create({ data: { userId: user.id, method: "bank", amountPkr: 2000, reference: `${MARK}-REF` } });

    // ---------------------------------------------- C. delete it from Settings
    await page.goto(`${BASE}/settings`, { waitUntil: "networkidle2" });
    await settle();
    r.check("Settings links to the privacy policy", !!(await page.$(`${tid("privacy-link")}`)));
    await domClick(page, tid("privacy-link"));
    await page.waitForSelector(tid("privacy-close"), { timeout: 20000 });
    await settle();
    await page.$eval(tid("privacy-close"), (b) => b.click());
    const backToSettings = await page.waitForFunction(() => location.pathname === "/settings", { polling: 300, timeout: 15000 }).then(() => true).catch(() => false);
    r.check("…and the policy's ✕ brings the parent back to Settings", backToSettings, page.url().replace(BASE, ""));
    await settle();
    await domClick(page, tid("delete-account"));
    await page.waitForSelector(tid("delete-account-form"), { timeout: 10000 });
    const form = await page.$eval(tid("delete-account-form"), (e) => e.innerText);
    r.check("The sheet says what is deleted and what stays", /can't be undone/.test(form) && /Deleted/.test(form) && /Kept/.test(form) && /national registry/.test(form));
    r.check("Delete stays off until the parent ticks the confirmation", await page.$eval(tid("delete-submit"), (b) => b.disabled));
    const stray = await page.evaluate(async () => (await fetch("/api/me", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: "{}" })).status);
    r.check("A request without the confirmation word is refused (400)", stray === 400, String(stray));
    await domClick(page, tid("delete-cancel"));
    await sleep(400);
    r.check("'Keep my account' closes the sheet and deletes nothing", !(await page.$(tid("delete-account-form"))) && !!(await prisma.user.findUnique({ where: { id: user.id } })));

    await domClick(page, tid("delete-account"));
    await page.waitForSelector(tid("delete-confirm"), { timeout: 10000 });
    await domClick(page, tid("delete-confirm"));
    await domClick(page, tid("delete-submit"));
    const doneShown = await page.waitForSelector(tid("delete-done"), { timeout: 20000 }).then(() => true).catch(() => false);
    r.check("Deleting shows 'Your account has been deleted'", doneShown);
    const toWelcome = await page.waitForFunction(() => location.pathname === "/welcome", { polling: 300, timeout: 15000 }).then(() => true).catch(() => false);
    r.check("…then goes to the welcome screen", toWelcome, page.url().replace(BASE, ""));
    const cookies = await page.cookies();
    r.check("The sign-in cookie is gone", !cookies.find((c) => c.name === "b21_session"));
    await page.goto(`${BASE}/settings`, { waitUntil: "networkidle2" });
    r.check("Settings now asks to sign in", /\/join/.test(page.url()), page.url().replace(BASE, ""));

    const left = {
      user: await prisma.user.count({ where: { id: user.id } }),
      sessions: await prisma.session.count({ where: { userId: user.id } }),
      otps: await prisma.otp.count({ where: { phone: PHONE } }),
      ownChild: await prisma.child.count({ where: { id: own.id } }),
      careTasks: await prisma.careTask.count({ where: { childId: own.id } }),
      chats: await prisma.message.count({ where: { content: `${MARK} question` } }),
      posts: await prisma.post.count({ where: { content: `${MARK} hello` } }),
      appointments: await prisma.appointment.count({ where: { userId: user.id } }),
      reports: await prisma.report.count({ where: { createdById: user.id } }),
      breath: await prisma.breathCheck.count({ where: { userId: user.id } }),
      callbacks: await prisma.callback.count({ where: { phone: PHONE } }),
      payments: await prisma.payment.count({ where: { userId: user.id } }),
    };
    const leftovers = Object.entries(left).filter(([, n]) => n > 0);
    r.check("Account, sessions, old codes, payments, chats, posts, appointments, reports, breathing checks and callbacks are all gone", leftovers.length === 0, JSON.stringify(left));
    r.check("The child the parent registered is deleted with its care plan", left.ownChild === 0 && left.careTasks === 0);
    const hwNow = await prisma.child.findUnique({ where: { id: hw.id }, include: { guardians: true } });
    r.check("The child a health worker registered stays in the registry, with the parent unlinked", !!hwNow && hwNow.guardians.length === 1 && hwNow.guardians[0].userId === null);
    made.userId = null;

    // ---------------------------------------------- D. shared demo accounts are protected in demo mode
    const demo = await userPage(browser, DEMO.mentor, { width: 390, height: 900 }, { langs: "en" });
    const demoRes = await demo.page.evaluate(async () => { const x = await fetch("/api/me", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "delete" }) }); return { status: x.status, body: await x.json() }; });
    r.check("A shared demo account can't be deleted in demo mode (403, explained)", demoRes.status === 403 && demoRes.body.code === "demo_account", JSON.stringify(demoRes));
    r.check("…and it still exists", !!(await prisma.user.findUnique({ where: { phone: DEMO.mentor } })));
    await demo.page.goto(`${BASE}/settings`, { waitUntil: "networkidle2" });
    await settle();
    await domClick(demo.page, tid("delete-account"));
    await domClick(demo.page, tid("delete-confirm"));
    await domClick(demo.page, tid("delete-submit"));
    const msg = await demo.page.waitForSelector(tid("delete-error"), { timeout: 15000 }).then((e) => e.evaluate((x) => x.innerText)).catch(() => "");
    r.check("The screen explains it's a shared demo account", /shared demo account/.test(msg), msg);
    r.check("No page errors", [p0, page, demo.page].every((pg) => !(pg.__errors || []).length));
  } catch (e) {
    console.error("TEST CRASHED:", e);
    r.check("The test ran to the end", false, String(e.message || e).slice(0, 200));
  } finally {
    // only this test's own data
    if (made.hwChild) {
      await prisma.callback.deleteMany({ where: { childId: made.hwChild } }).catch(() => {});
      await prisma.child.deleteMany({ where: { id: made.hwChild } }).catch(() => {});
    }
    await prisma.child.deleteMany({ where: { registryNo: { startsWith: `DS-PK-E2E-${MARK}` } } }).catch(() => {});
    if (made.userId) { // the deletion failed: remove the test account the slow way
      await prisma.post.deleteMany({ where: { userId: made.userId } }).catch(() => {});
      await prisma.conversation.deleteMany({ where: { userId: made.userId } }).catch(() => {});
      await prisma.user.deleteMany({ where: { id: made.userId } }).catch(() => {});
    }
    await prisma.otp.deleteMany({ where: { phone: PHONE } }).catch(() => {});
    await prisma.$disconnect();
    await close();
    r.done();
  }
})();
