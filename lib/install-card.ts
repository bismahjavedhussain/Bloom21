/**
 * When Sage shows the add-to-home-screen card (components/InstallApp.tsx; owner, 2026-12-18). Per account, so a
 * family's "✕" follows them across phones and a new account on a shared phone starts fresh:
 *   - installed (opened from the home screen, or the browser reported an install): never again;
 *   - the first 14 days after sign-up: shown, except for 2 days after each "✕";
 *   - after that: one day in every 31, counted from the last "✕" (or from day 14 if there was none): hidden for 30
 *     days, shown on the 31st, then hidden again.
 */
const DAY = 86_400_000;
export const INSTALL_FIRST_DAYS = 14;
export const INSTALL_EARLY_SNOOZE_DAYS = 2;
export const INSTALL_LATER_HIDDEN_DAYS = 30;

export function installCardDue(
  a: { createdAt: Date; installedAt?: Date | null; installDismissedAt?: Date | null },
  now = Date.now(),
): boolean {
  if (a.installedAt) return false;
  const firstEnd = a.createdAt.getTime() + INSTALL_FIRST_DAYS * DAY;
  const dismissed = a.installDismissedAt ? a.installDismissedAt.getTime() : null;
  if (now < firstEnd) return dismissed == null || now - dismissed >= INSTALL_EARLY_SNOOZE_DAYS * DAY;
  const since = now - Math.max(dismissed ?? 0, firstEnd);
  const hidden = INSTALL_LATER_HIDDEN_DAYS * DAY;
  return since >= hidden && since % (hidden + DAY) >= hidden;
}
