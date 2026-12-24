/**
 * Heart watch, end to end, with a family and children made for this test (removed at the end):
 * first use → emergencies → a sign that means a doctor today → films (the model's answer is set here, once the real model counts a
 * made-up tummy) → a rise seen twice → the page for the doctor, on screen and printed → "a doctor has seen" → own count →
 * no internet → access.
 *   node tests/e2e/heart.cjs            SHOTS=<folder> also saves screenshots
 */
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter, scanPage } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Heart watch");
const PHONE = "03009991201", DAY = 86400000;
const NAME = "Zoya Test";
const tid = (id) => `[data-testid='${id}']`;
const clip = path.join(os.tmpdir(), `bloom21-heart-${process.pid}.webm`);

/** What /api/breathing/video answers: set by each step; null = the real model. */
let model = null;
const seenText = []; // everything the screens said, for "never normal"
const cut = []; // text that doesn't fit at 140% on a 360 px phone

async function cleanup() {
  const u = await prisma.user.findUnique({ where: { phone: PHONE } });
  const kids = await prisma.child.findMany({ where: { registryNo: { startsWith: "DS-PK-E2E-HEART" } }, select: { id: true } });
  await prisma.callback.deleteMany({ where: { childId: { in: kids.map((k) => k.id) } } });
  await prisma.child.deleteMany({ where: { id: { in: kids.map((k) => k.id) } } });
  if (u) await prisma.user.delete({ where: { id: u.id } });
}

