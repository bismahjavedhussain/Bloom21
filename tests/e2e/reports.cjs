/**
 * The report archive, end to end:
 *   node tests/e2e/reports.cjs
 * A parent (Fatima, baby Hamza) adds a lab report photo, Sage reads it with the local vision model, she checks the
 * values and saves; the report becomes part of what Sage keeps in mind; a typed report with a very low haemoglobin
 * shows the fixed "see a doctor today" message; a lab PDF is read from its text; a scanned PDF is read from its page
 * pictures (with page progress); a blank PDF asks for a photo.
 * Privacy: another parent, a health worker and a signed-out visitor can't see the reports, and Sage doesn't use
 * them when a health worker asks. Reading uses Ollama (qwen3-vl:4b-instruct): allow several minutes.
 * It only deletes the reports it created, and restores Hamza's checkups and Fatima's consent afterwards.
 */
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Reports");
const FIX = path.join(__dirname, "..", "fixtures");
const tid = (id) => `[data-testid="${id}"]`;

async function domClick(page, sel, timeout = 20000) {
  const el = await page.waitForSelector(sel, { timeout });
  await el.evaluate((b) => b.click());
}
/** Sets a React-controlled input, textarea or select the way typing would. */
async function setValue(handle, value) {
  await handle.evaluate((e, v) => {
    const proto = e.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : e.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(e, v);
    e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  }, value);
}
const rowsOf = (page) => page.$$eval(`${tid("review-form")} ${tid("review-row")}`, (rows) => rows.map((row) => {
  const v = (k) => row.querySelector(`[data-testid="row-${k}"]`)?.value ?? "";
  return { name: v("name"), value: v("value"), unit: v("unit"), range: v("refRange"), flag: row.querySelector('[data-testid="flag-chip"]')?.dataset.flag || "none" };
}));
/** Asks Sage through the real API and collects the streamed answer. */
async function ask(page, body) {
  const raw = await page.evaluate(async (b) => {
    const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
    return res.text();
  }, body);
  const events = raw.split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  return { meta: events.find((e) => e.type === "meta"), text: events.find((e) => e.type === "done")?.text || events.filter((e) => e.type === "token").map((e) => e.text).join("") };
}
const status = (page, url, init) => page.evaluate(async (u, i) => (await fetch(u, i)).status, url, init || {});

