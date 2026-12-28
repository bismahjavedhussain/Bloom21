/**
 * Registry journey: health worker registers a baby (5-step form) → care plan → duplicate check → the parent finds the
 * baby under their own number → another parent cannot → admin sees it with a follow-up call queued.
 *   node tests/e2e/registry.cjs
 */
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, signIn, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Registry");
const PARENT_PHONE = "03215550101";
const MOTHER = "E2E Test Mother";
const REGISTRAR_PHONE = "03215550102", OTHER_CONTACT = "03215550103"; // a mother who gives the father's number

const tid = (id) => `[data-testid='${id}']`;
async function typeInto(page, id, value) {
  const el = await page.waitForSelector(tid(id), { timeout: 20000 });
  await el.click({ clickCount: 3 });
  await el.type(value);
}
const click = async (page, id) => (await page.waitForSelector(tid(id), { timeout: 20000 })).evaluate((b) => b.click());
const panel = (page, n) => page.waitForSelector(tid(`reg-panel-${n}`), { timeout: 20000 });
const text = (page) => page.evaluate(() => document.body.innerText);

(async () => {
  const { browser, close } = await launchBrowser();
  let childId = null;
  try {
    const lhw = await userPage(browser, DEMO.healthWorker);
    const p = lhw.page;
    // The old address still works and lands on the new form
    await p.goto(`${BASE}/register`, { waitUntil: "networkidle0" });
    r.check("The old /register address opens the new registration form", p.url().endsWith("/child/new"), p.url().replace(BASE, ""));
    await sleep(1200); // let React attach its handlers

    // Step 1: Baby. Next without a date of birth shows the error under the field and stays on step 1.
    await typeInto(p, "reg-childName", "E2E Baby");
    await click(p, "reg-sex-female");
    await click(p, "reg-next");
    await sleep(400);
    const stay = await p.evaluate(() => ({ still: !!document.querySelector("[data-testid='reg-panel-1']"), err: [...document.querySelectorAll("[role=alert]")].map((e) => e.innerText).join(" | ") }));
    r.check("Next with a missing date of birth shows the error under the field", stay.still && /date of birth/i.test(stay.err), stay.err.slice(0, 80));
    const dob = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);
    await p.$eval(tid("reg-dateOfBirth"), (el, v) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      setter.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true }));
    }, dob);
    await click(p, "reg-next");
    // Step 2: Birth and home
    await panel(p, 2);
    await typeInto(p, "reg-city", "Sialkot");
    await typeInto(p, "reg-district", "Sialkot");
    await p.select(tid("reg-province"), "Punjab");
    await click(p, "reg-next");
    // Step 3: Health
    await panel(p, 3);
    await click(p, "reg-condition-heart_defect");
    await click(p, "reg-next");
    // Step 4: Family
    await panel(p, 4);
    await typeInto(p, "reg-motherName", MOTHER);
    await typeInto(p, "reg-guardianName", MOTHER);
    await typeInto(p, "reg-guardianPhone", "12345");
    await click(p, "reg-next");
    await sleep(400);
    r.check("A bad mobile number is caught on the Family step", !!(await p.$(tid("reg-panel-4"))) && /mobile number/i.test(await text(p)));
    await typeInto(p, "reg-guardianPhone", PARENT_PHONE);
    await click(p, "reg-next");
    // Step 5: Check and save
    await panel(p, 5);
    const review = await p.$eval(tid("reg-panel-5"), (e) => e.innerText);
    r.check("The last step reviews every answer before saving", ["E2E Baby", "Sialkot", "Punjab", MOTHER, PARENT_PHONE, "Heart problem"].every((s) => review.includes(s)));
    await click(p, "reg-save");
    await sleep(500);
    r.check("Saving needs the parent's agreement", /agreement is needed/i.test(await text(p)) && !(await p.$(tid("reg-done"))));
    await click(p, "reg-consent");
    await click(p, "reg-save");
    await p.waitForSelector(tid("reg-done"), { timeout: 30000 });
    const regNo = await p.$eval(tid("reg-number"), (e) => e.textContent.trim());
    r.check("A health worker can register a baby and gets a registry number", /^DS-PK-\d{4}-\d{6}$/.test(regNo), regNo);
    const child = await prisma.child.findFirst({ where: { registryNo: regNo }, include: { careTasks: true, callbacks: true } });
    childId = child && child.id;
    r.check("The baby gets a full checkup plan", child && child.careTasks.length >= 20, `${child ? child.careTasks.length : 0} tasks`);
    r.check("A newborn registration queues a follow-up call", child && child.callbacks.length > 0);
    r.check("A known heart problem makes that call urgent", child && child.callbacks.some((c) => c.priority === "urgent"));

    // child page + checklist
    await p.goto(`${BASE}/child/${childId}`, { waitUntil: "networkidle0" });
    await sleep(1000);
    r.check("The child page shows the heart scan is due", (await text(p)).includes("Heart scan (echocardiogram)"));
    r.check("A baby under 3 months gets the coral 'first 3 months' danger signs with a 1122 button", !!(await p.$(`${tid("first-months")} a[href='tel:1122']`)));
    const before = await prisma.careTask.findFirst({ where: { childId, code: "cbc_newborn" } });
    await p.$eval("[data-task-code='cbc_newborn'] [data-testid='task-toggle']", (b) => b.click());
    // Wait for the save itself (in dev mode the first request also compiles the route, which can take a few seconds).
    let after = null;
    for (let i = 0; i < 30; i++) {
      after = await prisma.careTask.findFirst({ where: { childId, code: "cbc_newborn" } });
      if (after?.status === "done") break;
      await sleep(500);
    }
    r.check("Ticking a checkup saves it", before.status === "pending" && after.status === "done");
    // Little steps at home (user, 2026-12-11): Try today → Done today → Done ✓; a further tap doesn't undo it, and it
    // stays done today after the page is opened again (a second tap used to undo it)
    const step = await p.$eval(`${tid("home-steps")} [data-testid^="step-"]`, (b) => b.dataset.testid);
    const stepState = () => p.$eval(tid(step), (b) => `${b.dataset.state}:${b.innerText.trim()}`);
    const states = [await stepState()];
    for (let i = 0; i < 3; i++) { await p.$eval(tid(step), (b) => b.click()); await sleep(300); states.push(await stepState()); }
    r.check("A home step goes Try today → Done today → Done, and another tap doesn't undo it",
      states[0] === "idle:Try today" && states[1] === "trying:Done today" && /^done:Done/.test(states[2]) && states[3] === states[2], states.join(" → "));
    await p.reload({ waitUntil: "networkidle0" });
    await sleep(800);
    r.check("…and it is still done after opening the page again", /^done:/.test(await stepState()));
    await p.click(tid("seg-breathing"));
    await p.waitForSelector(tid("breathing-history"), { timeout: 20000 });
    r.check("The Breathing section opens from the profile (and has its own address)", p.url().includes("tab=breathing") && (await text(p)).includes("No breathing checks yet"));
    await p.click(tid("seg-appointments"));
    await p.waitForSelector(tid("appointments"), { timeout: 20000 });
    r.check("The Appointments section links to the doctor finder", !!(await p.$(`${tid("appointments")} a[href='/doctors?child=${childId}']`)));

    // duplicate
    const regBody = { childName: "E2E Baby", dateOfBirth: dob, sex: "female", district: "Sialkot", province: "Punjab", diagnosisStatus: "suspected", knownConditions: [], motherName: MOTHER, guardianName: MOTHER, guardianPhone: PARENT_PHONE, relationship: "mother", consent: true };
    const post = (page, body) => page.evaluate(async (b) => { const res = await fetch("/api/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }); return { status: res.status, body: await res.json().catch(() => null) }; }, body);
    const dup = await post(p, regBody);
    r.check("Registering the same baby twice is caught as a duplicate", dup.status === 409 && dup.body?.duplicate?.registryNo === regNo);

    // the parent signs in with the registered number and finds the baby
    const parent = await userPage(browser, null);
    await signIn(parent.page, PARENT_PHONE);
    await parent.page.goto(`${BASE}/my`, { waitUntil: "networkidle0" });
    r.check("The old /my address opens the Child tab", parent.page.url().endsWith("/child"), parent.page.url().replace(BASE, ""));
    const card = await parent.page.$eval(tid("child-card"), (e) => e.innerText).catch(() => "");
    r.check("The parent sees the baby under their own number, with the next checkup", card.includes("E2E Baby") && card.includes("Next checkup"), card.replace(/\s+/g, " ").slice(0, 90));
    await parent.page.goto(`${BASE}/child/${childId}`, { waitUntil: "networkidle0" });
    r.check("The parent can open the baby's record", (await text(parent.page)).includes("Heart scan"));

    // another family cannot, and can't learn about the baby through the duplicate check either
    const other = await userPage(browser, DEMO.newMother);
    const res = await other.page.goto(`${BASE}/child/${childId}`, { waitUntil: "domcontentloaded" });
    r.check("Another family cannot open this record", res.status() === 404);
    const probe = await post(other.page, regBody);
    r.check("Another family's duplicate check doesn't reveal the record (no registry number)", probe.status === 409 && probe.body?.duplicate?.hidden === true && !JSON.stringify(probe.body).includes(regNo));

    // a parent who gives someone else's number as the contact still opens the child they registered (owner, 2026-12-28:
    // "we can't find this page" right after saving), and deleting their account deletes that child
    const reg = await userPage(browser, REGISTRAR_PHONE);
    const made = await post(reg.page, { ...regBody, childName: "E2E Other Number", guardianPhone: OTHER_CONTACT, relationship: "father" });
    const opened = await reg.page.goto(`${BASE}/child/${made.body?.id}`, { waitUntil: "networkidle0" });
    r.check("A parent can open the child they just registered under another contact number", made.status === 200 && opened.status() === 200 && (await text(reg.page)).includes("E2E Other Number"), `${made.status}, ${opened.status()}`);
    await reg.page.goto(`${BASE}/child`, { waitUntil: "networkidle0" });
    r.check("…and finds the child on the Child tab", (await text(reg.page)).includes("E2E Other Number"));
    r.check("…while another family still cannot open it", (await other.page.goto(`${BASE}/child/${made.body?.id}`, { waitUntil: "domcontentloaded" })).status() === 404);
    const gone = await reg.page.evaluate(() => fetch("/api/me", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "delete" }) }).then((x) => x.status));
    r.check("Deleting that parent's account deletes the child too", gone === 200 && !(await prisma.child.findUnique({ where: { id: made.body.id } })), String(gone));

    // the assistant knows where this family lives (Sialkot → nearest heart care in Lahore)
    const hospitals = await parent.page.evaluate(async (cid) => {
      const resp = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: "echo kahan se karwaun?", childId: cid }) });
      const lines = (await resp.text()).trim().split("\n").map((l) => JSON.parse(l));
      const meta = lines.find((l) => l.type === "meta");
      return (meta && meta.specialists ? meta.specialists : []).map((s) => `${s.city}${s.distanceKm ? ` ${s.distanceKm}km` : ""}`);
    }, childId);
    r.check("The assistant suggests hospitals near the registered family (Sialkot → Lahore)", hospitals[0] && hospitals[0].startsWith("Lahore"), hospitals.join(", "));

    // admin dashboard
    const admin = await userPage(browser, DEMO.admin);
    await admin.page.goto(`${BASE}/admin`, { waitUntil: "networkidle0" });
    r.check("The new registration appears on the registry dashboard", (await text(admin.page)).includes(regNo));
    r.check("Its follow-up call is in the callback queue", (await text(admin.page)).includes("New registration: confirm echocardiogram"));

    const errs = [lhw, parent, other, admin].flatMap((u) => u.page.__errors);
    r.check("No page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    if (childId) {
      await prisma.callback.deleteMany({ where: { childId } });
      await prisma.child.delete({ where: { id: childId } }).catch(() => {});
    }
    const left = await prisma.child.findMany({ where: { guardians: { some: { phone: OTHER_CONTACT } } }, select: { id: true } });
    for (const c of left) { await prisma.callback.deleteMany({ where: { childId: c.id } }); await prisma.child.delete({ where: { id: c.id } }).catch(() => {}); }
    await prisma.user.deleteMany({ where: { phone: REGISTRAR_PHONE } });
    const u = await prisma.user.findUnique({ where: { phone: PARENT_PHONE } });
    if (u) {
      await prisma.conversation.deleteMany({ where: { userId: u.id } });
      await prisma.callback.deleteMany({ where: { userId: u.id } });
      await prisma.session.deleteMany({ where: { userId: u.id } });
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
    await prisma.otp.deleteMany({ where: { phone: PARENT_PHONE } });
    console.log("(cleaned up the test registration)");
    await prisma.$disconnect();
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
