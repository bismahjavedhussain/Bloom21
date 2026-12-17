/**
 * The add-to-home-screen card's schedule (lib/install-card.ts):  npx tsx scripts/test-install-card.ts
 */
import { installCardDue } from "../lib/install-card";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1, 9, 0, 0); // the account is created
const at = (days: number) => new Date(T0 + days * DAY);
const due = (nowDay: number, dismissedDay: number | null = null, installedDay: number | null = null) =>
  installCardDue({ createdAt: at(0), installDismissedAt: dismissedDay == null ? null : at(dismissedDay), installedAt: installedDay == null ? null : at(installedDay) }, T0 + nowDay * DAY);

let pass = 0, fail = 0;
const check = (label: string, ok: boolean) => { if (ok) pass++; else { fail++; console.log(`  ✗ ${label}`); } };

// installed: never again
check("installed: hidden on day 1", !due(1, null, 0.5));
check("installed: hidden on day 44 (a reminder day)", !due(44.5, null, 3));
// first two weeks: shown, except 2 days after each ✕
check("day 0, never dismissed: shown", due(0));
check("day 3, dismissed a day ago: hidden", !due(3, 2));
check("day 3, dismissed exactly 2 days ago: shown again", due(3, 1));
check("day 13.9, dismissed 1.9 days ago: hidden", !due(13.9, 12));
check("day 13.9, dismissed 2.4 days ago: shown", due(13.9, 11.5));
// after the first two weeks: one day in every 31, from the last ✕ or from day 14
check("day 15, never dismissed: hidden (30 days from day 14)", !due(15));
check("day 43.9, never dismissed: still hidden", !due(43.9));
check("day 44.5, never dismissed: shown (the 31st day)", due(44.5));
check("day 45.1, never dismissed: hidden again (one day only)", !due(45.1));
check("day 75.5, never dismissed: shown again 31 days later", due(75.5));
check("dismissed day 20, now day 49: hidden", !due(49, 20));
check("dismissed day 20, now day 50.5: shown", due(50.5, 20));
check("dismissed day 20, now day 51.2: hidden", !due(51.2, 20));
check("dismissed on day 13, now day 15: hidden (the later rule, from day 14)", !due(15, 13));
check("dismissed on day 13, now day 44.2: shown", due(44.2, 13));
check("dismissed on its reminder day (50.5), now 51: hidden, the count starts again", !due(51, 50.5));
check("…and shown 30 days after that dismissal", due(80.7, 50.5));

console.log(`Add-to-home-screen card schedule: ${pass}/${pass + fail}`);
if (fail) process.exit(1);