(async () => {
  const hamza = await prisma.child.findFirst({ where: { name: "Hamza" }, include: { careTasks: true } });
  if (!hamza) { console.error("Demo child Hamza not found: run npm run seed"); process.exit(1); }
  const fatima = await prisma.user.findUnique({ where: { phone: DEMO.newMother } });
  const before = { consent: fatima.reportsConsentAt, tasks: hamza.careTasks.map((t) => ({ id: t.id, status: t.status, completedAt: t.completedAt })) };
  const existing = (await prisma.report.findMany({ where: { childId: hamza.id }, select: { id: true } })).map((x) => x.id);
  await prisma.user.update({ where: { id: fatima.id }, data: { reportsConsentAt: null } }); // so the consent step shows

  const { browser, close } = await launchBrowser();
  try {
    const P = await userPage(browser, DEMO.newMother, { width: 390, height: 844 });
    const W = await userPage(browser, DEMO.healthWorker, { width: 390, height: 844 });
    const Q = await userPage(browser, DEMO.mentor);
    const anon = await userPage(browser, null);
    const url = `${BASE}/child/${hamza.id}?tab=reports`;
    // Warm up: on a freshly started dev server, compiling these routes in the middle of the flow can force a full page
    // reload (the confirmation vanished and the test lost its page). Ask for each once, signed out, before starting.
    for (const [method, p] of [["GET", "/api/reports?childId=x"], ["GET", "/api/reports/x"], ["POST", "/api/reports/x/read"], ["GET", "/api/reports/x/file"], ["PATCH", "/api/reports/x"]]) {
      await fetch(`${BASE}${p}`, { method }).catch(() => {});
    }

    // 1. The tab, and who can see it
    await P.page.goto(url, { waitUntil: "networkidle2", timeout: 120000 });
    await sleep(1500);
    r.check("A child's profile has a Reports section", !!(await P.page.$(tid("seg-reports"))) && !!(await P.page.$(tid("reports-panel"))));
    const over = await P.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    r.check("Four sections fit a phone (2×2); nothing scrolls sideways", over <= 0, `${over}px`);
    await W.page.goto(url, { waitUntil: "networkidle2", timeout: 120000 });
    r.check("A health worker is told reports are private, and sees none", !!(await W.page.$(tid("reports-staff-note"))) && !(await W.page.$(tid("reports-panel"))));

    // 2. Consent, the first time only
    await domClick(P.page, tid("report-add"));
    const consentText = await P.page.waitForSelector(tid("report-consent"), { timeout: 10000 }).then((e) => e.evaluate((x) => x.innerText)).catch(() => "");
    r.check("The first report asks for consent, saying who can see reports", /only you/i.test(consentText) && /health workers/i.test(consentText) && /delete/i.test(consentText));
    await domClick(P.page, tid("report-consent-agree"));
    await P.page.waitForSelector(tid("report-pick"), { timeout: 10000 });

    // 3. A photo of a lab report: Sage reads it, the parent checks
    await (await P.page.$(tid("report-file-input"))).uploadFile(path.join(FIX, "lab-report.png"));
    const readingShown = await P.page.waitForSelector(`${tid("report-card")}[data-status="reading"] ${tid("report-reading")}`, { timeout: 30000 }).then(() => true).catch(() => false);
    r.check("While Sage reads, the report says so ('Sage is reading…')", readingShown);
    const t0 = Date.now();
    const opened = await P.page.waitForSelector(tid("review-form"), { timeout: 300000 }).then(() => true).catch(() => false);
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    r.check("When reading is done, the check screen opens by itself", opened, `${secs} s`);
    await sleep(800);
    let rows = await rowsOf(P.page);
    const tsh = rows.find((x) => /tsh/i.test(x.name));
    const hb = rows.find((x) => /h(a)?emoglobin|\bhb\b/i.test(x.name));
    r.check("Sage read every result on the photo (5)", rows.length >= 5, `${rows.length}: ${rows.map((x) => `${x.name}=${x.value}`).join(", ")}`);
    r.check("TSH read as printed (8.2) and marked above the lab's range", tsh?.value === "8.2" && tsh?.flag === "high", JSON.stringify(tsh));
    r.check("Haemoglobin read (10.4) and marked below the range (the lab's L)", hb?.value === "10.4" && hb?.flag === "low", JSON.stringify(hb));
    const date = await P.page.$eval(tid("review-date"), (e) => e.value);
    const kind = await P.page.$eval(tid("review-kind"), (e) => e.value);
    r.check("The report's date and type were read", date === "2026-11-04" && kind === "thyroid", `${date}, ${kind}`);
    // Sage's misreads can be fixed: the value and the lab's mark are both editable, and the mark updates at once
    const tshRow = (await P.page.$$(`${tid("review-form")} ${tid("review-row")}`))[rows.indexOf(tsh)];
    const tshValue = tshRow && (await tshRow.$(tid("row-value")));
    const tshMark = tshRow && (await tshRow.$(tid("row-labFlag")));
    const markRead = tshMark ? await tshMark.evaluate((s) => s.value) : null;
    // Waits (polling) for the TSH row's flag to become the expected one: a busy machine can take a moment to re-render.
    const flagBecomes = (want) => P.page.waitForFunction((w) => {
      const row = [...document.querySelectorAll('[data-testid="review-form"] [data-testid="review-row"]')].find((r) => /tsh/i.test(r.querySelector('[data-testid="row-name"]')?.value || ""));
      return (row?.querySelector('[data-testid="flag-chip"]')?.dataset.flag || "none") === w;
    }, { polling: 300, timeout: 8000 }, want).then(() => want).catch(async () => (await rowsOf(P.page)).find((x) => /tsh/i.test(x.name))?.flag);
    if (tshMark) await setValue(tshMark, "");
    if (tshValue) await setValue(tshValue, "5.0");
    const flagAt5 = await flagBecomes("none"); // inside 0.7–6.4, no mark
    if (tshValue) await setValue(tshValue, "8.2");
    const flagAt82 = await flagBecomes("high"); // above the printed range, even with no mark
    if (tshMark) await setValue(tshMark, markRead || "H");
    r.check("Sage's 'H' is shown as the lab's mark, and can be changed", markRead === "H");
    r.check("Correcting a value or mark updates its flag at once (5.0: none, 8.2: above the range)", flagAt5 === "none" && flagAt82 === "high", `${flagAt5} → ${flagAt82}`);
    const suggested = await P.page.$eval(tid("review-task"), (s) => s.value);
    const suggestedTask = hamza.careTasks.find((t) => t.id === suggested);
    r.check("It suggests the matching checkup from the care plan (thyroid)", !suggested || /^tsh_/.test(suggestedTask?.code || ""), suggestedTask?.code || "(no thyroid checkup pending)");
    await domClick(P.page, tid("review-save"));
    const toast = await P.page.waitForSelector(tid("report-toast"), { timeout: 20000 }).then((e) => e.evaluate((x) => x.innerText)).catch(() => "");
    r.check("Saving confirms that Sage will keep it in mind", /saved/i.test(toast), toast.replace(/\s+/g, " ").slice(0, 120));
    const photoReport = await prisma.report.findFirst({ where: { childId: hamza.id, id: { notIn: existing }, mime: "image/jpeg" }, include: { findings: true } });
    const fl = Object.fromEntries((photoReport?.findings || []).map((f) => [f.code, f.flag]));
    r.check("Stored: the checked values, the lab's marks and a small photo", photoReport?.status === "saved" && fl.tsh === "high" && fl.hb === "low" && photoReport.sizeBytes < 800000, photoReport ? `${(photoReport.sizeBytes / 1024).toFixed(0)} KB, ${photoReport.findings.length} results` : "missing");
    if (suggestedTask && suggestedTask.status !== "done") {
      r.check("The linked checkup is now marked done", (await prisma.careTask.findUnique({ where: { id: suggested } })).status === "done");
    }
    const keyItems = await P.page.$$eval(tid("key-item"), (els) => els.map((e) => `${e.dataset.flag}:${e.innerText.replace(/\s+/g, " ")}`));
    r.check("'What Sage keeps in mind' lists the marked results (TSH, haemoglobin)", keyItems.some((k) => /high:.*TSH/i.test(k)) && keyItems.some((k) => /low:.*(Hb|emoglobin)/i.test(k)), keyItems.join(" | "));

    // 4. Opening a saved report
    await domClick(P.page, `${tid("report-card")}[data-report-id="${photoReport?.id}"] button`);
    await P.page.waitForSelector(tid("report-details"), { timeout: 10000 });
    const img = await P.page.waitForFunction(() => { const i = document.querySelector('[data-testid="report-details"] img[data-testid="report-file"]'); return i && i.complete && i.naturalWidth > 0 ? i.naturalWidth : 0; }, { polling: 500, timeout: 20000 }).then((h) => h.jsonValue()).catch(() => 0);
    const detailFlags = await P.page.$$eval(tid("details-row"), (els) => els.map((e) => e.dataset.flag));
    r.check("A saved report opens with its photo and every result", img > 0 && detailFlags.length >= 5, `photo ${img}px wide, ${detailFlags.length} results`);
    await P.page.keyboard.press("Escape");
    await sleep(500);

    // 5. Sage uses the reports (only for the child's parents)
    const a1 = await ask(P.page, { message: "Hamza is very sleepy and seems tired all the time. What should I do?", childId: hamza.id, langs: ["en"] });
    r.check("Sage answers with the child's reports in mind (and links to them)", (a1.meta?.reports?.count || 0) >= 1);
    r.check("Sage brings up the high thyroid result when the parent describes tiredness", /tsh|thyroid/i.test(a1.text), a1.text.replace(/\s+/g, " ").slice(0, 160));
    // A result or symptom must never be called normal/fine. "NOT normal", "outside / above / below / than normal"
    // (which say the opposite) and "fine motor" are not that.
    const reassure = [...a1.text.matchAll(/\b(normal|fine|nothing to worry)\b/gi)]
      .filter((m) => !/(\bnot|n't|\bno|outside|beyond|above|below|than|from)\s+(the\s+|\w+\s+)?$/i.test(a1.text.slice(Math.max(0, m.index - 20), m.index)) && !/^fine\s+motor/i.test(a1.text.slice(m.index)))
      .map((m) => a1.text.slice(Math.max(0, m.index - 50), m.index + 40).replace(/\s+/g, " "));
    r.check("…without calling any result or symptom normal or fine", reassure.length === 0, reassure.length ? `"${reassure[0]}"` : "");
    const a2 = await ask(W.page, { message: "Hamza is very sleepy. What should the family do?", childId: hamza.id, langs: ["en"] });
    r.check("When a health worker asks Sage about the child, the reports are not used", !!a2.meta && !a2.meta.reports);

    // 6. A typed report with a very low haemoglobin: the fixed "see a doctor today" message
    await domClick(P.page, tid("report-add"));
    const pickAgain = await P.page.waitForSelector(tid("report-pick"), { timeout: 10000 }).then(() => true).catch(() => false);
    r.check("Consent is asked only once", pickAgain && !(await P.page.$(tid("report-consent"))));
    await domClick(P.page, tid("report-type"));
    await P.page.waitForSelector(tid("review-form"), { timeout: 20000 });
    await domClick(P.page, tid("review-add-row"));
    const row = await P.page.waitForSelector(`${tid("review-form")} ${tid("review-row")}`);
    for (const [k, v] of [["name", "Haemoglobin"], ["value", "5.8"], ["unit", "g/dL"], ["refRange", "11 - 14"]]) await setValue(await row.$(tid(`row-${k}`)), v);
    const yesterday = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date(Date.now() - 86400000));
    await setValue(await P.page.$(tid("review-date")), yesterday);
    await setValue(await P.page.$(tid("review-task")), "");
    const alertBox = await P.page.waitForSelector(`${tid("review-form")} ${tid("report-alert")}[data-when="today"]`, { timeout: 5000 }).then((e) => e.evaluate((x) => x.innerText)).catch(() => "");
    r.check("Typing a very low haemoglobin shows 'See a doctor today' at once, with 1122", /doctor today/i.test(alertBox) && /1122/.test(alertBox), alertBox.replace(/\s+/g, " ").slice(0, 100));
    await domClick(P.page, tid("review-save"));
    await P.page.waitForFunction(() => !document.querySelector('[data-testid="review-form"]'), { polling: 500, timeout: 20000 }).catch(() => {});
    const alertItem = await P.page.waitForSelector(`${tid("key-item")}[data-flag="alert"]`, { timeout: 10000 }).then(() => true).catch(() => false);
    r.check("The urgent result is listed in what Sage keeps in mind", alertItem);

    // 7. A lab's PDF (digital, with text) and a scanned PDF
    await domClick(P.page, tid("report-add"));
    await P.page.waitForSelector(tid("report-pick"), { timeout: 10000 });
    await (await P.page.$(tid("report-file-input"))).uploadFile(path.join(FIX, "lab-report.pdf"));
    const pdfOpened = await P.page.waitForSelector(tid("review-form"), { timeout: 300000 }).then(() => true).catch(() => false);
    await sleep(800);
    rows = pdfOpened ? await rowsOf(P.page) : [];
    r.check("A lab's PDF is read from its text (all 5 results, TSH 8.2)", rows.length >= 5 && rows.some((x) => /tsh/i.test(x.name) && x.value === "8.2"), `${rows.length}: ${rows.map((x) => `${x.name}=${x.value} ${x.unit}`).join(", ")}`);
    await domClick(P.page, tid("review-later"));
    await sleep(600);
    await P.page.reload({ waitUntil: "networkidle2" });
    await sleep(1200);
    r.check("A report not checked yet waits as 'Check what Sage read', even after a reload", !!(await P.page.$(`${tid("report-card")}[data-status="review"] ${tid("report-check")}`)));
    await domClick(P.page, tid("report-add"));
    await P.page.waitForSelector(tid("report-pick"), { timeout: 10000 });
    // A scanned PDF has no text: the picture of each page is taken out and read like a photo, with page progress
    await (await P.page.$(tid("report-file-input"))).uploadFile(path.join(FIX, "lab-report-scan.pdf"));
    const progress = await P.page.waitForFunction(() => {
      const t = document.querySelector('[data-testid="report-reading"]')?.textContent || "";
      return /page\s*1\s*of\s*1/i.test(t) ? t : "";
    }, { polling: 500, timeout: 60000 }).then((h) => h.jsonValue()).catch(() => "");
    r.check("While a scan is read, its card shows the page ('Reading page 1 of 1')", !!progress, String(progress).replace(/\s+/g, " ").slice(0, 60));
    const scanOpened = await P.page.waitForSelector(tid("review-form"), { timeout: 300000 }).then(() => true).catch(() => false);
    await sleep(800);
    const scanRows = scanOpened ? await rowsOf(P.page) : [];
    r.check("A scanned PDF (pictures, no text) is read from its page pictures (all 5 results, TSH 8.2)", scanRows.length >= 5 && scanRows.some((x) => /tsh/i.test(x.name) && x.value === "8.2" && x.flag === "high"), `${scanRows.length}: ${scanRows.map((x) => `${x.name}=${x.value}`).join(", ")}`);
    const scanId = await P.page.$eval(tid("review-form"), (f) => f.dataset.reportId).catch(() => null);
    await domClick(P.page, tid("review-delete"));
    await domClick(P.page, tid("review-delete-confirm"));
    await sleep(1000);
    r.check("A report can be deleted before it is saved", !!scanId && !(await P.page.$(tid("review-form"))) && !(await prisma.report.findUnique({ where: { id: scanId } })));
    // A PDF with neither text nor a page picture is the only kind that asks for a photo instead
    await domClick(P.page, tid("report-add"));
    await P.page.waitForSelector(tid("report-pick"), { timeout: 10000 });
    await (await P.page.$(tid("report-file-input"))).uploadFile(path.join(FIX, "blank.pdf"));
    const blankNote = await P.page.waitForFunction(() => document.querySelector('[data-testid="review-form"] [data-testid="read-note"]')?.dataset.note || "", { polling: 500, timeout: 60000 })
      .then((h) => h.jsonValue()).catch(() => "not shown");
    r.check("A PDF with no text and no page picture asks for a photo instead", blankNote === "scanned_pdf", blankNote);
    await domClick(P.page, tid("review-delete"));
    await domClick(P.page, tid("review-delete-confirm"));
    await sleep(1000);

    // 8. Privacy and safety of the files
    const fileUrl = `/api/reports/${photoReport?.id}/file`;
    const others = [
      await status(Q.page, `/api/reports?childId=${hamza.id}`), await status(Q.page, `/api/reports/${photoReport?.id}`), await status(Q.page, fileUrl),
      await status(W.page, `/api/reports?childId=${hamza.id}`), await status(W.page, fileUrl),
    ];
    r.check("Another parent and a health worker get 'not found' for the reports and the file", others.every((s) => s === 404), others.join(", "));
    await anon.page.goto(`${BASE}/emergency`, { waitUntil: "domcontentloaded" });
    r.check("Signed out, the file needs sign-in (401)", (await status(anon.page, fileUrl)) === 401);
    const headers = await P.page.evaluate(async (u) => { const res = await fetch(u); return { s: res.status, cache: res.headers.get("cache-control"), type: res.headers.get("content-type"), csp: res.headers.get("content-security-policy") }; }, fileUrl);
    r.check("The parent's own file is never cached and can't run as a page", headers.s === 200 && /no-store/.test(headers.cache || "") && headers.type === "image/jpeg" && /sandbox/.test(headers.csp || ""), JSON.stringify(headers));
    const bad = await P.page.evaluate(async (childId) => {
      const send = async (blob, name) => { const fd = new FormData(); fd.set("childId", childId); fd.set("file", blob, name); return (await fetch("/api/reports", { method: "POST", body: fd })).status; };
      const big = new Uint8Array(11 * 1024 * 1024); big.set([0x25, 0x50, 0x44, 0x46, 0x2d]);
      return { text: await send(new Blob(["hello, not a photo"], { type: "image/jpeg" }), "fake.jpg"), html: await send(new Blob(["<html><script>alert(1)</script>"], { type: "image/png" }), "x.png"), big: await send(new Blob([big], { type: "application/pdf" }), "big.pdf") };
    }, hamza.id);
    r.check("Files that aren't photos or PDFs are refused (checked by their bytes)", bad.text === 400 && bad.html === 400, JSON.stringify(bad));
    r.check("Files over 10 MB are refused", bad.big === 413);

    // 9. Deleting a saved report
    await domClick(P.page, `${tid("report-card")}[data-report-id="${photoReport?.id}"] button`);
    await P.page.waitForSelector(tid("report-details"), { timeout: 10000 });
    await domClick(P.page, tid("report-delete"));
    await domClick(P.page, tid("report-delete-confirm"));
    await sleep(1200);
    const goneUi = !(await P.page.$(`${tid("report-card")}[data-report-id="${photoReport?.id}"]`));
    const goneDb = !(await prisma.report.findUnique({ where: { id: photoReport?.id || "x" } })) && (await prisma.finding.count({ where: { reportId: photoReport?.id || "x" } })) === 0;
    r.check("Deleting a report removes it, its photo and its results", goneUi && goneDb);
    r.check("…and the deleted file can no longer be fetched", (await status(P.page, fileUrl)) === 404);

    const errs = [P, W, Q, anon].flatMap((x) => x.page.__errors);
    r.check("No page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    const mine = await prisma.report.deleteMany({ where: { childId: hamza.id, id: { notIn: existing } } });
    for (const t of before.tasks) await prisma.careTask.update({ where: { id: t.id }, data: { status: t.status, completedAt: t.completedAt } }).catch(() => {});
    await prisma.user.update({ where: { id: fatima.id }, data: { reportsConsentAt: before.consent } });
    console.log(`(cleaned up ${mine.count} test reports; restored Hamza's checkups and Fatima's consent)`);
    await prisma.$disconnect();
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
