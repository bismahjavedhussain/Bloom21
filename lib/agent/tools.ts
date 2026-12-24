import { prisma } from "@/lib/db";
import { search, type Hit } from "@/lib/rag/retrieve";
import { ageInMonths, formatAge, isCritical } from "@/lib/care/schedule";
import { detectCityName, cityInfo } from "@/lib/geo";
import { SPECIALTIES, SPECIALTY_LABEL, isSpecialty } from "@/lib/doctors/specialties";
import { rankFacilities, toFacility, type FacilityCard } from "@/lib/doctors/rank";
import { reportMemory, type ReportMemory } from "@/lib/reports/memory";
import { heartMemory, type HeartMemory } from "@/lib/heart-facts";
import { hasHeartCondition, heartHistory, heartWatchFor } from "@/lib/heart-log";

export { SPECIALTIES, SPECIALTY_LABEL };
export type { FacilityCard };

/** The parent's city from free text (English, Roman Urdu or Urdu) — ~45 Pakistani cities, see lib/geo.ts. */
export function detectCity(text: string): string | null {
  return detectCityName(text);
}

export function normalizeCity(c?: string | null): string | null {
  if (!c) return null;
  return cityInfo(c)?.name || c.trim().replace(/^\w/, (x) => x.toUpperCase());
}

/**
 * Hospitals for a specialty, nearest first when the parent's city is known:
 * same city strongly preferred, then the right specialty, then distance (≈1 point per 60 km).
 * Parents in cities with no listed hospital get the NEAREST listed ones, with the distance shown.
 * The ranking itself is lib/doctors/rank.ts, shared with the Doctors tab.
 */
export async function findSpecialists(args: { city?: string | null; specialty?: string | null; limit?: number }): Promise<FacilityCard[]> {
  const specialty = isSpecialty(args.specialty) ? args.specialty : "pediatrics";
  const all = (await prisma.facility.findMany()).map(toFacility);
  return rankFacilities(all, { specialty, city: normalizeCity(args.city), limit: args.limit ?? 3 });
}

export interface ChildContext {
  id: string; name: string | null; ageText: string; ageMonths: number; sex: string; city: string | null;
  district: string; conditions: string[]; diagnosisStatus: string;
  overdue: { code: string; title: string; titleUr: string; specialist: string | null; critical: boolean }[];
  upcoming: { code: string; title: string; titleUr: string; dueDate: string }[];
  /** Booked appointments the family saved on the Doctors tab (next 3), in Pakistan time. */
  appointments?: { when: string; place: string; specialty: string }[];
  /** The child's saved test reports (only when a parent of the child is asking: see /api/chat). */
  reports?: ReportMemory | null;
  /** What the weekly heart watch adds up to (null: no checks yet, or it is switched off). */
  heart?: HeartMemory | null;
}

export async function getChildContext(childId: string, opts: { withReports?: boolean } = {}): Promise<ChildContext | null> {
  const now = new Date();
  const c = await prisma.child.findUnique({
    where: { id: childId },
    include: { careTasks: true, appointments: { where: { status: "booked", startsAt: { gte: now } }, orderBy: { startsAt: "asc" }, take: 3 } },
  });
  if (!c) return null;
  const pending = c.careTasks.filter((t) => t.status === "pending").sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  const pkDate = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(d);
  return {
    id: c.id, name: c.name, ageText: formatAge(c.dateOfBirth), ageMonths: ageInMonths(c.dateOfBirth), sex: c.sex,
    city: c.city, district: c.district, conditions: JSON.parse(c.knownConditions || "[]"), diagnosisStatus: c.diagnosisStatus,
    overdue: pending.filter((t) => t.dueDate <= now).map((t) => ({ code: t.code, title: t.title, titleUr: t.titleUr, specialist: t.specialist, critical: isCritical(t.code) })),
    upcoming: pending.filter((t) => t.dueDate > now).slice(0, 3).map((t) => ({ code: t.code, title: t.title, titleUr: t.titleUr, dueDate: t.dueDate.toISOString().slice(0, 10) })),
    appointments: c.appointments.map((a) => ({ when: pkDate(a.startsAt), place: a.placeName, specialty: SPECIALTY_LABEL[a.specialty]?.en || a.specialty })),
    reports: opts.withReports ? await reportMemory(c.id) : null,
    heart: heartWatchFor(c.dateOfBirth, now) ? heartMemory(await heartHistory(c.id), ageInMonths(c.dateOfBirth), hasHeartCondition(c.knownConditions), now) : null,
  };
}

export async function searchKnowledge(queries: string[], k = 6): Promise<Hit[]> {
  return search(queries, k);
}

export async function requestCallback(args: { reason: string; priority?: string; childId?: string | null; userId?: string | null; phone?: string | null }) {
  const cb = await prisma.callback.create({
    data: { reason: args.reason.slice(0, 500), priority: args.priority || "normal", childId: args.childId || null, userId: args.userId || null, phone: args.phone || null },
  });
  return { id: cb.id };
}
