/**
 * Fair use on the free plan (lib/fairuse.ts): who waits until tomorrow, and when "tomorrow" starts.
 *   npx tsx scripts/test-fairuse.ts
 */
import { dailyLimit, heldBack, startOfDayPK } from "../lib/fairuse";

let pass = 0, fail = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${detail ? " — " + detail : ""}`);
}

// Pakistan is UTC+5: a new day starts at 19:00 UTC.
const iso = (d: Date) => d.toISOString();
check("11 Dec 08:00 UTC (13:00 in Pakistan) → the day began 10 Dec 19:00 UTC", iso(startOfDayPK(new Date("2026-12-11T08:00:00Z"))) === "2026-12-10T19:00:00.000Z", iso(startOfDayPK(new Date("2026-12-11T08:00:00Z"))));
check("11 Dec 18:59 UTC (23:59 in Pakistan) → still the same day", iso(startOfDayPK(new Date("2026-12-11T18:59:00Z"))) === "2026-12-10T19:00:00.000Z");
check("11 Dec 19:00 UTC (midnight in Pakistan) → a new day", iso(startOfDayPK(new Date("2026-12-11T19:00:00Z"))) === "2026-12-11T19:00:00.000Z");

const base = { limit: 20, asked: 20, role: "parent", urgent: false };
check("A family at the limit waits until tomorrow", heldBack(base));
check("…one question under the limit doesn't", !heldBack({ ...base, asked: 19 }));
check("A danger sign or a parent in crisis is never held back", !heldBack({ ...base, asked: 99, urgent: true }));
check("Staff (health workers, admin) are never held back", !heldBack({ ...base, asked: 99, role: "health_worker" }) && !heldBack({ ...base, asked: 99, role: "admin" }));
check("No limit set (this PC, tests): nobody is held back", !heldBack({ ...base, limit: null, asked: 999 }));

const saved = process.env.SAGE_DAILY_LIMIT;
process.env.SAGE_DAILY_LIMIT = "20"; check("SAGE_DAILY_LIMIT=20 → 20", dailyLimit() === 20);
process.env.SAGE_DAILY_LIMIT = "abc"; check("A bad value → no limit", dailyLimit() === null);
delete process.env.SAGE_DAILY_LIMIT; check("Unset → no limit", dailyLimit() === null);
if (saved !== undefined) process.env.SAGE_DAILY_LIMIT = saved;

console.log(`\nFair use: ${pass}/${pass + fail} checks passed`);
if (fail) process.exitCode = 1;
