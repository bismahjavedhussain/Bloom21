/**
 * Reading a report. A photo goes to the vision model; a digital PDF's text goes to the chat model; a scanned PDF's
 * page pictures go to the vision model, page by page (lib/reports/scan.ts). All return the same shape, and the
 * parent then checks every value before anything is saved (lib/reports/index.ts).
 * Nothing here decides whether a result is good or bad: flags come from lib/reports/flags.ts.
 *
 * Measured on the test report (tests/fixtures/lab-report.png) with qwen3-vl:4b-instruct on a 6 GB GPU:
 * all 5 results, units, ranges and lab flags read correctly in 34–46 s at 1600 px with an 8K context.
 */
import { extractText, getDocumentProxy } from "unpdf";
import { chatJSON, visionJSON } from "@/lib/llm/provider";
import { parseReportDate } from "./flags";
import { guessKind, testCode, type ReportKind } from "./codes";
import { SCAN_MAX_PAGES, scanPageImages, type PageImage } from "./scan";

export interface ReadResult { section: string | null; name: string; value: string; unit: string | null; range: string | null; labFlag: string | null }
export interface ReadReport { date: string | null; lab: string | null; title: string | null; results: ReadResult[]; impression: string | null; kind: ReportKind }
/** read_ok_first3: a scan longer than SCAN_MAX_PAGES (only those were read); scanned_pdf: no text and no usable page picture. */
export type ReadNote = "read_ok" | "read_ok_first3" | "not_report" | "scanned_pdf" | "read_failed";
export interface ReadOutcome { note: ReadNote; report: ReadReport | null; ms: number }

const SHAPE = `Return ONLY this JSON:
{"is_report": true or false,
 "report_date": "YYYY-MM-DD" or null,
 "lab": "laboratory or hospital name" or null,
 "title": "short name of the whole report, e.g. Thyroid test and blood count" or null,
 "results": [{"section": "section heading as printed" or null, "name": "test name as printed", "value": "result as printed", "unit": "unit as printed" or null, "range": "reference range as printed" or null, "flag": "H" or "L" or "abnormal" or null}],
 "impression": "any printed conclusion, impression or comment, word for word" or null}
Rules:
- Copy numbers exactly as printed, digit by digit, with the decimal point. If something is unclear, use null. Never guess.
- "flag": only when the report itself marks that result (H, L, *, High, Low, Abnormal, Positive, Reactive, Refer, Fail). Otherwise null.
- "report_date": the sample or report date printed on the report.
- Not a medical test report (a photo of a person, only a prescription, a blank page): "is_report": false and an empty results list.`;

export const IMAGE_PROMPT = `You are reading a photo or scan of a child's medical test report from Pakistan. Copy what is printed; do not interpret it.
A report can have SEVERAL sections or tables (for example a thyroid test AND a blood count on one page). Include EVERY test row from EVERY section, in the order printed.
${SHAPE}`;

const TEXT_PROMPT = `You are given the TEXT of a child's medical test report from Pakistan, copied from a PDF (columns may be run together on one line). Copy what is printed; do not interpret it.
A report can have SEVERAL sections or tables. Include EVERY test row from EVERY section, in the order printed.
${SHAPE}`;

const str = (v: unknown, max: number): string | null => {
  if (v == null) return null;
  const s = String(v).replace(/\s+/g, " ").trim();
  return s && s.toLowerCase() !== "null" && s !== "-" ? s.slice(0, max) : null;
};

/** Cleans what the model returned: trims, caps lengths and counts, drops header rows, guesses the kind. */
export function normalizeRead(raw: unknown): { isReport: boolean; report: ReadReport } | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const rows = Array.isArray(o.results) ? o.results : [];
  const results: ReadResult[] = [];
  for (const r of rows.slice(0, 80)) {
    if (!r || typeof r !== "object") continue;
    const x = r as Record<string, unknown>;
    const name = str(x.name, 80);
    let value = str(x.value, 40), unit = str(x.unit, 30);
    if (!name || !value) continue;
    if (/^(test|investigation|parameter)s?$/i.test(name) && /^(result|value)s?$/i.test(value)) continue; // a header row
    // Text from PDFs runs columns together: the model sometimes repeats the unit or copies it onto the value.
    if (unit) {
      const twice = unit.match(/^(.+?)\s+\1$/);
      if (twice) unit = twice[1];
      if (value.length > unit.length && value.endsWith(` ${unit}`)) value = value.slice(0, -unit.length).trim();
    }
    results.push({ section: str(x.section, 80), name, value, unit, range: str(x.range, 60), labFlag: str(x.flag, 12) });
    if (results.length >= 60) break;
  }
  // Two section headings often come back as one title on two lines: join them with " · " before tidying spaces.
  const title = str(typeof o.title === "string" ? o.title.trim().replace(/\s*\n\s*/g, " · ") : o.title, 120);
  const impression = str(o.impression, 1000);
  const sections = results.map((r) => r.section || "").join(" ");
  const report: ReadReport = {
    date: parseReportDate(str(o.report_date, 40)),
    lab: str(o.lab, 120),
    title,
    results,
    impression,
    kind: guessKind(results.map((r) => testCode(r.name)), `${title || ""} ${sections} ${impression || ""}`),
  };
  const isReport = o.is_report !== false || results.length > 0;
  return { isReport, report };
}

