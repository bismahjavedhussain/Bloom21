/**
 * Results that need a doctor soon, decided by fixed rules (never by the AI), like the emergency triage.
 * The thresholds are deliberately extreme, so they almost never fire on an ordinary result, and they are
 * unit-aware: when the unit is missing or ambiguous a rule does not fire rather than guess.
 * THESE THRESHOLDS MUST BE REVIEWED BY A PEDIATRICIAN before real use (see docs/TESTING.md).
 *
 *   "today": see a doctor today (and the emergency if the child seems unwell)
 *   "soon":  show the report to the doctor within 1–2 days
 */
import { parseValue } from "./flags";

export type AlertCode = "hb_very_low" | "platelets_very_low" | "wbc_very_high" | "wbc_very_low" | "blasts" | "tsh_very_high" | "bilirubin_very_high";
export interface Alert { code: AlertCode; when: "today" | "soon"; name: string; value: string }
export interface CheckedResult { code: string | null; name: string; value: string; unit?: string | null }

const u = (s: string | null | undefined) => String(s || "").toLowerCase().replace(/\s+/g, "").replace(/µ|μ/g, "u");
/** ×10^3/µL, 10^9/L, K/uL, 10*3/ul … (thousands per microlitre). */
const THOUSANDS = (unit: string) => /10\^?\*?(3|9)|10e(3|9)|x10|k\/u?l|thou/.test(unit);
/** per microlitre / cubic mm / cumm (plain counts). */
const PER_UL = (unit: string) => /\/(u?l|cumm|mm3|cmm|ul)$|cells\/|\/cu\.?mm/.test(unit) && !THOUSANDS(unit);
const LAKH = (unit: string) => /lac|lakh/.test(unit);

/** A count (platelets, white cells) in thousands per µL, or null when the unit cannot be told. */
function countInThousands(value: number, unit: string): number | null {
  if (LAKH(unit)) return value * 100;
  if (THOUSANDS(unit)) return value;
  if (PER_UL(unit)) return value / 1000;
  if (!unit) {
    if (value >= 1000) return value / 1000; // "250000" can only be per µL
    if (value >= 10) return value; // "250" is almost always ×10^3
    return null; // "1.5" could be lakh or ×10^3: don't guess
  }
  return null;
}

const NOT_SEEN = /\b(nil|none|absent|not\s*seen|no\s*blasts?|negative|not\s*detected)\b|^0(\.0+)?\s*%?$/i;

export function criticalAlerts(results: CheckedResult[], impression?: string | null): Alert[] {
  const out: Alert[] = [];
  const add = (a: Alert) => { if (!out.some((x) => x.code === a.code)) out.push(a); };
  for (const r of results) {
    const v = parseValue(r.value);
    const unit = u(r.unit);
    switch (r.code) {
      case "hb": {
        if (!v || v.cmp === ">") break;
        const gdl = /g\/l$/.test(unit) && !/dl/.test(unit) ? v.num / 10 : v.num; // g/L → g/dL
        if (gdl < 7 && gdl > 0) add({ code: "hb_very_low", when: "today", name: r.name, value: r.value });
        break;
      }
      case "platelets": {
        if (!v || v.cmp === ">") break;
        const k = countInThousands(v.num, unit);
        if (k != null && k < 50) add({ code: "platelets_very_low", when: "today", name: r.name, value: r.value });
        break;
      }
      case "wbc": {
        if (!v) break;
        const k = countInThousands(v.num, unit);
        if (k == null) break;
        if (k >= 40 && v.cmp !== "<") add({ code: "wbc_very_high", when: "today", name: r.name, value: r.value });
        else if (k < 1 && k >= 0 && v.cmp !== ">") add({ code: "wbc_very_low", when: "today", name: r.name, value: r.value });
        break;
      }
      case "blasts": {
        const raw = String(r.value || "").trim();
        if (!raw || NOT_SEEN.test(raw)) break;
        if (v && v.num === 0) break;
        add({ code: "blasts", when: "today", name: r.name, value: r.value });
        break;
      }
      case "tsh": {
        if (!v || v.cmp === "<") break;
        if (v.num >= 20) add({ code: "tsh_very_high", when: "soon", name: r.name, value: r.value });
        break;
      }
      case "bilirubin": {
        if (!v || v.cmp === "<") break;
        const mgdl = /umol|mmol/.test(unit) ? v.num / 17.1 : v.num;
        if (mgdl >= 15) add({ code: "bilirubin_very_high", when: "today", name: r.name, value: r.value });
        break;
      }
    }
  }
  // A blood film comment such as "blast cells seen" (but not "no blasts seen").
  const imp = String(impression || "");
  if (/\bblasts?\b|blast\s*cells?/i.test(imp) && !/\bno\s+(blast|abnormal)|blasts?\s*(are\s*)?(not\s*seen|absent|nil)/i.test(imp)) {
    add({ code: "blasts", when: "today", name: "Blood film", value: imp.slice(0, 80) });
  }
  return out.sort((a, b) => (a.when === b.when ? 0 : a.when === "today" ? -1 : 1));
}

/** The alerts for a stored report (its results plus its printed comment). */
export function alertsOf(r: { findings: { code: string | null; name: string; value: string; unit: string | null }[]; impression: string | null }): Alert[] {
  return criticalAlerts(r.findings.map((f) => ({ code: f.code, name: f.name, value: f.value, unit: f.unit })), r.impression);
}
