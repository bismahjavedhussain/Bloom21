/**
 * Heart watch, the server's part: the switch, the child's saved checks, and the team's call-back list.
 * The rules are in lib/heart.ts (pure, also used on the phone); the words are in lib/i18n/strings/heart.ts.
 */
import { prisma } from "@/lib/db";
import { ageInMonths } from "@/lib/care/schedule";
import { LIMITS, type HeartDangerId, type HeartLevel, type HeartPast, type HeartReason, type HeartSignId } from "@/lib/heart";
import { reasonMsg } from "@/lib/i18n/strings/heart";

/**
 * HEART_WATCH=off | trial | on. A heart doctor has to confirm the limits (lib/heart.ts) before families rely on them, so a live
 * server keeps the heart watch hidden until its owner says otherwise. "trial" shows it with a line saying the limits
 * aren't confirmed yet; "on" is for after a heart doctor has confirmed them. Without a value: hidden on a live server, on
 * trial in development.
 */
export type HeartSwitch = "off" | "trial" | "on";
export function heartWatch(): HeartSwitch {
  const v = (process.env.HEART_WATCH ?? "").trim().toLowerCase();
  if (v === "off" || v === "trial" || v === "on") return v;
  return process.env.NODE_ENV === "production" ? "off" : "trial";
}

/** Is the heart watch offered for this child? Under 5s: the video model and WHO's limits are for them. */
export const heartWatchFor = (dateOfBirth: Date, now = new Date()) => heartWatch() !== "off" && ageInMonths(dateOfBirth, now) < LIMITS.maxAgeMonths;

const list = <T>(json: string): T[] => { try { const x = JSON.parse(json || "[]"); return Array.isArray(x) ? x : []; } catch { return []; } };

/** A heart condition on record, repaired or not ("heart_defect", or another "heart_…" that the intake wrote down). */
export const hasHeartCondition = (knownConditions: string) => list<string>(knownConditions).some((c) => typeof c === "string" && c.startsWith("heart_"));

/** A saved check, as the pages and the phone get it. */
export interface HeartRow extends HeartPast { id: string; userId: string | null; usual: number | null }

/** The child's checks, newest first (about a year of weekly films; the rules look back 90 days at most). */
export async function heartHistory(childId: string, take = 80): Promise<HeartRow[]> {
  const rows = await prisma.heartCheck.findMany({ where: { childId }, orderBy: { createdAt: "desc" }, take });
  return rows.map((r) => ({
    id: r.id, userId: r.userId, at: r.createdAt, ageMonths: r.ageMonths, asleep: r.asleep, bpm: r.bpm, by: r.by === "parent" ? "parent" : "video",
    signs: list<HeartSignId>(r.signs), dangers: list<HeartDangerId>(r.dangers), fever: r.fever, weightKg: r.weightKg,
    usual: r.usual, level: r.level as HeartLevel, reasons: list<HeartReason>(r.reasons), seenAt: r.seenAt,
  }));
}

const CALL = "Heart watch";
/**
 * The team's call-back list: an emergency (urgent), or a child a doctor should see today (high). The reason is made of the
 * app's own labels, never of anything the parent wrote. One open call-back a child is enough for 3 days, except in an emergency.
 */
export async function queueHeartCall(o: { childId: string; userId: string; phone: string; level: HeartLevel; reasons: HeartReason[]; ageMonths: number; at: Date; late: boolean }) {
  if (o.level !== "emergency" && o.level !== "today") return;
  if (o.level === "today") {
    const waiting = await prisma.callback.findFirst({ where: { childId: o.childId, status: "open", reason: { startsWith: CALL }, createdAt: { gte: new Date(Date.now() - 3 * 86400000) } }, select: { id: true } });
    if (waiting) return;
  }
  const why = o.reasons.map((r) => reasonMsg(r, o.ageMonths).en).join("; ");
  const late = o.late ? ` (done offline at ${o.at.toLocaleString("en-GB", { timeZone: "Asia/Karachi" })}; sent when the phone reconnected)` : "";
  await prisma.callback.create({
    data: { childId: o.childId, userId: o.userId, phone: o.phone, priority: o.level === "emergency" ? "urgent" : "high", reason: `${CALL}: ${o.level === "emergency" ? "emergency" : "a doctor today"} — ${why}${late}` },
  });
}