export async function readReportImage(dataUrl: string): Promise<ReadOutcome> {
  const t0 = Date.now();
  const raw = await visionJSON<unknown>(IMAGE_PROMPT, dataUrl, { maxTokens: 1500, numCtx: 8192, timeoutMs: 180000 });
  const n = normalizeRead(raw);
  const ms = Date.now() - t0;
  if (!n) return { note: "read_failed", report: null, ms };
  if (!n.isReport) return { note: "not_report", report: n.report, ms };
  return { note: "read_ok", report: n.report, ms };
}

/** Text from a PDF, or "" when it has none (a scan saved as PDF). Only the first 3 pages. */
export async function pdfText(bytes: Uint8Array): Promise<string> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { text } = await extractText(pdf, { mergePages: false });
    return (Array.isArray(text) ? text.slice(0, 3).join("\n") : String(text)).replace(/[ \t]+/g, " ").trim();
  } catch {
    return "";
  }
}

/** One report from several pages: results in page order (a row repeated on two pages is kept once). */
export function mergeReads(reads: ReadReport[]): ReadReport {
  const seen = new Set<string>();
  const results: ReadResult[] = [];
  for (const r of reads) for (const x of r.results) {
    const key = `${x.name.toLowerCase()}|${x.value}`;
    if (seen.has(key) || results.length >= 60) continue;
    seen.add(key);
    results.push(x);
  }
  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))];
  const title = uniq(reads.map((r) => r.title)).join(" · ").slice(0, 120) || null;
  const impression = uniq(reads.map((r) => r.impression)).join(" / ").slice(0, 1000) || null;
  return {
    date: reads.find((r) => r.date)?.date ?? null,
    lab: reads.find((r) => r.lab)?.lab ?? null,
    title, impression, results,
    kind: guessKind(results.map((x) => testCode(x.name)), `${title || ""} ${results.map((x) => x.section || "").join(" ")} ${impression || ""}`),
  };
}

/**
 * A PDF: a lab's digital PDF is read from its text (fast, exact). A scan has no text, so the picture of each page
 * (first 3) is read like a photo and the pages are merged. onPage reports progress ("page 2 of 3").
 */
export async function readReportPdf(bytes: Uint8Array, onPage?: (page: number, pages: number) => unknown): Promise<ReadOutcome> {
  const t0 = Date.now();
  const text = await pdfText(bytes);
  if (text.replace(/\s/g, "").length < 30) {
    const scan = await scanPageImages(bytes).catch(() => ({ pages: 0, images: [] as PageImage[] }));
    if (!scan.images.length) return { note: "scanned_pdf", report: null, ms: Date.now() - t0 };
    const reads: ReadReport[] = [];
    let anyReport = false;
    for (const [i, img] of scan.images.entries()) {
      await onPage?.(i + 1, scan.images.length);
      const n = normalizeRead(await visionJSON<unknown>(IMAGE_PROMPT, img.dataUrl, { maxTokens: 1500, numCtx: 8192, timeoutMs: 180000 }));
      if (!n) continue;
      reads.push(n.report);
      if (n.isReport) anyReport = true;
    }
    const ms = Date.now() - t0;
    if (!reads.length) return { note: "read_failed", report: null, ms };
    const report = mergeReads(reads);
    if (!anyReport) return { note: "not_report", report, ms };
    return { note: scan.pages > SCAN_MAX_PAGES ? "read_ok_first3" : "read_ok", report, ms };
  }
  const raw = await chatJSON<unknown>([
    { role: "system", content: TEXT_PROMPT },
    { role: "user", content: `REPORT TEXT:\n${text.slice(0, 6000)}` },
  ], { maxTokens: 1500 });
  const n = normalizeRead(raw);
  const ms = Date.now() - t0;
  if (!n) return { note: "read_failed", report: null, ms };
  if (!n.isReport) return { note: "not_report", report: n.report, ms };
  return { note: "read_ok", report: n.report, ms };
}
