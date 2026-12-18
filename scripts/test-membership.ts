/**
 * Membership rules (lib/membership.ts): 2000 PKR a month, who can use the app, renewals, collaboration codes.
 *   npx tsx scripts/test-membership.ts
 */
import {
  MONTHLY_FEE_PKR, GRACE_DAYS, accessEnds, addMonths, checkCollabCode, cleanReference, collabCodes, hasAccess,
  membershipState, nextPaidUntil, parsePaymentChoice, paymentConfig, pilotNote, renewalDue, type PaymentConfig,
} from "../lib/membership";
import { clear } from "../lib/ratelimit";

let pass = 0, fail = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${detail ? " — " + detail : ""}`);
}
const d = (s: string) => new Date(s);
const day = (s: Date) => s.toISOString().slice(0, 10);
const now = d("2027-03-10T12:00:00Z");
const parent = (plan: string, paidUntil: string | null) => ({ role: "parent", plan, paidUntil: paidUntil ? d(paidUntil) : null });

// --- the fee
check("The fee is 2000 PKR a month (user, 2026-12-12)", MONTHLY_FEE_PKR === 2000);

// --- who can use the app
check("Staff always can (no membership)", hasAccess({ role: "admin", plan: "paid", paidUntil: null }, now) && hasAccess({ role: "health_worker", plan: "paid", paidUntil: null }, now));
check("Accounts from before paid sign-up ('free') can", hasAccess(parent("free", null), now));
check("A collaboration-code account can, with no end date", hasAccess(parent("collab", null), now));
check("A new paid account whose first payment isn't confirmed can't", !hasAccess(parent("paid", null), now));
check("A paid month still running: yes", hasAccess(parent("paid", "2027-03-20T00:00:00Z"), now));
check(`Month ended 3 days ago: still yes (grace week of ${GRACE_DAYS} days)`, hasAccess(parent("paid", "2027-03-07T12:00:00Z"), now));
check("Month ended 8 days ago: no", !hasAccess(parent("paid", "2027-03-02T12:00:00Z"), now));
check("An unknown plan value: no (never free by accident)", !hasAccess(parent("trial", "2099-01-01T00:00:00Z"), now));

// --- the reminder
check("Ends in 10 days: no reminder yet", renewalDue(parent("paid", "2027-03-20T12:00:00Z"), now) === null);
check("Ends in 4 days: reminder", renewalDue(parent("paid", "2027-03-14T12:00:00Z"), now) !== null);
check("Ended 2 days ago (grace): reminder", renewalDue(parent("paid", "2027-03-08T12:00:00Z"), now) !== null);
check("Free, collaboration and staff accounts: never a reminder", [parent("free", null), parent("collab", null), { role: "admin", plan: "paid", paidUntil: d("2027-03-11T00:00:00Z") }].every((u) => renewalDue(u, now) === null));
check("Access ends a week after the month", day(accessEnds(d("2027-03-01T00:00:00Z"))) === "2027-03-08");

// --- months
check("15 Jan + 1 month = 15 Feb", day(addMonths(d("2027-01-15T10:00:00Z"), 1)) === "2027-02-15");
check("31 Jan + 1 month = 28 Feb (not 3 March)", day(addMonths(d("2027-01-31T10:00:00Z"), 1)) === "2027-02-28", day(addMonths(d("2027-01-31T10:00:00Z"), 1)));
check("31 Jan 2028 + 1 month = 29 Feb (leap year)", day(addMonths(d("2028-01-31T10:00:00Z"), 1)) === "2028-02-29");
check("15 Dec + 1 month = 15 Jan next year", day(addMonths(d("2027-12-15T10:00:00Z"), 1)) === "2028-01-15");

// --- confirming a payment
check("First payment: a month from the day the family paid", day(nextPaidUntil(null, d("2027-03-05T09:00:00Z"))) === "2027-04-05");
check("Renewing early: the month is added after the current one ends (nothing lost)", day(nextPaidUntil(d("2027-03-20T00:00:00Z"), d("2027-03-15T09:00:00Z"))) === "2027-04-20");
check("Renewing in the grace week: from the old end, so the grace days aren't free", day(nextPaidUntil(d("2027-03-01T00:00:00Z"), d("2027-03-05T09:00:00Z"))) === "2027-04-01");
check("Coming back after it lapsed: a month from the day they paid", day(nextPaidUntil(d("2027-01-01T00:00:00Z"), d("2027-03-05T09:00:00Z"))) === "2027-04-05");

// --- where the account stands (/membership)
check("States: staff / free / collab", membershipState({ role: "admin", plan: "paid", paidUntil: null }, null, now) === "staff" && membershipState(parent("free", null), null, now) === "free" && membershipState(parent("collab", null), null, now) === "collab");
check("State: first payment waiting → pending", membershipState(parent("paid", null), { status: "pending" }, now) === "pending");
check("State: first payment rejected → rejected", membershipState(parent("paid", null), { status: "rejected" }, now) === "rejected");
check("State: running month → active (even with a renewal waiting)", membershipState(parent("paid", "2027-03-20T00:00:00Z"), { status: "pending" }, now) === "active");
check("State: grace week → grace", membershipState(parent("paid", "2027-03-08T00:00:00Z"), null, now) === "grace");
check("State: lapsed → expired; lapsed with a renewal sent → pending", membershipState(parent("paid", "2027-01-01T00:00:00Z"), { status: "confirmed" }, now) === "expired" && membershipState(parent("paid", "2027-01-01T00:00:00Z"), { status: "pending" }, now) === "pending");

// --- references
check("A transaction ID is accepted and tidied", cleanReference("  TXN 123 456  ") === "TXN 123 456");
check("Too short, empty or junk is refused", [cleanReference("12"), cleanReference(""), cleanReference("<script>"), cleanReference(null)].every((x) => x === null));
check("Very long is refused (over 60)", cleanReference("A".repeat(61)) === null && cleanReference("A".repeat(60)) !== null);

// --- the payment choice
const both: PaymentConfig = { feePkr: 2000, card: { url: "https://pay.example/x" }, bank: { name: "B", title: "Bloom 21", iban: "PK00TEST" }, pilot: false };
const none: PaymentConfig = { feePkr: 2000, card: null, bank: null, pilot: false };
check("A collaboration code wins over a payment", JSON.stringify(parsePaymentChoice({ collabCode: " 7671 ", method: "bank", reference: "TX1234" }, both)) === JSON.stringify({ kind: "collab", code: "7671" }));
check("Bank transfer with a reference", JSON.stringify(parsePaymentChoice({ method: "bank", reference: "TX1234" }, both)) === JSON.stringify({ kind: "pay", method: "bank", reference: "TX1234" }));
check("No method chosen → payment_required", JSON.stringify(parsePaymentChoice({}, both)) === JSON.stringify({ error: "payment_required" }));
check("A method that isn't set up → method_unavailable", JSON.stringify(parsePaymentChoice({ method: "card", reference: "TX1234" }, none)) === JSON.stringify({ error: "method_unavailable" }));
check("A bad reference → bad_reference", JSON.stringify(parsePaymentChoice({ method: "bank", reference: "x" }, both)) === JSON.stringify({ error: "bad_reference" }));

// --- payment settings from the environment
const env = { ...process.env };
delete process.env.CARD_PAYMENT_URL; delete process.env.BANK_IBAN; delete process.env.BANK_ACCOUNT_TITLE; delete process.env.BANK_NAME; delete process.env.PILOT_NOTE;
check("Nothing set: neither method is offered, no pilot note", JSON.stringify(paymentConfig()) === JSON.stringify({ feePkr: 2000, card: null, bank: null, pilot: false }));
process.env.CARD_PAYMENT_URL = "http://not-https.example"; check("A card link that isn't https is ignored", paymentConfig().card === null);
process.env.CARD_PAYMENT_URL = "https://pay.example/bloom21"; check("An https card link is offered", paymentConfig().card?.url === "https://pay.example/bloom21");
process.env.BANK_IBAN = "PK36SCBL0000001123456702"; check("An IBAN without an account title isn't enough", paymentConfig().bank === null);
process.env.BANK_ACCOUNT_TITLE = "Bloom 21"; check("IBAN + account title: bank transfer offered", paymentConfig().bank?.iban === "PK36SCBL0000001123456702");

// --- collaboration codes
delete process.env.COLLAB_CODES; check("Default collaboration code: 7671 (user, 2026-12-12)", JSON.stringify(collabCodes()) === '["7671"]');
process.env.COLLAB_CODES = "7671, 1234"; check("COLLAB_CODES can list several", JSON.stringify(collabCodes()) === '["7671","1234"]');
process.env.COLLAB_CODES = ""; check("COLLAB_CODES set but empty (Render can do that) still means 7671", JSON.stringify(collabCodes()) === '["7671"]');
process.env.COLLAB_CODES = "none"; check("COLLAB_CODES=none turns codes off", collabCodes().length === 0 && checkCollabCode("7671", "t-off") === "wrong");
// --- the pilot note (PILOT_NOTE): "Free during the pilot: enter your code below", never the code itself
process.env.COLLAB_CODES = "7171"; process.env.PILOT_NOTE = "true";
check("PILOT_NOTE=true: the payment screen says it's free during the pilot", paymentConfig().pilot === true);
check("…and the payment screen never gets the code", !JSON.stringify(paymentConfig()).includes("7171"));
process.env.PILOT_NOTE = " TRUE "; check("…case and spaces don't matter", pilotNote() === true);
process.env.PILOT_NOTE = "false"; check("PILOT_NOTE=false: no pilot note", pilotNote() === false);
process.env.PILOT_NOTE = "true"; process.env.COLLAB_CODES = "none"; check("Codes off (COLLAB_CODES=none): no pilot note (no code would work)", pilotNote() === false);
delete process.env.PILOT_NOTE; process.env.COLLAB_CODES = "7171"; check("PILOT_NOTE unset: no pilot note", pilotNote() === false);

delete process.env.COLLAB_CODES; process.env.SHOW_DEV_OTP = "false";
clear("collab:all");
check("7671 is accepted", checkCollabCode("7671", "t1") === "ok");
check("A wrong code is refused", checkCollabCode("1111", "t1") === "wrong");
for (let i = 0; i < 9; i++) checkCollabCode(String(2000 + i), "t1");
check("After 10 wrong codes from one visitor, even 7671 waits (no guessing all 10,000)", checkCollabCode("7671", "t1") === "too_many");
check("…another visitor isn't blocked", checkCollabCode("7671", "t2") === "ok");
clear("collab:all");
for (let i = 0; i < 100; i++) checkCollabCode(String(3000 + i), `spread-${i % 50}`);
check("100 wrong codes in an hour from many visitors pause codes for everyone", checkCollabCode("7671", "t3") === "too_many");
clear("collab:all");
check("…and the pause lifts (an hour later)", checkCollabCode("7671", "t3") === "ok");
Object.assign(process.env, env);
for (const k of ["CARD_PAYMENT_URL", "BANK_IBAN", "BANK_ACCOUNT_TITLE", "BANK_NAME", "COLLAB_CODES"]) if (!(k in env)) delete process.env[k];

console.log(`\nMembership: ${pass}/${pass + fail} checks passed`);
if (fail) process.exitCode = 1;
