import { prisma } from "@/lib/db";
import { triageRules } from "@/lib/agent/triage";
import { isParentCrisis } from "@/lib/agent/parentSupport";
import { isSmallTalk, yesTo } from "@/lib/agent/followup";

/**
 * Fair use on the free plan (KDSP pitch, 2026-12-11): each family can ask Sage SAGE_DAILY_LIMIT questions a day
 * (unset = no limit, as on this PC). Then Sage answers with a fixed, warm message until midnight Pakistan time.
 * Never held back: danger signs and a parent in crisis (fixed replies, no AI), staff accounts, the breathing check and
 * the emergency page (they don't go through Sage's AI at all).
 * Not counted (QA report, 2026-12-23): greetings and thanks, and the messages that get those fixed replies. Their row says
 * FREE in `Message.level`, the one plain column (chats are sealed). The app shows how many questions are left near the end.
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

type Turn = { role: "user" | "assistant"; content: string };
export const FREE = "free";

/** A danger sign or a parent in crisis, read exactly as Sage reads it: with the child's age, and "yes" with her question. */
export function needsHelpNow(message: string, history?: Turn[], ageMonths?: number | null): boolean {
  const said = [message, yesTo(history, message)].filter(Boolean).join(". ");
  return triageRules(said, ageMonths ?? null).level === "emergency" || isParentCrisis(message);
}

/** Whether this message uses up one of today's questions. */
export const usesQuestion = (o: { message: string; history?: Turn[]; urgent: boolean; image?: boolean }) =>
  !o.urgent && (!!o.image || !isSmallTalk(o.message, o.history));

/** Questions this account has asked Sage since midnight Pakistan time. (level is null on ordinary questions, and SQL's
 *  "not equal" leaves nulls out: hence the OR.) */
export function questionsToday(userId: string, now = new Date()): Promise<number> {
  return prisma.message.count({
    where: { role: "user", createdAt: { gte: startOfDayPK(now) }, conversation: { userId }, OR: [{ level: null }, { level: { not: FREE } }] },
  });
}

/** Whether this question waits for tomorrow: a family over the limit, and not a danger sign or a crisis. */
export function heldBack(o: { limit: number | null; asked: number; role: string; urgent: boolean }): boolean {
  return !!o.limit && o.role === "parent" && !o.urgent && o.asked >= o.limit;
}
