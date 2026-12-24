/**
 * When a check was really done. A phone without internet decides by itself and sends the check later, with its own time:
 * that time counts when it is from the last 7 days and not in the future. Otherwise it is now.
 */
export function measuredTime(iso: string | null | undefined): { at: Date; late: boolean } {
  const t = iso ? new Date(iso) : null;
  const now = Date.now();
  if (!t || Number.isNaN(t.getTime()) || t.getTime() > now + 5 * 60000 || t.getTime() < now - 7 * 86400000) return { at: new Date(now), late: false };
  return { at: t, late: now - t.getTime() > 60000 };
}
