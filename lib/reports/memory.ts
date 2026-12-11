/**
 * Sage's "memory" of a child's reports. A language model does not remember anything between conversations, so
 * nothing is trained into it: each time a parent asks about their child, the reports they saved are turned into
 * a short text and given to Sage together with the knowledge-base passages. The parent can see, correct and
 * delete every report this text comes from (Reports tab on the child's profile).
 * Only reports the parent saved (checked against the paper) are used. Values are quoted exactly as printed,
 * with the lab's own range: the summary never says whether a result is good or bad.
 * No sign-in code here, so the evaluation scripts can use it too.
 */
import type { Report, Finding } from "@prisma/client";
import { prisma } from "@/lib/db";
import { alertsOf } from "./critical";
import type { MemoryItem } from "./relevance";

type ReportWithFindings = Report & { findings: Finding[] };

export interface ReportMemory {
  /** One line per report, newest first, for the answer prompt. */
  lines: string[];
  /** Results outside the lab's range, for the planner ("TSH 8.2 mIU/L above the lab's range (4 Nov 2026)"). */
  flagged: string[];
  /** Urgent results found by the fixed rules. */
  alerts: string[];
  /** The same, structured: Sage puts the fixed "see a doctor" text before its answer while one is recent (7 days). */
  urgent: { text: string; when: "today" | "soon"; recent: boolean }[];
  /** How many saved reports the child has. */
  count: number;
  /** The saved reports in a compact form, for linking them to the parent's question (lib/reports/relevance.ts). */
  items: MemoryItem[];
}

const sageDate = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", year: "numeric" }).format(d);
const FLAG_TEXT: Record<string, string> = { high: "ABOVE the lab's range", low: "BELOW the lab's range", abnormal: "MARKED by the lab" };

/** Turns saved reports (newest first) into Sage's summary: the newest 6, plus older ones with marked results (8 at most). */
export function summarizeReports(saved: ReportWithFindings[]): ReportMemory | null {
  if (!saved.length) return null;
  const marked = (r: ReportWithFindings) => r.findings.some((f) => f.flag !== "none") || alertsOf(r).length > 0;
  const chosen = [...saved.slice(0, 6), ...saved.slice(6).filter(marked)].slice(0, 8);
  const lines: string[] = [], flagged: string[] = [], alerts: string[] = [];
  const urgent: ReportMemory["urgent"] = [];
  const weekAgo = Date.now() - 7 * 86400000;
  for (const r of chosen) {
    const when = r.testDate ? sageDate(r.testDate) : "date not given";
    const results = [...r.findings]
      .sort((a, b) => Number(b.flag !== "none") - Number(a.flag !== "none") || a.position - b.position)
      .map((f) => {
        const v = `${f.name} ${f.value}${f.unit ? " " + f.unit : ""}`;
        if (f.flag === "none" || !FLAG_TEXT[f.flag]) return v;
        flagged.push(`${v} ${FLAG_TEXT[f.flag].toLowerCase()} (${when})`);
        return `${v}${f.refRange ? ` (lab range ${f.refRange})` : ""} — ${FLAG_TEXT[f.flag]}`;
      });
    let line = `- ${when} · ${r.title || r.kind}${r.lab ? ` (${r.lab})` : ""}: ${results.join("; ") || "no values typed"}`;
    if (r.impression) line += `. Written on the report: "${r.impression.slice(0, 220)}"`;
    lines.push(line.slice(0, 520));
    for (const a of alertsOf(r)) {
      alerts.push(`${a.name} ${a.value} (${when}) is far outside the usual range (a Bloom 21 safety rule, not the lab): the parent was told to ${a.when === "today" ? "see a doctor TODAY" : "show a doctor within 1-2 days"}.`);
      urgent.push({ text: `${a.name} ${a.value}`, when: a.when, recent: (r.testDate ?? r.savedAt ?? r.createdAt).getTime() >= weekAgo });
    }
  }
  const items: MemoryItem[] = saved.map((r) => ({
    when: r.testDate ? sageDate(r.testDate) : "undated",
    kind: r.kind, title: r.title, impression: r.impression,
    findings: r.findings.map((f) => ({ code: f.code, name: f.name, value: f.value, unit: f.unit, refRange: f.refRange, flag: f.flag })),
  }));
  return { lines, flagged: flagged.slice(0, 6), alerts, urgent, count: saved.length, items };
}

export async function reportMemory(childId: string): Promise<ReportMemory | null> {
  const saved = await prisma.report.findMany({
    where: { childId, status: "saved" },
    include: { findings: { orderBy: { position: "asc" } } },
    orderBy: [{ testDate: "desc" }, { createdAt: "desc" }],
    take: 30,
  });
  return summarizeReports(saved);
}
