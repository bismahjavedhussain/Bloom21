import { prisma } from "@/lib/db";

/**
 * Fair use on the free plan (KDSP pitch, 2026-12-11): each family can ask Sage SAGE_DAILY_LIMIT questions a day
 * (unset = no limit, as on this PC). Then Sage answers with a fixed, warm message until midnight Pakistan time.
 * Never held back: danger signs and a parent in crisis (fixed replies, no AI), staff accounts, the breathing check and
 * the emergency page (they don't go through Sage's AI at all).
 */
export function dailyLimit(): number | null {
  const n = Number(process.env.SAGE_DAILY_LIMIT);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

const PK_OFFSET_MS = 5 * 3600000; // Pakistan: UTC+5, no daylight saving

/** Midnight in Pakistan at the start of the day `now` falls in. */
export function startOfDayPK(now = new Date()): Date {
  const local = now.getTime() + PK_OFFSET_MS;
  return new Date(Math.floor(local / 86400000) * 86400000 - PK_OFFSET_MS);
}

/** Questions this account has asked Sage since midnight Pakistan time. */
export function questionsToday(userId: string, now = new Date()): Promise<number> {
  return prisma.message.count({ where: { role: "user", createdAt: { gte: startOfDayPK(now) }, conversation: { userId } } });
}

/** Whether this question waits for tomorrow: a family over the limit, and not a danger sign or a crisis. */
export function heldBack(o: { limit: number | null; asked: number; role: string; urgent: boolean }): boolean {
  return !!o.limit && o.role === "parent" && !o.urgent && o.asked >= o.limit;
}