(async () => {
  await cleanup();
  execFileSync(process.env.PYTHON_BIN || "python", ["-I", path.join(__dirname, "../fixtures/make_breathing.py"), clip, "32", "40"]);
  const { browser, close } = await launchBrowser();
  try {
    const { page } = await userPage(browser, PHONE, { width: 480, height: 1100 });
    const user = await prisma.user.findUnique({ where: { phone: PHONE } });
    const mk = (no, months, extra = {}) => prisma.child.create({ data: {
      registryNo: `DS-PK-E2E-HEART-${no}`, dateOfBirth: new Date(Date.now() - months * 30.44 * DAY), sex: "female", city: "Lahore", district: "Lahore", province: "Punjab",
      motherName: "E2E Heart Mother", registeredById: user.id, registeredByRole: "parent",
      guardians: { create: { name: "E2E Heart Mother", phone: PHONE, relationship: "mother", consentAt: new Date(), userId: user.id } }, ...extra } });
    const newborn = await mk(1, 4, {});
    const baby = await mk(2, 6, { name: NAME, knownConditions: '["heart_defect"]' });
    const older = await mk(3, 72, { name: "Older Test" });
    const add = (childId, days, bpm, o = {}) => prisma.heartCheck.create({ data: { childId, userId: user.id, ageMonths: 6 - days / 30.44, asleep: true, bpm, by: "video", sure: 0.9, level: "none", createdAt: new Date(Date.now() - days * DAY), ...o } });
    for (const [d, n] of [[42, 29], [35, 31], [28, 30], [21, 28], [14, 32], [8, 30]]) await add(baby.id, d, n, d === 35 ? { weightKg: 6.1 } : {});

    await page.setRequestInterception(true);
    page.on("request", (q) => {
      if (model && q.url().endsWith("/api/breathing/video")) q.respond({ status: model.status ?? 200, contentType: "application/json", body: JSON.stringify(model.body ?? {}) }).catch(() => {});
      else q.continue().catch(() => {});
    });
    const says = (bpm, sure = 0.9) => { model = { body: { ok: true, bpm, sure, quality: sure < 0.25 ? "low" : "good" } }; };
    const press = async (id) => { const el = await page.waitForSelector(tid(id), { timeout: 30000 }); await el.evaluate((b) => b.click()); };
    const text = async (id) => { const el = await page.waitForSelector(tid(id), { timeout: 60000 }); const s = await el.evaluate((x) => x.innerText); seenText.push(s); return s; };
    const has = async (id) => !!(await page.$(tid(id)));
    /** Does every text fit at the largest size on a small phone? (textfit.cjs checks the screens that need no saved checks.) */
    const fits = async (name) => {
      const view = page.viewport();
      const size = await page.evaluate(() => { const s = document.documentElement.style, was = s.getPropertyValue("--text-scale"); s.setProperty("--text-scale", "1.4"); return was; });
      await page.setViewport({ ...view, width: 360 });
      await sleep(500);
      cut.push(...(await page.evaluate(scanPage)).map((i) => `${name}: ${i}`));
      await page.setViewport(view);
      await page.evaluate((s) => { if (s) document.documentElement.style.setProperty("--text-scale", s); else document.documentElement.style.removeProperty("--text-scale"); }, size);
      await sleep(200);
    };
    const shot = async (name) => {
      await fits(name);
      if (!process.env.SHOTS) return;
      const view = page.viewport();
      await page.setViewport({ ...view, height: Math.min(6000, await page.evaluate(() => document.documentElement.scrollHeight)) });
      await page.evaluate(() => window.scrollTo(0, 0));
      await sleep(400);
      await page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`) });
      await page.setViewport(view);
    };
    /** Is it on the screen now, above the tab bar? */
    const inView = async (id) => { await sleep(700); return page.$eval(tid(id), (e) => { const b = e.getBoundingClientRect(), bar = document.querySelector("[data-testid='tabbar']"); return b.top >= 0 && b.top < (bar ? bar.getBoundingClientRect().top : innerHeight) - 60; }); };
    const open = async (url) => { await page.goto(`${BASE}${url}`, { waitUntil: "networkidle2", timeout: 120000 }); await sleep(700); };
    /** Time passes: every check of this child moves back by so many minutes. */
    const pass = async (childId, minutes) => { for (const p of await prisma.heartCheck.findMany({ where: { childId } })) await prisma.heartCheck.update({ where: { id: p.id }, data: { createdAt: new Date(p.createdAt.getTime() - minutes * 60000) } }); };
    const latest = (childId) => prisma.heartCheck.findFirst({ where: { childId }, orderBy: { createdAt: "desc" } });
    const calls = (childId) => prisma.callback.findMany({ where: { childId, reason: { startsWith: "Heart watch" } }, orderBy: { createdAt: "asc" } });
    /** From the first screen to the film: no danger signs, the given ticks, asleep. */
    const toFilm = async (child, ticks = []) => {
      await open(`/child/${child.id}/heart`);
      await press("heart-none");
      for (const t of ticks) await press(t);
      await press("heart-continue");
      await press("heart-asleep");
    };
    const upload = async () => { await press("mode-upload"); await (await page.waitForSelector(tid("breath-upload-input"))).uploadFile(clip); };
    const result = async () => { await page.waitForSelector(tid("heart-result"), { timeout: 60000 }); return { level: await page.$eval(tid("heart-result"), (e) => e.dataset.level), text: await text("heart-result") }; };
    /** Count from the replay (played fast; the count is in video time). */
    const countReplay = async (taps) => {
      await press("breath-start-counting");
      await page.waitForFunction(() => { const v = document.querySelector("video"); return v && !v.paused && v.currentTime > 0; }, { polling: 200, timeout: 30000 });
      await page.evaluate(() => { document.querySelector("video").playbackRate = 8; });
      const tap = await page.waitForSelector(tid("breath-tap"));
      for (let i = 0; i < taps; i++) { await tap.evaluate((b) => b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))); await sleep(40); }
      await page.waitForSelector(tid("breath-bpm"), { timeout: 60000 });
      await press("breath-see-result");
    };

    // ---------------------------------------------- first use, a baby without a heart condition on record
    await open(`/child/${newborn.id}?tab=breathing`);
    const intro = await text("heart-panel");
    r.check("Before the first film: what it does, how often, and what it can't say", /learns what is usual/.test(intro) && /two days apart/.test(intro) && /can't tell you that the heart is fine/.test(intro));
    r.check("…with the line that the limits are on trial", await has("heart-trial"));
    await shot("panel-first");
    await press("heart-start");
    await page.waitForSelector(tid("heart-danger"), { timeout: 60000 });
    await sleep(600);
    r.check("Eight danger signs come first", (await page.$$("[data-testid^='heart-danger-']")).length === 8);
    await press("heart-danger-puffy");
    r.check("One danger sign: emergency at once, with 1122", /This is an emergency/.test(await text("heart-emergency")) && await page.$eval(tid("heart-emergency"), (e) => !!e.querySelector("a[href='tel:1122']")));
    await page.setViewport({ width: 390, height: 700 });
    await press("heart-danger-puffy"); await press("heart-danger-puffy");
    r.check("…on a small phone it comes into view by itself, and Sage's button doesn't cover it", await inView("heart-emergency") && !(await has("sage-helper")));
    await page.setViewport({ width: 480, height: 1100 });
    await shot("danger-emergency");
    await press("heart-danger-puffy");
    r.check("…unticked, it goes away", !(await has("heart-emergency")));
    await press("heart-none");
    await page.waitForSelector(tid("heart-changes"));
    await press("heart-sign-tires"); await press("heart-sign-sweats");
    r.check("Tiring AND sweating in feeds: emergency at once, before any film", await has("heart-emergency"));
    await press("heart-sign-sweats");
    r.check("One of them alone isn't", !(await has("heart-emergency")));
    await shot("changes");
    await press("heart-continue");
    r.check("…but the doctor advice comes before the film, not after it", /children's doctor today/.test(await text("heart-already")));
    r.check("The film waits for \"asleep?\"", !(await has("breath-measure")));
    await press("heart-no-film");
    const t1 = await result();
    r.check("Saved without a count: a doctor today, and why", t1.level === "today" && /tired or breathless in feeds/.test(t1.text), t1.level);
    r.check("…with a button to the children's doctors", await page.$eval(tid("heart-concern-doctor"), (a) => /\/doctors\?child=\w+&need=pediatrics$/.test(a.getAttribute("href"))));
    await shot("result-today-sign");
    const c1 = await calls(newborn.id);
    r.check("…and a call-back for the team, in the app's own words", c1.length === 1 && c1[0].priority === "high" && c1[0].reason === "Heart watch: a doctor today — Gets tired or breathless in feeds, or feeds take longer", c1[0]?.reason);
    await prisma.heartCheck.deleteMany({ where: { childId: newborn.id } });

    // ---------------------------------------------- the real model counts a made-up tummy (32 a minute)
    model = null;
    await toFilm(newborn);
    await shot("film");
    await upload();
    await page.waitForSelector(tid("heart-counting"), { timeout: 10000 });
    await shot("counting");
    const real = await result();
    const saved = await latest(newborn.id);
    r.check("The video model counts the film by itself (a made-up tummy, 32 a minute)", saved?.by === "video" && Math.abs(saved.bpm - 32) <= 2, `${saved?.bpm} a minute, sureness ${saved?.sure?.toFixed(2)}`);
    r.check("The first film: \"1 of 3\", still learning the usual", real.level === "learning" && /film 1 of 3/.test(real.text));
    await shot("result-learning");

    // ---------------------------------------------- a baby with a heart condition and six earlier films (usual 30)
    await open(`/child/${baby.id}?tab=breathing`);
    const p0 = await text("heart-panel");
    r.check("The panel knows the usual rate, the trend and the checks so far", /about 30 \/ minute/.test(p0) && await has("heart-chart") && (await page.$$(tid("heart-row"))).length === 5 && /Show all 6/.test(p0));
    await shot("panel-usual");
    await page.focus(tid("heart-chart-plot"));
    await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft");
    r.check("The chart can be read with the keyboard", /32 breaths/.test(await text("heart-chart-tip")));
    await shot("panel-chart-tip");

    says(31);
    await toFilm(baby); await upload();
    const ok = await result();
    r.check("A usual count is only \"Saved\", with the next film in a week", ok.level === "none" && /^Saved/.test(ok.text) && /Next film/.test(ok.text));
    await shot("result-saved");

    await pass(baby.id, 2 * 1440);
    says(39);
    await toFilm(baby); await upload();
    const up1 = await result();
    r.check("39 when 30 is usual: film again in half an hour, no doctor yet", up1.level === "recheck" && /Film again in about half an hour/.test(up1.text) && !(await calls(baby.id)).length);
    await shot("result-recheck");
    await pass(baby.id, 40);
    await open(`/child/${baby.id}?tab=breathing`);
    r.check("The child's page keeps asking for that second film", /Film again/.test(await text("heart-open")));
    await shot("panel-recheck");

    says(55);
    await toFilm(baby); await upload();
    const dbl = await result();
    r.check("55 (over WHO's limit) right after 39: twice fast, a heart doctor today", dbl.level === "today" && /heart doctor today/.test(dbl.text));
    await prisma.heartCheck.deleteMany({ where: { childId: baby.id, bpm: { in: [39, 55] } } });
    await prisma.callback.deleteMany({ where: { childId: baby.id } });

    await toFilm(baby); await upload();
    const cnt = await result();
    r.check("55 out of nowhere: the video may count double, so the parent counts now", cnt.level === "recheck" && /your own count decides/.test(cnt.text) && !(await calls(baby.id)).length);
    await shot("result-count");
    await press("heart-count-again");
    await page.waitForSelector(tid("breath-replay"));
    await shot("count");
    await countReplay(20);
    const own = await result();
    const ownRow = await latest(baby.id);
    r.check("20 breaths in 40 seconds of film: 30 a minute, saved as the parent's own count", ownRow.by === "parent" && ownRow.bpm === 30 && own.level === "none", `${ownRow.bpm}, ${own.level}`);
    r.check("…and the result says it was lower than the last count", /Lower than the last count/.test(own.text));
    await open(`/child/${baby.id}?tab=breathing`);
    const plot = await page.$eval(tid("heart-chart-plot"), (e) => e.getAttribute("aria-label"));
    r.check("The 55 that the parent's count put right is in the list, but not on the chart", /^8 counts in sleep, the latest 30 a minute$/.test(plot) && /55/.test(await text("heart-history")), plot);

    says(38);
    await toFilm(baby);
    await upload(); await result();
    await pass(baby.id, 35);
    says(37);
    await toFilm(baby); await upload();
    const up2 = await result();
    r.check("Faster than usual in two films: the heart doctor today", up2.level === "today" && /Take Zoya Test to the heart doctor today/.test(up2.text) && /Faster than usual: 37 breaths/.test(up2.text));
    await shot("result-today");
    r.check("…one call-back for the team, high priority", (await calls(baby.id)).length === 1 && (await calls(baby.id))[0].priority === "high");

    // ---------------------------------------------- the open concern, and a doctor who has seen the child
    await open(`/child/${baby.id}?tab=breathing`);
    r.check("The concern stays on the child's page", /heart doctor today/.test(await text("heart-open")));
    await shot("panel-today");

    // ---------------------------------------------- the page for the doctor
    await press("heart-doctor-page");
    await page.waitForSelector(tid("doctor-sheet"), { timeout: 60000 });
    await sleep(600);
    const sheet = await text("doctor-sheet");
    r.check("The doctor's page: the child, the concern and why", /Zoya Test\s+5 months old \(born [^)]+\), girl/.test(sheet) && /advised the family to see a doctor that same day, because:\s+Faster than usual: 37 breaths a minute in sleep, usual about 30/.test(sheet) && /heart problem found or suspected/.test(sheet));
    r.check("…the numbers add up: 37 now, 30 usual, +7 (+23%), WHO 50", /37 a minute on/.test(sheet) && /about 30 a minute \(the middle of 8 counts\)/.test(sheet) && /\+7 a minute \(\+23%\)/.test(sheet) && /50 or more/.test(sheet));
    r.check("…what it can't do, that no heart doctor has confirmed the limits yet, and the credits", /not been tested on home videos or on children with Down syndrome/.test(sheet) && /No heart doctor has confirmed these limits yet/.test(sheet) && /not a diagnosis/.test(sheet) && /CHAT2/.test(sheet) && /72dd3rkttf/.test(sheet));
    await shot("doctor");
    await page.setCookie({ name: "b21_theme", value: "dark", url: BASE }, { name: "b21_text", value: "140", url: BASE }, { name: "b21_langs", value: "ur", url: BASE });
    await open(`/child/${baby.id}/heart/doctor`);
    r.check("In an Urdu app the page around it is Urdu, the sheet stays English", await page.$eval(tid("doctor-sheet"), (e) => e.lang === "en" && e.dir === "ltr" && !/[\u0600-\u06FF]/.test(e.innerText)) && /آپ یہ پوچھ سکتے ہیں/.test(await text("doctor-ask")));
    const pdf = Buffer.from(await page.pdf({ preferCSSPageSize: true, printBackground: true, ...(process.env.SHOTS ? { path: path.join(process.env.SHOTS, "doctor.pdf") } : {}) })).toString("latin1");
    await page.emulateMediaType("print");
    const paper = await page.evaluate((s) => { const e = document.querySelector(s), c = getComputedStyle(e); return { ink: c.color, back: c.backgroundColor, size: getComputedStyle(document.documentElement).fontSize, bar: getComputedStyle(document.querySelector("[data-testid='tabbar']")).display, buttons: document.querySelector("[data-testid='doctor-print']").offsetHeight }; }, tid("doctor-sheet"));
    await page.emulateMediaType(null);
    r.check("Printed from a dark screen with large text: one A4 page, light, without the app around it", (pdf.match(/\/Type\s*\/Page[^s]/g) || []).length === 1 && paper.ink === "rgb(31, 58, 95)" && paper.back === "rgb(255, 255, 255)" && paper.size === "12.5px" && paper.bar === "none" && paper.buttons === 0, JSON.stringify(paper));
    await fits("doctor, Urdu");
    await open(`/child/${baby.id}?tab=breathing`);
    await fits("panel, Urdu");
    await open(`/child/${baby.id}/heart`);
    await fits("start, Urdu");
    await press("heart-none");
    await fits("signs, Urdu");
    await page.setCookie({ name: "b21_theme", value: "light", url: BASE }, { name: "b21_text", value: "100", url: BASE }, { name: "b21_langs", value: "en", url: BASE });
    await open(`/child/${baby.id}/heart/doctor`);
    await press("doctor-share");
    const shared = await text("share-preview");
    r.check("Shared as text, in English: the concern, the numbers, the questions; not from Sage", /summary for the doctor/.test(shared) && /Faster than usual: 37/.test(shared) && /• Difference: \+7 a minute/.test(shared) && /At what breathing rate in sleep/.test(shared) && /From the heart watch in Bloom 21\. Not a diagnosis\.$/.test(shared.trim()) && !/Sage/.test(shared) && !(await has("share-family")));
    await press("share-inc-child");
    r.check("…and the name can be left out", !/Zoya/.test(await text("share-preview")));
    await open(`/child/${baby.id}?tab=breathing`);
    await press("heart-seen");
    await page.waitForSelector(tid("heart-confirm"));
    await shot("panel-seen-sheet");
    await press("heart-confirm");
    await page.waitForFunction((s) => !document.querySelector(s), { polling: 300, timeout: 20000 }, tid("heart-open"));
    r.check("\"A doctor has seen\": the concern closes and the usual is learned afresh", /still learning \(0 of 3\)/.test(await text("heart-usual")));

    // ---------------------------------------------- films that can't be counted, the weight
    says(30, 0.1);
    await toFilm(baby); await upload();
    r.check("A film the model isn't sure of is never used: film again, or count", /wasn't clear enough/.test(await text("heart-unclear")) && await has("heart-film-again") && await has("heart-count-myself"));
    await shot("unclear");
    const before = await prisma.heartCheck.count({ where: { childId: baby.id } });
    await open(`/child/${baby.id}/heart`);
    await press("heart-none");
    await page.waitForSelector(tid("heart-weight"));
    const weigh = async (s) => { const el = await page.$(tid("heart-weight")); await el.click({ clickCount: 3 }); await el.type(s); await press("heart-continue"); await sleep(150); };
    await weigh("heavy");
    r.check("A weight that isn't one is asked for again", /for example 4\.2/.test(await text("heart-changes")));
    await weigh("16");
    r.check("16 kg after 6.1 kg: asked about once", /Is 16 kg right\?/.test(await text("heart-changes")));
    await weigh("۶٫۴");
    await press("heart-no-film");
    await result();
    r.check("Urdu digits work, and a weight alone can be saved", (await latest(baby.id)).weightKg === 6.4 && await prisma.heartCheck.count({ where: { childId: baby.id } }) === before + 1);

    // ---------------------------------------------- no internet: the phone decides, and the check arrives once
    model = { status: 503, body: { ok: false, reason: "busy" } };
    await toFilm(baby, ["heart-sign-cold"]); await upload();
    r.check("The video check is down: the parent can count from the film", /couldn't be checked/.test(await text("heart-unclear")));
    await shot("failed");
    await press("heart-count-myself");
    await page.waitForSelector(tid("breath-replay"));
    const n0 = await prisma.heartCheck.count({ where: { childId: baby.id } });
    await page.setOfflineMode(true);
    await countReplay(36); // 54 a minute
    const off = await result();
    r.check("Without internet the phone decides by the same rules (54 counted: today)", off.level === "today" && /You're offline/.test(off.text) && await prisma.heartCheck.count({ where: { childId: baby.id } }) === n0);
    await shot("result-offline");
    const waiting = await page.evaluate(() => JSON.parse(localStorage.getItem("b21_outbox_v1") || "[]").filter((x) => x.kind === "heart-check"));
    await page.setOfflineMode(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    let arrived = 0;
    for (let i = 0; i < 40 && arrived <= n0; i++) { await sleep(500); arrived = await prisma.heartCheck.count({ where: { childId: baby.id } }); }
    const again = await page.evaluate((b) => fetch("/api/heart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((x) => x.status), waiting[0]?.body);
    r.check("Back online the check is sent, and sending it twice saves it once", arrived === n0 + 1 && again === 200 && await prisma.heartCheck.count({ where: { childId: baby.id } }) === n0 + 1, `${n0} → ${arrived}`);
    const lateRow = await latest(baby.id);
    r.check("…with the server's own decision", lateRow.bpm === 54 && lateRow.by === "parent" && lateRow.level === "today");

    // ---------------------------------------------- remove one
    await open(`/child/${baby.id}?tab=breathing`);
    const n1 = await prisma.heartCheck.count({ where: { childId: baby.id } });
    await press("heart-remove");
    await press("heart-confirm");
    let left = n1;
    for (let i = 0; i < 20 && left === n1; i++) { await sleep(300); left = await prisma.heartCheck.count({ where: { childId: baby.id } }); }
    r.check("A check can be removed", left === n1 - 1);

    // ---------------------------------------------- who may do what
    /** A page's status, asked from inside the browser: in production the service worker loads the pages, and goto() then has no response to read. */
    const status = (pg, url) => pg.evaluate((u) => fetch(u, { headers: { Accept: "text/html" } }).then((x) => x.status), url);
    const send = (pg, method, url, body) => pg.evaluate((m, u, b) => fetch(u, { method: m, headers: { "Content-Type": "application/json" }, ...(b ? { body: JSON.stringify(b) } : {}) }).then(async (x) => `${x.status} ${(await x.json().catch(() => ({}))).code || ""}`.trim()), method, url, body);
    const good = { childId: baby.id, asleep: true, bpm: 30, by: "parent" };
    const some = await latest(baby.id);
    r.check("Bad or empty checks are refused", (await send(page, "POST", "/api/heart", { ...good, bpm: 500 })).startsWith("400") && await send(page, "POST", "/api/heart", { childId: baby.id, asleep: true }) === "400 nothing_to_save");
    r.check("A video count without the model's sureness is no count", await send(page, "POST", "/api/heart", { ...good, by: "video" }) === "400 nothing_to_save");
    r.check("Not offered from the 5th birthday", await send(page, "POST", "/api/heart", { ...good, childId: older.id }) === "400 too_old" && await status(page, `/child/${older.id}/heart`) === 404);
    const other = await userPage(browser, DEMO.mentor, { width: 480, height: 900 });
    const hidden = [await send(other.page, "POST", "/api/heart", good), await send(other.page, "PATCH", "/api/heart", { childId: baby.id, seen: true }), await send(other.page, "DELETE", `/api/heart/${some.id}`)];
    r.check("Another family can't add, close or remove a check, or open the pages", hidden.every((x) => x === "404 not_found") && await status(other.page, `/child/${baby.id}/heart`) === 404 && await status(other.page, `/child/${baby.id}/heart/doctor`) === 404 && await status(page, `/child/${baby.id}/heart`) === 200, hidden.join(", "));
    const out = await userPage(browser, null, { width: 480, height: 900 });
    await out.page.goto(`${BASE}/welcome`, { waitUntil: "domcontentloaded" });
    r.check("Signed out: refused", (await send(out.page, "POST", "/api/heart", good)).startsWith("401"));

    const said = seenText.join("\n");
    r.check("No screen ever says \"normal\", \"healthy\" or \"all is well\"", !/\b(normal|healthy|all is well|no problem|nothing to worry)\b/i.test(said), (said.match(/.{0,30}\b(normal|healthy|all is well|no problem|nothing to worry)\b.{0,20}/i) || [""])[0]);
    r.check("At the largest text size on a small phone, no text is cut on any of these screens (English and Urdu)", cut.length === 0, [...new Set(cut)].slice(0, 4).join(" | ") + (cut.length > 4 ? ` (+${cut.length - 4} more)` : ""));
    r.check("No page errors", page.__errors.length === 0, page.__errors.slice(0, 2).join(" | "));
  } catch (e) {
    console.error("TEST CRASHED:", e);
    r.check("The test ran to the end", false, String(e.message || e).slice(0, 200));
  } finally {
    await cleanup().catch((e) => console.error("cleanup failed:", e.message));
    fs.rmSync(clip, { force: true });
    await prisma.$disconnect();
    await close();
    r.done();
  }
})();
