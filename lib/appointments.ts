/**
 * Appointments a family saves on the Doctors tab after booking by phone or at the OPD (Bloom 21 never books).
 * Shared by the API routes: validation, who may see or change one, the public shape, and the calendar file.
 */
import { z } from "zod";
import { prisma } from "@/lib/db";
import { childrenForUser } from "@/lib/auth";
import { isSpecialty } from "@/lib/doctors/specialties";

export const APPT_STATUSES = ["booked", "done", "cancelled"] as const;
export const MAX_APPTS_PER_USER = 300;

const when = z.string().refine((s) => !isNaN(Date.parse(s)), "Invalid date").refine((s) => {
  const t = Date.parse(s);
  return t > Date.now() - 366 * 86400000 && t < Date.now() + 2 * 366 * 86400000;
}, "The date must be within a year before or two years after today");

export const ApptCreate = z.object({
  childId: z.string().max(40).nullable().optional(),
  careTaskId: z.string().max(40).nullable().optional(),
  facilityId: z.string().max(80).nullable().optional(),
  placeName: z.string().trim().min(2, "Place is required").max(120),
  specialty: z.string().refine((s) => s === "other" || isSpecialty(s), "Unknown specialty"),
  startsAt: when,
  note: z.string().trim().max(300).nullable().optional(),
});

export const ApptPatch = z.object({
  status: z.enum(APPT_STATUSES).optional(),
  startsAt: when.optional(),
  placeName: z.string().trim().min(2).max(120).optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

type Row = { id: string; userId: string; childId: string | null; careTaskId: string | null; facilityId: string | null; placeName: string; specialty: string; startsAt: Date; note: string | null; status: string; child?: { name: string | null } | null };

export function publicAppointment(a: Row, me: string) {
  return {
    id: a.id, childId: a.childId, childName: a.child?.name ?? null, careTaskId: a.careTaskId, facilityId: a.facilityId,
    placeName: a.placeName, specialty: a.specialty, startsAt: a.startsAt.toISOString(), note: a.note, status: a.status, mine: a.userId === me,
  };
}
export type PublicAppointment = ReturnType<typeof publicAppointment>;

type User = { id: string; role: string; phone: string };

/** The children a user may link an appointment to, or see appointments of: a parent's own children; staff, any child they can open. */
export async function childIdsFor(user: User) {
  return new Set((await childrenForUser(user)).map((c) => c.id));
}

/** A parent sees their own appointments and those saved for their children (by the other parent, say). Staff see their own. */
export async function appointmentsFor(user: User) {
  const kids = user.role === "parent" ? [...(await childIdsFor(user))] : [];
  return prisma.appointment.findMany({
    where: { OR: [{ userId: user.id }, ...(kids.length ? [{ childId: { in: kids } }] : [])] },
    include: { child: { select: { name: true } } },
    orderBy: { startsAt: "asc" },
    take: 200,
  });
}

/** One appointment, if this user may see it (and change it: the person who saved it, or a parent of the child). */
export async function findAppointment(user: User, id: string) {
  const a = await prisma.appointment.findUnique({ where: { id }, include: { child: { select: { name: true } } } });
  if (!a) return null;
  if (a.userId === user.id) return a;
  if (user.role === "parent" && a.childId && (await childIdsFor(user)).has(a.childId)) return a;
  return null;
}

/* ------------------------------------------------------------- calendar (.ics) */

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Fold lines to 75 octets as RFC 5545 asks (Urdu letters are 2 bytes in UTF-8). */
function fold(line: string) {
  const out: string[] = [];
  let cur = "", bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > 73) { out.push(cur); cur = " " + ch; bytes = 1 + b; } else { cur += ch; bytes += b; }
  }
  out.push(cur);
  return out.join("\r\n");
}

/** A one-hour event with a reminder the day before. */
export function toICS(a: { id: string; startsAt: Date; placeName: string; note: string | null }, summary: string, description: string) {
  const end = new Date(a.startsAt.getTime() + 60 * 60000);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Bloom 21//Appointments//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${a.id}@bloom21`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(a.startsAt)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(summary)}`,
    `LOCATION:${esc(a.placeName)}`,
    `DESCRIPTION:${esc([a.note, description].filter(Boolean).join("\n\n"))}`,
    "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", `DESCRIPTION:${esc(summary)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
