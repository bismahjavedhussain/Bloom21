/**
 * Fair use on the free plan (lib/fairuse.ts): who waits until tomorrow, and when "tomorrow" starts.
 *   npx tsx scripts/test-fairuse.ts
 */
import { dailyLimit, heldBack, needsHelpNow, startOfDayPK, usesQuestion } from "../lib/fairuse";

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

// Danger signs get through at the limit, read as Sage reads them (QA report, 2026-12-23)
const said = (content: string) => [{ role: "assistant" as const, content }];
check("Any fever under 3 months counts as a danger sign: the child's age is used", needsHelpNow("she has a fever", [], 1) && !needsHelpNow("she has a fever", [], 30));
check("'Yes' to Sage's own danger question is one too", needsHelpNow("yes", said("Is there any blue tint around his lips?")) && !needsHelpNow("yes", said("Does he sit yet?")));
check("An accident is one, and so is a parent in crisis", needsHelpNow("he swallowed a button battery") && needsHelpNow("I want to die"));
const uses = (message: string, urgent = false, image = false) => usesQuestion({ message, urgent, image });
check("Greetings, thanks and danger signs don't use up a question", !uses("hi") && !uses("thank you so much") && !uses("shukriya") && !uses("blue lips", true));
check("Questions do, also with a hello in front; so does a photo", uses("hi, he has a cold") && uses("his nose is blocked") && uses("hi", false, true));

const saved = process.env.SAGE_DAILY_LIMIT;
process.env.SAGE_DAILY_LIMIT = "20"; check("SAGE_DAILY_LIMIT=20 → 20", dailyLimit() === 20);
process.env.SAGE_DAILY_LIMIT = "abc"; check("A bad value → no limit", dailyLimit() === null);
delete process.env.SAGE_DAILY_LIMIT; check("Unset → no limit", dailyLimit() === null);
if (saved !== undefined) process.env.SAGE_DAILY_LIMIT = saved;

console.log(`\nFair use: ${pass}/${pass + fail} checks passed`);
if (fail) process.exitCode = 1;
