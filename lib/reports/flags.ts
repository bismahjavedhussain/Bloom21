/**
 * Report values: reading numbers and lab ranges, and deciding whether a result is marked high or low.
 * Pure (no database, no model), shared by the server, the review screen and the tests.
 *
 * Bloom 21 never judges a result by itself. A result is marked only when
 *  - the lab marked it (H, L, *, High, Low, Abnormal…), or
 *  - its number is outside the reference range printed next to it, or
 *  - the printed result is a screening "Refer" / "Fail".
 * Everything else is "none" — which does NOT mean "normal" (the app never says that).
 */
export type Flag = "high" | "low" | "abnormal" | "none";

const DASHES = /[‐-―−]/g;

/** The leading number of a printed result: "8.2" → 8.2, "1,50,000" → 150000, "<0.01" → 0.01 with cmp "<". */
export function parseValue(raw: string | null | undefined): { num: number; cmp: "<" | ">" | null } | null {
  if (raw == null) return null;
  const s = String(raw).trim().replace(DASHES, "-");
  const m = s.match(/^([<>≤≥]=?|less than|more than|upto|up to)?\s*(-?\d[\d,]*(?:\.\d+)?)/i);
  if (!m) return null;
  const num = Number(m[2].replace(/,/g, ""));
  if (!Number.isFinite(num)) return null;
  const c = (m[1] || "").toLowerCase();
  const cmp = c.startsWith("<") || c.startsWith("≤") || c.startsWith("less") || c.startsWith("up") ? "<" : c.startsWith(">") || c.startsWith("≥") || c.startsWith("more") ? ">" : null;
  return { num, cmp };
}

/**
 * A printed reference range: "0.7 - 6.4", "0.7 to 6.4", "< 5.0", "up to 5", "> 40", "150 - 450".
 * Returns null when there is no range, or more than one (age-banded ranges are ambiguous, so they are not used).
 */
export function parseRange(raw: string | null | undefined): { lo: number | null; hi: number | null } | null {
  if (!raw) return null;
  const s = String(raw).replace(DASHES, "-").replace(/(\d),(\d)/g, "$1$2").toLowerCase();
  const n = "(-?\\d+(?:\\.\\d+)?)";
  const pairs = [...s.matchAll(new RegExp(`${n}\\s*(?:-|to)\\s*${n}`, "g"))];
  if (pairs.length > 1) return null;
  if (pairs.length === 1) {
    const lo = Number(pairs[0][1]), hi = Number(pairs[0][2]);
    return lo <= hi ? { lo, hi } : null;
  }
  const upper = s.match(new RegExp(`^\\s*(?:<=?|≤|up\\s*to|less than|below)\\s*${n}`));
  if (upper) return { lo: null, hi: Number(upper[1]) };
  const lower = s.match(new RegExp(`^\\s*(?:>=?|≥|more than|above|over)\\s*${n}`));
  if (lower) return { lo: Number(lower[1]), hi: null };
  return null;
}

/** The lab's own mark next to a result, if any: "H", "High", "↑" → high; "L" → low; "*", "Abnormal", "Positive"… → abnormal. */
export function labFlag(raw: string | null | undefined): Flag | null {
  if (!raw) return null;
  const s = String(raw).trim().toLowerCase();
  if (!s || s === "null" || s === "-" || s === "n" || s === "normal") return null;
  if (/^(h|hh|high|↑|\+)$/.test(s) || /^high\b/.test(s)) return "high";
  if (/^(l|ll|low|↓)$/.test(s) || /^low\b/.test(s)) return "low";
  if (/^(\*+|a|abn|abnormal|positive|pos|reactive|detected|refer|referred|fail|failed|critical)$/.test(s)) return "abnormal";
  return null;
}

/** Screening results that mean "did not pass", even when the lab did not add a separate mark. */
const NOT_PASSED = /^(refer|referred|fail|failed)\b/i;

export function computeFlag(value: string | null | undefined, range: string | null | undefined, rawFlag?: string | null): Flag {
  const lab = labFlag(rawFlag);
  if (lab) return lab;
  if (value && NOT_PASSED.test(String(value).trim())) return "abnormal";
  const v = parseValue(value);
  const r = parseRange(range);
  if (!v || !r) return "none";
  if (v.cmp === "<") return r.lo != null && v.num <= r.lo ? "low" : "none";
  if (v.cmp === ">") return r.hi != null && v.num >= r.hi ? "high" : "none";
  if (r.hi != null && v.num > r.hi) return "high";
  if (r.lo != null && v.num < r.lo) return "low";
  return "none";
}

/**
 * A date as printed on a report: "2026-11-04", "04-Nov-2026", "4 November 2026", "04/11/2026" (day first, as in
 * Pakistan). Returns "YYYY-MM-DD" or null. Never a date in the future or before 2000.
 */
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export function parseReportDate(raw: string | null | undefined, today = new Date()): string | null {
  if (!raw) return null;
  const s = String(raw).trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1");
  let y: number, m: number, d: number;
  let mm: RegExpMatchArray | null;
  if ((mm = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) { y = +mm[1]; m = +mm[2]; d = +mm[3]; }
  else if ((mm = s.match(/^(\d{1,2})[-/. ]([a-z]{3,9})[-/., ]+(\d{4})/))) { d = +mm[1]; m = MONTHS.indexOf(mm[2].slice(0, 3)) + 1; y = +mm[3]; }
  else if ((mm = s.match(/^([a-z]{3,9})[ -](\d{1,2}),?[ -](\d{4})/))) { m = MONTHS.indexOf(mm[1].slice(0, 3)) + 1; d = +mm[2]; y = +mm[3]; }
  else if ((mm = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) { d = +mm[1]; m = +mm[2]; y = +mm[3] < 100 ? 2000 + +mm[3] : +mm[3]; }
  else return null;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000)) return null;
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const t = new Date(`${iso}T12:00:00+05:00`);
  if (Number.isNaN(t.getTime()) || t.getUTCDate() !== d || t.getTime() > today.getTime() + 86400000) return null;
  return iso;
}
