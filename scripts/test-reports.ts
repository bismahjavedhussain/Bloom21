/**
 * Unit tests for the report archive's rules (no database, no model):
 *   npx tsx scripts/test-reports.ts
 * Flags come only from the lab's mark or its printed range; urgent results come from fixed, unit-aware rules;
 * look-alike test names never trigger them; Sage's summary quotes values as printed.
 */
import { computeFlag, parseRange, parseReportDate, parseValue } from "../lib/reports/flags";
import { guessKind, suggestTask, testCode } from "../lib/reports/codes";
import { criticalAlerts } from "../lib/reports/critical";
import fs from "node:fs";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { mergeReads, normalizeRead, pdfText } from "../lib/reports/extract";
import { encodePng, scanPageImages, shrinkRgb } from "../lib/reports/scan";
import { summarizeReports } from "../lib/reports/memory";
import { relevantResults } from "../lib/reports/relevance";

let pass = 0, fail = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) pass++; else { fail++; console.log(`  ✗ ${label}${detail ? " — " + detail : ""}`); }
}
const eq = (label: string, got: unknown, want: unknown) => check(label, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// --- numbers and ranges
eq("value 8.2", parseValue("8.2"), { num: 8.2, cmp: null });
eq("value with Pakistani grouping 1,50,000", parseValue("1,50,000")?.num, 150000);
eq("value <0.01", parseValue("<0.01"), { num: 0.01, cmp: "<" });
eq("value 'Positive' has no number", parseValue("Positive"), null);
eq("range 0.7 - 6.4", parseRange("0.7 - 6.4"), { lo: 0.7, hi: 6.4 });
eq("range with an en dash and 'to'", [parseRange("11.0 – 14.0"), parseRange("150 to 450")], [{ lo: 11, hi: 14 }, { lo: 150, hi: 450 }]);
eq("range '< 5.0'", parseRange("< 5.0"), { lo: null, hi: 5 });
eq("range 'up to 5'", parseRange("Up to 5"), { lo: null, hi: 5 });
eq("range '> 40'", parseRange("> 40"), { lo: 40, hi: null });
eq("range with thousands 4,000 - 11,000", parseRange("4,000 - 11,000"), { lo: 4000, hi: 11000 });
eq("age-banded ranges are not used (ambiguous)", parseRange("Newborn 1.0-39.0; Infant 0.7-6.4"), null);

// --- flags: only from the lab's mark or its printed range
eq("lab's H wins", computeFlag("5.0", "0.7 - 6.4", "H"), "high");
eq("above the printed range", computeFlag("8.2", "0.7 - 6.4", null), "high");
eq("below the printed range", computeFlag("10.4", "11.0 - 14.0", null), "low");
eq("inside the range: none (never 'normal')", computeFlag("1.1", "0.9 - 1.7", null), "none");
eq("no range and no mark: none", computeFlag("7.8", null, null), "none");
eq("'<0.01' below a range starting at 0.5", computeFlag("<0.01", "0.5 - 5", null), "low");
eq("'<5' inside 0-10 cannot be told", computeFlag("<5", "0 - 10", null), "none");
eq("hearing screening 'Refer'", computeFlag("Refer (right ear)", null, null), "abnormal");
eq("'Pass' is not marked", computeFlag("Pass", null, null), "none");
eq("Rh 'Positive' without a lab mark is not marked", computeFlag("Positive", null, null), "none");
eq("lab marks: L, *, Abnormal, ↑", ["L", "*", "Abnormal", "↑"].map((f) => computeFlag("1", null, f)), ["low", "abnormal", "abnormal", "high"]);
eq("'N' / 'Normal' marks are ignored (not a flag)", [computeFlag("1", null, "N"), computeFlag("1", null, "Normal")], ["none", "none"]);

// --- dates
const today = new Date("2026-12-10T12:00:00+05:00");
eq("date 2026-11-04", parseReportDate("2026-11-04", today), "2026-11-04");
eq("date 04-Nov-2026", parseReportDate("04-Nov-2026", today), "2026-11-04");
eq("date 4 November 2026", parseReportDate("4 November 2026", today), "2026-11-04");
eq("date 04/11/2026 is day first (Pakistan)", parseReportDate("04/11/2026", today), "2026-11-04");
eq("date Nov 4, 2026", parseReportDate("Nov 4, 2026", today), "2026-11-04");
eq("a future date is rejected", parseReportDate("2027-01-01", today), null);
eq("an impossible date is rejected", parseReportDate("31/02/2026", today), null);

// --- test names, including look-alikes that must not trigger urgent rules
eq("TSH / Free T4 / T4", ["TSH", "Free T4", "FT4", "T4 (Total)"].map(testCode), ["tsh", "ft4", "ft4", "t4"]);
eq("Hb names", ["Haemoglobin (Hb)", "Hemoglobin", "HGB"].map(testCode), ["hb", "hb", "hb"]);
eq("MCH / MCHC are not Hb", ["MCH", "MCHC", "Mean corpuscular haemoglobin"].map(testCode), ["mch", "mch", "mch"]);
eq("MPV / PDW are not platelets", ["MPV", "Mean platelet volume", "PDW"].map(testCode), ["mpv", "mpv", "pdw"]);
eq("platelets and white cells", ["Platelet count", "PLT", "Total WBC count", "TLC", "Total Leucocyte Count"].map(testCode), ["platelets", "platelets", "wbc", "wbc", "wbc"]);
eq("HbA1c and TIBC are their own tests", ["HbA1c", "TIBC"].map(testCode), ["hba1c", "tibc"]);
eq("direct vs total bilirubin", ["Bilirubin (Direct)", "Total bilirubin"].map(testCode), ["bilirubin_direct", "bilirubin"]);
eq("Blastocystis (a stool test) is not blasts", testCode("Blastocystis hominis"), null);
eq("unknown test has no code", testCode("Vitamin B12"), null);
eq("kind from codes", guessKind(["tsh", "hb"]), "thyroid");
eq("kind from words", [guessKind([], "Echocardiography report: small ASD"), guessKind([], "OAE screening"), guessKind([], "Karyotype 47,XY,+21")], ["heart", "hearing", "genetics"]);

const tasks = [
  { id: "a", code: "tsh_newborn", status: "done", dueDate: "2026-01-05" },
  { id: "b", code: "tsh_6m", status: "pending", dueDate: "2026-07-01" },
  { id: "c", code: "tsh_12m", status: "pending", dueDate: "2027-01-01" },
  { id: "d", code: "hb_12m", status: "pending", dueDate: "2027-01-01" },
];
eq("a thyroid report suggests the earliest pending thyroid checkup", suggestTask("thyroid", tasks)?.id, "b");
eq("no pending blood checkup → none done either → the pending one", suggestTask("blood", tasks)?.id, "d");
eq("'other' suggests nothing", suggestTask("other", tasks), null);

// --- urgent results (fixed rules), units respected
const alerts = (rs: { code: string | null; name: string; value: string; unit?: string | null }[], imp?: string) => criticalAlerts(rs, imp).map((a) => `${a.code}:${a.when}`);
eq("Hb 6.1 g/dL → today", alerts([{ code: "hb", name: "Hb", value: "6.1", unit: "g/dL" }]), ["hb_very_low:today"]);
eq("Hb 61 g/L → today", alerts([{ code: "hb", name: "Hb", value: "61", unit: "g/L" }]), ["hb_very_low:today"]);
eq("Hb 10.4 g/dL → nothing", alerts([{ code: "hb", name: "Hb", value: "10.4", unit: "g/dL" }]), []);
eq("platelets 30 ×10^3/µL → today", alerts([{ code: "platelets", name: "PLT", value: "30", unit: "x10^3/uL" }]), ["platelets_very_low:today"]);
eq("platelets 30,000 /cumm → today", alerts([{ code: "platelets", name: "PLT", value: "30,000", unit: "/cumm" }]), ["platelets_very_low:today"]);
eq("platelets 1.5 lac/cumm (150,000) → nothing", alerts([{ code: "platelets", name: "PLT", value: "1.5", unit: "lac/cumm" }]), []);
eq("platelets 0.3 lac → today", alerts([{ code: "platelets", name: "PLT", value: "0.3", unit: "lac/cumm" }]), ["platelets_very_low:today"]);
eq("platelets '1.5' with no unit → not guessed", alerts([{ code: "platelets", name: "PLT", value: "1.5", unit: null }]), []);
eq("platelets 250 ×10^3 → nothing", alerts([{ code: "platelets", name: "PLT", value: "250", unit: "x10^3/uL" }]), []);
eq("MPV 9 fL never fires", alerts([{ code: testCode("MPV"), name: "MPV", value: "9", unit: "fL" }]), []);
eq("WBC 52 ×10^3 → today", alerts([{ code: "wbc", name: "WBC", value: "52", unit: "x10^3/uL" }]), ["wbc_very_high:today"]);
eq("WBC 0.6 ×10^9/L → today", alerts([{ code: "wbc", name: "WBC", value: "0.6", unit: "x10^9/L" }]), ["wbc_very_low:today"]);
eq("WBC 7.8 → nothing", alerts([{ code: "wbc", name: "WBC", value: "7.8", unit: "x10^3/uL" }]), []);
eq("blasts 12% → today", alerts([{ code: "blasts", name: "Blasts", value: "12 %" }]), ["blasts:today"]);
eq("blasts 0% / Nil / Not seen → nothing", alerts([{ code: "blasts", name: "Blasts", value: "0" }, { code: "blasts", name: "Blasts", value: "Nil" }, { code: "blasts", name: "Blasts", value: "Not seen" }]), []);
eq("a film comment 'blast cells seen' → today", alerts([], "Peripheral film: blast cells seen, please correlate"), ["blasts:today"]);
eq("'No blasts seen' → nothing", alerts([], "Peripheral film: no blasts seen."), []);
eq("TSH 35 → within 1–2 days", alerts([{ code: "tsh", name: "TSH", value: "35", unit: "mIU/L" }]), ["tsh_very_high:soon"]);
eq("TSH 8.2 → nothing urgent (still flagged high)", alerts([{ code: "tsh", name: "TSH", value: "8.2", unit: "mIU/L" }]), []);
eq("bilirubin 18 mg/dL → today", alerts([{ code: "bilirubin", name: "Total bilirubin", value: "18", unit: "mg/dL" }]), ["bilirubin_very_high:today"]);
eq("bilirubin 150 µmol/L (8.8 mg/dL) → nothing", alerts([{ code: "bilirubin", name: "Total bilirubin", value: "150", unit: "µmol/L" }]), []);
eq("'today' alerts come before 'soon'", alerts([{ code: "tsh", name: "TSH", value: "40" }, { code: "hb", name: "Hb", value: "5", unit: "g/dL" }]), ["hb_very_low:today", "tsh_very_high:soon"]);

// --- cleaning what the model returned
const n = normalizeRead({
  is_report: true, report_date: "04-Nov-2026", lab: "City Lab", title: "THYROID FUNCTION TEST\nCOMPLETE BLOOD COUNT",
  results: [
    { name: "Test", value: "Result" },
    { section: "THYROID", name: "TSH", value: 8.2, unit: "mIU/L", range: "0.7 - 6.4", flag: "H" },
    { name: "Free T4", value: "1.1", unit: "ng/dL", range: "0.9 - 1.7", flag: null },
    { name: "", value: "3" },
    { name: "Haemoglobin (Hb)", value: "10.4", unit: "g/dL", range: "11.0 - 14.0", flag: "L" },
  ],
  impression: "Repeat TSH in 4-6 weeks.",
});
eq("header row and empty rows dropped; numbers kept as printed text", n?.report.results.map((r) => `${r.name}=${r.value}`), ["TSH=8.2", "Free T4=1.1", "Haemoglobin (Hb)=10.4"]);
eq("date parsed, title joined, kind guessed", [n?.report.date, n?.report.title, n?.report.kind], ["2026-11-04", "THYROID FUNCTION TEST · COMPLETE BLOOD COUNT", "thyroid"]);
eq("a repeated unit is cleaned (seen with PDF text)", normalizeRead({ results: [{ name: "WBC", value: "7.8", unit: "x10^3/uL x10^3/uL" }] })?.report.results[0].unit, "x10^3/uL");
eq("a unit copied onto the value is removed", normalizeRead({ results: [{ name: "WBC", value: "7.8 x10^3/uL", unit: "x10^3/uL" }] })?.report.results[0].value, "7.8");
eq("not a report", normalizeRead({ is_report: false, results: [] })?.isReport, false);
eq("garbage from the model", normalizeRead("not json"), null);

// --- Sage's summary: values as printed, marked ones first with the lab's range, never "normal"
const mk = (o: Record<string, unknown>) => ({ id: "r", childId: "c", createdById: "u", careTaskId: null, kind: "thyroid", title: null, lab: null, testDate: null, impression: null, status: "saved", readNote: null, readMs: null, mime: null, bytes: null, sizeBytes: 0, createdAt: new Date(), savedAt: new Date(), findings: [], ...o });
const f = (name: string, value: string, unit: string, refRange: string | null, flag: string, position: number) => ({ id: name, reportId: "r", position, section: null, name, code: testCode(name), value, num: parseValue(value)?.num ?? null, unit, refRange, labFlag: null, flag, source: "read" });
const mem = summarizeReports([
  mk({ title: "Thyroid test and blood count", lab: "City Lab", testDate: new Date("2026-11-04T12:00:00+05:00"), impression: "Repeat TSH in 4-6 weeks.", findings: [f("Free T4", "1.1", "ng/dL", "0.9 - 1.7", "none", 1), f("TSH", "8.2", "mIU/L", "0.7 - 6.4", "high", 0)] }),
  mk({ kind: "heart", title: "Heart scan", testDate: new Date("2026-08-12T12:00:00+05:00"), impression: "Small secundum ASD 4 mm", findings: [] }),
] as never);
check("summary line quotes the marked result first, with the lab's range", !!mem && mem.lines[0].includes("TSH 8.2 mIU/L (lab range 0.7 - 6.4) — ABOVE the lab's range; Free T4 1.1 ng/dL"), mem?.lines[0]);
check("summary includes the printed comment and the date", !!mem && mem.lines[0].startsWith("- 4 Nov 2026 · Thyroid test and blood count (City Lab)") && mem.lines[0].includes('"Repeat TSH in 4-6 weeks."'), mem?.lines[0]);
check("an echo with only a conclusion is summarised", !!mem && mem.lines[1].includes('Heart scan: no values typed. Written on the report: "Small secundum ASD 4 mm"'), mem?.lines[1]);
eq("planner hint lists only marked results", mem?.flagged, ["TSH 8.2 mIU/L above the lab's range (4 Nov 2026)"]);
check("summary never says normal / fine", !!mem && !/normal|fine|good/i.test(mem.lines.join(" ")));
eq("no reports → no summary", summarizeReports([]), null);
const urgent = summarizeReports([mk({ title: "Blood count", testDate: new Date("2026-12-01T12:00:00+05:00"), findings: [f("Haemoglobin", "5.9", "g/dL", "11 - 14", "low", 0)] })] as never);
check("an urgent result is passed to Sage with what the parent was told", !!urgent && urgent.alerts[0]?.includes("see a doctor TODAY"), urgent?.alerts[0]);

// --- linking a parent's worry to the saved results that relate to it
const items = [
  { when: "4 Nov 2026", kind: "thyroid", title: "Thyroid test", impression: null, findings: [
    { code: "tsh", name: "TSH", value: "8.2", unit: "mIU/L", refRange: "0.7 - 6.4", flag: "high" },
    { code: "ft4", name: "Free T4", value: "1.1", unit: "ng/dL", refRange: "0.9 - 1.7", flag: "none" },
    { code: "hb", name: "Haemoglobin", value: "10.4", unit: "g/dL", refRange: "11 - 14", flag: "low" },
    { code: "platelets", name: "Platelets", value: "250", unit: "x10^3/uL", refRange: "150 - 450", flag: "none" },
  ] },
  { when: "12 Aug 2026", kind: "heart", title: "Heart scan", impression: "Small secundum ASD 4 mm", findings: [] },
];
const rel = (q: string) => relevantResults(q, items).topics;
eq("'always sleepy' → the high TSH (and the low Hb: tiredness)", rel("Hamza is always sleepy and tired"), ["thyroid", "anaemia"]);
eq("Roman Urdu 'bohat sota rehta hai, qabz' → thyroid", rel("Hamza bohat sota rehta hai aur usay qabz hai"), ["thyroid"]);
eq("Urdu «بہت سوتا ہے» → thyroid", rel("حمزہ بہت سوتا ہے"), ["thyroid"]);
eq("'he looks pale' → the low haemoglobin only", rel("He looks pale"), ["anaemia"]);
eq("'sweats when feeding' → the heart scan's conclusion", rel("He sweats a lot during feeds"), ["heart"]);
eq("bruising: platelets were not marked → nothing to point at", rel("I see bruises on his legs"), []);
eq("an unrelated question links nothing", rel("How do I do tummy time?"), []);
check("the line quotes the value, the lab's range and the date", relevantResults("always sleepy", items).lines[0] === "thyroid: TSH 8.2 mIU/L (lab range 0.7 - 6.4), above the lab's range, on the 4 Nov 2026 report", relevantResults("always sleepy", items).lines[0]);
check("each link adds a knowledge search to explain it", relevantResults("He looks pale", items).searches[0].includes("anaemia"));
check("an unmarked result is never linked (Sage must not call it fine)", !relevantResults("Is his Free T4 ok? He is so sleepy", items).lines.join(" ").includes("Free T4"));

// --- scanned PDFs: the page pictures come out, shrunk for the vision model, as valid PNGs with real print on them
const FIX = path.join(__dirname, "..", "tests", "fixtures");
/** Reads back the PNGs written by encodePng (8-bit grey or RGB, no filter): size and how much of it is ink. */
function pngInfo(dataUrl: string) {
  const b = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ""), "base64");
  const sig = b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), grey = b[25] === 0;
  const idat: Buffer[] = [];
  for (let o = 8; o < b.length;) { const len = b.readUInt32BE(o); const type = b.toString("latin1", o + 4, o + 8); if (type === "IDAT") idat.push(b.subarray(o + 8, o + 8 + len)); o += 12 + len; }
  const raw = inflateSync(Buffer.concat(idat));
  const ch = grey ? 1 : 3;
  let dark = 0, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = raw[y * (w * ch + 1) + 1 + x * ch]; n++; if (v < 128) dark++; }
  return { sig, w, h, grey, ink: dark / n };
}
async function scanChecks() {
  const scan = await scanPageImages(new Uint8Array(fs.readFileSync(path.join(FIX, "lab-report-scan.pdf"))));
  const p = scan.images[0] && pngInfo(scan.images[0].dataUrl);
  check("a colour scan (JPEG inside) gives one page picture, a valid PNG, 1600 px at most", scan.pages === 1 && scan.images.length === 1 && !!p?.sig && Math.max(p.w, p.h) === 1600, JSON.stringify(p));
  check("…with real print on it (some ink, mostly paper)", !!p && p.ink > 0.01 && p.ink < 0.4, `ink ${p?.ink.toFixed(3)}`);
  const bw = await scanPageImages(new Uint8Array(fs.readFileSync(path.join(FIX, "lab-report-scan-bw.pdf"))));
  const q = bw.images[0] && pngInfo(bw.images[0].dataUrl);
  check("a black-and-white fax-style scan (CCITT) is decoded too, as a smaller grey PNG", bw.images.length === 1 && !!q?.grey && q.ink > 0.01 && q.ink < 0.4, JSON.stringify(q));
  const two = await scanPageImages(new Uint8Array(fs.readFileSync(path.join(FIX, "lab-report-scan-2p.pdf"))));
  eq("a 2-page scan gives both pages, in order", two.images.map((i) => i.page), [1, 2]);
  const blank = await scanPageImages(new Uint8Array(fs.readFileSync(path.join(FIX, "blank.pdf"))));
  eq("an empty page gives no picture (Sage then asks for a photo)", blank.images.length, 0);
  check("the lab's digital PDF still has text, so it is read from its text", (await pdfText(new Uint8Array(fs.readFileSync(path.join(FIX, "lab-report.pdf"))))).includes("TSH"));
}
eq("a 300 dpi A4 scan shrinks to 1131×1600", (() => { const s = shrinkRgb(new Uint8Array(2480 * 3508 * 3).fill(255), 2480, 3508); return [s.w, s.h]; })(), [1131, 1600]);
eq("a small picture is never enlarged", (() => { const s = shrinkRgb(new Uint8Array(800 * 600 * 3), 800, 600); return [s.w, s.h]; })(), [800, 600]);
check("an all-grey image is written as a grey PNG (smaller)", encodePng(new Uint8Array(30 * 3).fill(200), 10, 3)[25] === 0);
const merged = mergeReads([
  { date: "2026-11-04", lab: "City Lab", title: "Thyroid test", impression: "Repeat TSH in 4-6 weeks.", kind: "thyroid", results: [{ section: null, name: "TSH", value: "8.2", unit: "mIU/L", range: "0.7 - 6.4", labFlag: "H" }] },
  { date: null, lab: null, title: "Iron studies", impression: "Low iron stores.", kind: "blood", results: [{ section: null, name: "Serum ferritin", value: "8", unit: "ng/mL", range: "12 - 150", labFlag: "L" }, { section: null, name: "TSH", value: "8.2", unit: "mIU/L", range: "0.7 - 6.4", labFlag: "H" }] },
]);
eq("pages merge in order; a row repeated on two pages is kept once", merged.results.map((r) => r.name), ["TSH", "Serum ferritin"]);
eq("…the date and lab come from the page that has them; titles and comments are joined", [merged.date, merged.lab, merged.title, merged.impression], ["2026-11-04", "City Lab", "Thyroid test · Iron studies", "Repeat TSH in 4-6 weeks. / Low iron stores."]);

scanChecks()
  .catch((e) => { fail++; console.log("  ✗ scanned-PDF checks crashed:", (e as Error).message); })
  .finally(() => {
    console.log(`\nReport rules: ${pass}/${pass + fail} checks passed`);
    if (fail) process.exitCode = 1;
  });
