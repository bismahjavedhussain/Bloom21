/**
 * The report archive (server side): who may see a child's reports, checking uploads, saving what the parent
 * confirmed, and the summary Sage receives.
 *
 * Privacy (decided with the user, 2026-12-10): reports are the most private data in Bloom 21. Only the child's
 * parents (accounts linked to the child as guardians) can see, add or delete them. Health workers, registry staff
 * and the community cannot. Files are never cached by the service worker (all /api/* and /child/* are excluded).
 */
import { z } from "zod";
import type { Report, Finding, User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { childrenForUser } from "@/lib/auth";
import { computeFlag, parseValue } from "./flags";
import { REPORT_KINDS, testCode } from "./codes";
import { alertsOf } from "./critical";

export { reportMemory, summarizeReports, type ReportMemory } from "./memory";

export const REPORT_LIMITS = { maxBytes: 10 * 1024 * 1024, perHour: 20, maxResults: 60 };
export const REPORT_MIMES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;

/** The children whose reports this user may open: a parent's own children only. Staff get none. */
export async function reportChildIds(user: Pick<User, "id" | "role" | "phone">): Promise<Set<string>> {
  if (user.role !== "parent") return new Set();
  return new Set((await childrenForUser(user)).map((c) => c.id));
}

export type ReportWithFindings = Report & { findings: Finding[] };

/** One report, if this user may see it (otherwise null, so routes answer 404 and never confirm it exists). */
export async function findReport(user: Pick<User, "id" | "role" | "phone">, id: string): Promise<ReportWithFindings | null> {
  const r = await prisma.report.findUnique({ where: { id }, include: { findings: { orderBy: { position: "asc" } } } });
  if (!r) return null;
  return (await reportChildIds(user)).has(r.childId) ? r : null;
}

/** What a file really is, from its first bytes (never trust the name or the browser's type). */
export function sniffReport(b: Uint8Array): (typeof REPORT_MIMES)[number] | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  if (String.fromCharCode(...b.slice(0, 5)) === "%PDF-") return "application/pdf";
  return null;
}

// Uploads per user per hour (in memory: enough for one server; a shared store is needed with several).
const uploads = new Map<string, number[]>();
export function uploadAllowed(userId: string, now = Date.now()) {
  const recent = (uploads.get(userId) || []).filter((t) => now - t < 3600_000);
  if (recent.length >= REPORT_LIMITS.perHour) { uploads.set(userId, recent); return false; }
  recent.push(now);
  uploads.set(userId, recent);
  return true;
}

const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
export const FindingIn = z.object({
  section: opt(80),
  name: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(40),
  unit: opt(30),
  refRange: opt(60),
  labFlag: opt(12),
  source: z.enum(["read", "typed"]).optional().default("typed"),
});
export const ReportSave = z.object({
  title: opt(120),
  lab: opt(120),
  kind: z.enum(REPORT_KINDS).default("other"),
  testDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  careTaskId: opt(40),
  impression: opt(1000),
  findings: z.array(FindingIn).max(REPORT_LIMITS.maxResults),
});
export type ReportSaveInput = z.infer<typeof ReportSave>;

/** A test date typed in Pakistan time; null when invalid or in the future. */
export function testDateOf(iso: string): Date | null {
  const d = new Date(`${iso}T12:00:00+05:00`);
  if (Number.isNaN(d.getTime()) || d.getTime() > Date.now() + 86400000 || d.getUTCFullYear() < 2000) return null;
  return d;
}

/** The rows to store for the confirmed results: code, parsed number and flag are always computed here. */
export function findingRows(list: z.infer<typeof FindingIn>[]) {
  return list.map((f, i) => ({
    position: i,
    section: f.section,
    name: f.name,
    code: testCode(f.name),
    value: f.value,
    num: parseValue(f.value)?.num ?? null,
    unit: f.unit,
    refRange: f.refRange,
    labFlag: f.labFlag,
    flag: computeFlag(f.value, f.refRange, f.labFlag),
    source: f.source,
  }));
}

const isoDate = (d: Date | null) => (d ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(d) : null);

/** What the browser receives: never the file bytes (those come from /api/reports/[id]/file). */
export function publicReport(r: ReportWithFindings) {
  return {
    id: r.id, childId: r.childId, kind: r.kind, title: r.title, lab: r.lab, testDate: isoDate(r.testDate),
    impression: r.impression, status: r.status, readNote: r.readNote, readMs: r.readMs, careTaskId: r.careTaskId,
    mime: r.mime, sizeBytes: r.sizeBytes, hasFile: !!r.mime, createdAt: r.createdAt.toISOString(), savedAt: r.savedAt?.toISOString() ?? null,
    findings: r.findings.map((f) => ({ id: f.id, section: f.section, name: f.name, code: f.code, value: f.value, unit: f.unit, refRange: f.refRange, labFlag: f.labFlag, flag: f.flag, source: f.source })),
    alerts: alertsOf(r),
  };
}
export type PublicReport = ReturnType<typeof publicReport>;
