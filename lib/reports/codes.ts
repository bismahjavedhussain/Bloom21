/**
 * Recognising tests by name. Labs print the same test many ways ("Hb", "Haemoglobin", "HGB"), so each result gets
 * a short code used for the urgent-value rules, for Sage's summary and for linking a report to its checkup.
 * Pure module. An unknown test simply has no code: it is still saved and shown exactly as printed.
 */
export type ReportKind = "thyroid" | "blood" | "heart" | "hearing" | "eyes" | "genetics" | "sleep" | "other";
export const REPORT_KINDS: ReportKind[] = ["thyroid", "blood", "heart", "hearing", "eyes", "genetics", "sleep", "other"];
export const isReportKind = (x: unknown): x is ReportKind => typeof x === "string" && (REPORT_KINDS as string[]).includes(x);

// Look-alikes come first: "MCH" and "MCHC" contain "haemoglobin", "Mean platelet volume" contains "platelet",
// "TIBC" contains "iron". Reading those as Hb, platelets or iron would trigger false urgent alerts.
const TESTS: [code: string, re: RegExp][] = [
  ["hba1c", /hb\s*a1c|\bA1c\b|glyc(at|osyl)ated/i],
  ["mch", /\bMCHC?\b|mean\s*(cell|corpuscular)\s*h(a)?emoglobin/i],
  ["mcv", /\bMCV\b|mean\s*(cell|corpuscular)\s*volume/i],
  ["mpv", /\bMPV\b|mean\s*platelet\s*volume/i],
  ["pdw", /\bPDW\b|platelet\s*distribution/i],
  ["pct", /plateletcrit|\bPCT\b|procalcitonin/i],
  ["tibc", /\bTIBC\b|iron[\s-]*binding/i],
  ["bilirubin_direct", /(direct|conjugated)\s*bilirubin|bilirubin[\s,(]*(direct|conjugated)/i],
  ["tsh", /\bTSH\b|thyroid[\s-]*stimulating/i],
  ["ft4", /\bF\.?\s?T4\b|free\s*T4|free\s*thyroxine/i],
  ["t4", /\b(total\s*)?T4\b|\bthyroxine\b/i],
  ["ft3", /\bF\.?\s?T3\b|free\s*T3/i],
  ["t3", /\bT3\b|tri-?iodothyronine/i],
  ["hb", /h(a)?emoglobin|\bHb\b|\bHGB\b/i],
  ["wbc", /\bWBCs?\b|\bTLC\b|white\s*(blood\s*)?cells?|leu[ck]ocytes?/i],
  ["platelets", /platelets?|\bPLT\b/i],
  ["rbc", /\bRBCs?\b|red\s*(blood\s*)?cells?\s*count/i],
  ["hct", /h(a)?ematocrit|\bHCT\b|\bPCV\b/i],
  ["blasts", /\b(myelo|lympho)?blasts?\b|blast\s*cells?/i],
  ["neutrophils", /neutrophils?|\bANC\b/i],
  ["lymphocytes", /lymphocytes?/i],
  ["bilirubin", /total\s*bilirubin|\bbilirubin\b|\bTSB\b/i],
  ["ferritin", /ferritin/i],
  ["iron", /serum\s*iron|\biron\b/i],
  ["vitd", /vitamin\s*d|25[\s-]*\(?oh\)?|calcidiol/i],
  ["glucose", /glucose|blood\s*sugar|\bRBS\b|\bFBS\b/i],
  ["calcium", /calcium/i],
  ["crp", /\bCRP\b|c[\s-]*reactive/i],
];

/** A short code for a printed test name, or null. Order matters: "Free T4" must not be read as "T4". */
export function testCode(name: string | null | undefined): string | null {
  if (!name) return null;
  for (const [code, re] of TESTS) if (re.test(name)) return code;
  return null;
}

const KIND_OF_CODE: Record<string, ReportKind> = {
  tsh: "thyroid", ft4: "thyroid", t4: "thyroid", ft3: "thyroid", t3: "thyroid",
  hb: "blood", wbc: "blood", platelets: "blood", rbc: "blood", hct: "blood", mcv: "blood", mch: "blood", mpv: "blood",
  pdw: "blood", blasts: "blood", neutrophils: "blood", lymphocytes: "blood", ferritin: "blood", iron: "blood", tibc: "blood",
};

/** The most likely kind of report, from its test codes, then from words in its title or conclusion. */
export function guessKind(codes: (string | null)[], text = ""): ReportKind {
  const kinds = codes.map((c) => (c ? KIND_OF_CODE[c] : undefined)).filter(Boolean) as ReportKind[];
  if (kinds.includes("thyroid")) return "thyroid";
  if (kinds.includes("blood")) return "blood";
  const t = text.toLowerCase();
  if (/echo|cardi|heart|ventric|atri|septal|\b(asd|vsd|avsd|pda)\b/.test(t)) return "heart";
  if (/hearing|audio|\boae\b|\babr\b|\bbera\b|tympan|ear/.test(t)) return "hearing";
  if (/\beye|vision|ophthal|fundus|retin|refraction|squint|cataract|red reflex/.test(t)) return "eyes";
  if (/karyotype|chromosom|trisomy|genetic/.test(t)) return "genetics";
  if (/sleep|polysomno|apn(o)?ea/.test(t)) return "sleep";
  return "other";
}

/** Which care-plan checkups a kind of report belongs to (care codes start with these). */
export const KIND_TASK_PREFIX: Record<ReportKind, string[]> = {
  thyroid: ["tsh_"], blood: ["cbc_", "hb_"], heart: ["echo_"], hearing: ["hearing_"],
  eyes: ["eye_", "red_reflex"], genetics: ["karyotype"], sleep: ["sleep_study"], other: [],
};

/** The checkup a new report most likely belongs to: the earliest pending task of that kind, else the latest done one. */
export function suggestTask<T extends { id: string; code: string; status: string; dueDate: Date | string }>(kind: ReportKind, tasks: T[]): T | null {
  const prefixes = KIND_TASK_PREFIX[kind];
  if (!prefixes.length) return null;
  const match = tasks.filter((t) => prefixes.some((p) => t.code.startsWith(p)));
  const due = (t: T) => new Date(t.dueDate).getTime();
  const pending = match.filter((t) => t.status === "pending").sort((a, b) => due(a) - due(b));
  if (pending.length) return pending[0];
  return match.filter((t) => t.status === "done").sort((a, b) => due(b) - due(a))[0] ?? null;
}
