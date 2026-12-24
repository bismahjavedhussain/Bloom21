/**
 * Doctors tab: the finder (need + city or GPS → nearest verified hospitals), saving an appointment, the calendar file,
 * the reminder on Sage, and who may see or change an appointment.
 *   node tests/e2e/doctors.cjs
 * Users: Fatima (new mother, Lahore, baby Hamza), Ayesha (another family), a signed-out visitor.
 * It deletes only the appointments it created (marked in the note).
 */
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Doctors");
const MARK = `DR-${Date.now().toString(36).toUpperCase()}`;
const tid = (id) => `[data-testid='${id}']`;
const firstCity = (page) => page.$eval(`${tid("doctor-results")} [data-testid=facility-card]`, (e) => e.innerText).catch(() => "");
const cardCities = (page) => page.$$eval(`${tid("doctor-results")} [data-testid=facility-card]`, (els) => els.map((e) => e.getAttribute("data-facility-id")));

(async () => {
  const { browser, close } = await launchBrowser();
  const created = [];
  try {
    const F = await userPage(browser, DEMO.newMother, { width: 390, height: 844 });
    const hamza = await prisma.child.findFirst({ where: { name: "Hamza" } });
    await F.page.goto(`${BASE}/doctors?need=pediatric_cardiology`, { waitUntil: "networkidle2", timeout: 120000 });
    await sleep(1200);

    // 1. Need and place come preset: heart doctor, and Lahore from Hamza's registration
    r.check("A ?need= link preselects the specialty chip", (await F.page.$eval(tid("need-pediatric_cardiology"), (b) => b.getAttribute("aria-checked"))) === "true");
    r.check("The city starts from the child's registration (Lahore)", (await F.page.$eval(tid("city-select"), (s) => s.value)) === "Lahore");
    const first = await firstCity(F.page);
    r.check("The first heart-care result is in Lahore", /Lahore/.test(first), first.split("\n").slice(0, 2).join(" | "));
    const links = await F.page.$$eval(`${tid("doctor-results")} [data-testid=facility-card]`, (els) => els.map((e) => ({
      tel: e.querySelector("[data-testid=facility-call]")?.getAttribute("href") || null,
      dir: e.querySelector("[data-testid=facility-directions]")?.getAttribute("href") || "",
    })));
    r.check("Every card has Directions (Google Maps)", links.length > 0 && links.every((l) => l.dir.startsWith("https://www.google.com/maps/dir/?api=1&destination=")));
    const facilities = await prisma.facility.findMany();
    const phones = new Set(facilities.filter((f) => f.phone).map((f) => f.phone.split(/[,/]/)[0].replace(/[^\d+]/g, "")));
    r.check("Call buttons dial only numbers from the verified directory", links.filter((l) => l.tel).length > 0 && links.filter((l) => l.tel).every((l) => phones.has(l.tel.replace("tel:", ""))));

    // 2. GPS (stubbed to Multan): ranking happens on the phone
    await F.ctx.overridePermissions(BASE, ["geolocation"]);
    await F.page.setGeolocation({ latitude: 30.2, longitude: 71.47 });
    let apiCalls = 0;
    F.page.on("request", (q) => { if (q.url().includes("/api/") && !q.url().includes("/api/auth")) apiCalls++; });
    await F.page.click(tid("use-location"));
    await F.page.waitForFunction(() => /Multan/.test(document.querySelector("[data-testid=where-status]")?.textContent || ""), { polling: 300, timeout: 20000 }).catch(() => null);
    r.check("'Use my location' finds the nearest city (Multan)", /Multan/.test(await F.page.$eval(tid("where-status"), (e) => e.textContent)));
    r.check("The nearest heart care is then in Multan", /Multan/.test(await firstCity(F.page)));
    r.check("The location is used on the phone only (no request sent)", apiCalls === 0, `${apiCalls} API requests`);

    // 3. Choosing a city re-ranks
    await F.page.select(tid("city-select"), "Karachi");
    await sleep(300);
    r.check("Choosing Karachi puts a Karachi hospital first", /Karachi/.test(await firstCity(F.page)));

    // 4. Honest about gaps: no speech therapy centre is listed yet
    await F.page.click(tid("need-speech_therapy"));
    await sleep(300);
    const none = await F.page.$(tid("none-offer"));
    const refer = await F.page.$$eval(`${tid("doctor-results")} [data-testid=facility-card]`, (els) => els.every((e) => /refer you/.test(e.innerText)));
    r.check("Speech therapy says no listed centre yet and offers child doctors who can refer", !!none && refer);

    // 5. Save an appointment from a hospital card (10:30 Pakistan time, tomorrow)
    await F.page.click(tid("need-pediatric_cardiology"));
    await F.page.select(tid("city-select"), "Lahore");
    await sleep(300);
    const facilityId = (await cardCities(F.page))[0];
    await F.page.$eval(`${tid("doctor-results")} [data-testid=facility-save]`, (b) => b.click());
    await F.page.waitForSelector(tid("appt-form"), { timeout: 10000 });
    const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date(Date.now() + 86400000));
    await F.page.$eval(tid("appt-date"), (el, v) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; s.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); }, tomorrow);
    await F.page.$eval(tid("appt-time"), (el) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; s.call(el, "10:30"); el.dispatchEvent(new Event("input", { bubbles: true })); });
    await F.page.type(tid("appt-note"), `${MARK} room 12`);
    r.check("The form starts with the hospital's name and the child", (await F.page.$eval(tid("appt-place"), (e) => e.value)).length > 3 && (await F.page.$eval(tid("appt-child"), (e) => e.value)) === hamza.id);
    // The sheet slides up; on a fast (production) build the click came before the button was on the screen.
    await F.page.waitForFunction((s) => { const b = document.querySelector(s)?.getBoundingClientRect(); return !!b && b.height > 0 && b.bottom <= innerHeight; }, { polling: 100, timeout: 10000 }, tid("appt-save"));
    await F.page.click(tid("appt-save"));
    await F.page.waitForSelector(tid("appt-notice"), { timeout: 20000 }).catch(() => null);
    const row = await prisma.appointment.findFirst({ where: { note: { contains: MARK } } });
    if (row) created.push(row.id);
    r.check("Saving stores it with the child and the hospital", !!row && row.childId === hamza.id && row.facilityId === facilityId && row.specialty === "pediatric_cardiology");
    r.check("The time is kept in Pakistan time (10:30 PKT = 05:30 UTC)", !!row && row.startsAt.toISOString() === `${tomorrow}T05:30:00.000Z`, row?.startsAt.toISOString());
    r.check("It appears under Your appointments", !!row && !!(await F.page.$(`[data-appt-id='${row.id}']`)));

    // 6. Calendar file
    if (row) {
      const ics = await F.page.evaluate(async (id) => { const res = await fetch(`/api/appointments/${id}/ics`); return { s: res.status, type: res.headers.get("content-type"), body: await res.text() }; }, row.id);
      const ymd = tomorrow.replace(/-/g, "");
      r.check("'Add to calendar' gives a calendar file with the right time and a day-before reminder",
        ics.s === 200 && /text\/calendar/.test(ics.type) && ics.body.includes("BEGIN:VEVENT") && ics.body.includes(`DTSTART:${ymd}T053000Z`) && ics.body.includes("TRIGGER:-P1D"), `${ics.s} ${ics.type}`);
    }

    // 7. It shows on the child's page and as a reminder on Sage
    await F.page.goto(`${BASE}/child/${hamza.id}?tab=appointments`, { waitUntil: "networkidle2" });
    r.check("The child's Appointments section lists it", (await F.page.$$eval(tid("appointment-row"), (els) => els.map((e) => e.innerText).join(" "))).includes("room 12"));
    await F.page.goto(`${BASE}/sage`, { waitUntil: "networkidle2" });
    const rem = await F.page.$eval(tid("appt-reminder"), (e) => e.innerText).catch(() => "");
    r.check("Sage shows a reminder the day before, with what to bring", /tomorrow/i.test(rem) && /CNIC/.test(rem), rem.replace(/\s+/g, " ").slice(0, 100));

    // 8. Another family can't see or change it; signed-out visitors get nothing
    const A = await userPage(browser, DEMO.mentor);
    await A.page.goto(`${BASE}/doctors`, { waitUntil: "domcontentloaded" });
    if (row) {
      const probe = await A.page.evaluate(async (id, childId) => ({
        patch: (await fetch(`/api/appointments/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "cancelled" }) })).status,
        del: (await fetch(`/api/appointments/${id}`, { method: "DELETE" })).status,
        ics: (await fetch(`/api/appointments/${id}/ics`)).status,
        list: JSON.stringify(await (await fetch("/api/appointments")).json()).includes(id),
        post: (await fetch("/api/appointments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ placeName: "X Hospital", specialty: "pediatrics", startsAt: new Date(Date.now() + 86400000).toISOString(), childId }) })).status,
      }), row.id, hamza.id);
      r.check("Another family can't change, delete or download it (404)", probe.patch === 404 && probe.del === 404 && probe.ics === 404, JSON.stringify(probe));
      r.check("…doesn't see it in their list", probe.list === false);
      r.check("…and can't add an appointment for another family's child (403)", probe.post === 403);
    }
    const anon = await userPage(browser, null);
    await anon.page.goto(`${BASE}/join`, { waitUntil: "domcontentloaded" });
    const anonStatus = await anon.page.evaluate(async () => [(await fetch("/api/appointments")).status, (await fetch("/api/appointments", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status]);
    r.check("Signed out, the appointments API refuses (401)", anonStatus.every((s) => s === 401), anonStatus.join(", "));

    // 9. The server checks every field
    const bad = await F.page.evaluate(async () => {
      const post = (b) => fetch("/api/appointments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((x) => x.status);
      const ok = { placeName: "Some Hospital", specialty: "pediatrics", startsAt: new Date(Date.now() + 86400000).toISOString() };
      return { far: await post({ ...ok, startsAt: "2099-01-01T05:00:00.000Z" }), spec: await post({ ...ok, specialty: "astrology" }), place: await post({ ...ok, placeName: "" }), note: await post({ ...ok, note: "x".repeat(301) }) };
    });
    r.check("Impossible dates, unknown doctors, empty places and long notes are refused (400)", Object.values(bad).every((s) => s === 400), JSON.stringify(bad));

    // 10. Done, then delete
    if (row) {
      await F.page.goto(`${BASE}/doctors`, { waitUntil: "networkidle2" });
      await sleep(1000);
      await F.page.$eval(`[data-appt-id='${row.id}'] [data-testid=appt-done]`, (b) => b.click());
      let st = null;
      for (let i = 0; i < 20 && st !== "done"; i++) { await sleep(300); st = (await prisma.appointment.findUnique({ where: { id: row.id } }))?.status; }
      r.check("'Done' marks it as done", st === "done");
      F.page.once("dialog", (d) => d.accept());
      await F.page.$eval(`[data-appt-id='${row.id}'] [data-testid=appt-delete]`, (b) => b.click());
      let gone = false;
      for (let i = 0; i < 20 && !gone; i++) { await sleep(300); gone = !(await prisma.appointment.findUnique({ where: { id: row.id } })); }
      r.check("'Delete' removes it", gone);
    }

    const overflow = await F.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    r.check("No sideways scrolling on a 390 px phone", overflow <= 0, `${overflow}px`);
    const errs = [F, A, anon].flatMap((u) => u.page.__errors);
    r.check("No page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    const del = await prisma.appointment.deleteMany({ where: { OR: [{ id: { in: created } }, { note: { contains: MARK } }] } });
    console.log(`(cleaned up ${del.count} test appointments)`);
    await prisma.$disconnect();
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
