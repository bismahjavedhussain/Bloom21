import crypto from "node:crypto";
import { limited, record } from "@/lib/ratelimit";
import { partnerCodes } from "@/lib/partners";

/**
 * Membership (user, 2026-12-12): Bloom 21 accounts are paid, 2000 PKR a month, by card or bank transfer. A family
 * with a collaboration code (from a partner organisation; COLLAB_CODES, default 7671) joins free, with no end date.
 * The price lives here (MONTHLY_FEE_PKR), not in the environment: the user set it.
 *
 * There is no payment gateway connected yet, so:
 *   - card: the family pays on the payment partner's own page (CARD_PAYMENT_URL, a hosted "payment link"), so card
 *     numbers never reach Bloom 21, then types the receipt number;
 *   - bank transfer: the account shown here (BANK_NAME, BANK_ACCOUNT_TITLE, BANK_IBAN); the family types the
 *     transaction ID;
 *   - an admin checks each payment against the bank or the partner's dashboard (/admin → Payments to check) and
 *     confirms it, which opens the account for one month (renewals add a month to the end of the current one).
 * A method whose settings are missing is shown as "not open yet".
 *
 * Access (hasAccess): staff, "free" (accounts from before paid sign-up, and the demo accounts) and "collab" always;
 * "paid" until paidUntil + GRACE_DAYS (time to renew, and for the team to check a renewal transfer). Without access
 * a signed-in family is sent to /membership (lib/auth.ts requireUser) and the APIs treat them as signed out.
 */
export const MONTHLY_FEE_PKR = 2000;
export const GRACE_DAYS = 7;
export const RENEW_NOTICE_DAYS = 5;
const DAY = 86400000;

export type PayMethod = "card" | "bank";
export type Member = { role: string; plan: string; paidUntil: Date | null };

export function hasAccess(u: Member, now = new Date()): boolean {
  if (u.role !== "parent") return true;
  if (u.plan === "free" || u.plan === "collab") return true;
  return u.plan === "paid" && !!u.paidUntil && u.paidUntil.getTime() + GRACE_DAYS * DAY > now.getTime();
}

/** When a paid membership ends (or ended, during the grace week), if that's within RENEW_NOTICE_DAYS: time to renew. */
export function renewalDue(u: Member, now = new Date()): Date | null {
  if (u.role !== "parent" || u.plan !== "paid" || !u.paidUntil || !hasAccess(u, now)) return null;
  return u.paidUntil.getTime() - now.getTime() < RENEW_NOTICE_DAYS * DAY ? u.paidUntil : null;
}

export type MembershipState = "staff" | "free" | "collab" | "active" | "grace" | "pending" | "rejected" | "expired" | "unpaid";

/** Where an account stands, for /membership. `latest`: its newest payment, if any. */
export function membershipState(u: Member, latest: { status: string } | null, now = new Date()): MembershipState {
  if (u.role !== "parent") return "staff";
  if (u.plan === "free") return "free";
  if (u.plan === "collab") return "collab";
  if (hasAccess(u, now)) return u.paidUntil && u.paidUntil.getTime() <= now.getTime() ? "grace" : "active";
  if (latest?.status === "pending") return "pending";
  if (latest?.status === "rejected") return "rejected";
  return u.paidUntil ? "expired" : "unpaid";
}

/** The last day a paid account can still be used: its month's end plus the grace week. */
export const accessEnds = (paidUntil: Date) => new Date(paidUntil.getTime() + GRACE_DAYS * DAY);

/** `d` plus `n` calendar months; 31 January + 1 month = the last day of February. */
export function addMonths(d: Date, n: number): Date {
  const r = new Date(d.getTime());
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + n);
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, last));
  return r;
}

/**
 * The new end date when a payment is confirmed: a month after the current end while the membership is still open
 * (including the grace week, so it isn't free), else a month from the day the family paid (not the day it was checked).
 */
export function nextPaidUntil(current: Date | null, paidAt: Date): Date {
  const open = current && current.getTime() + GRACE_DAYS * DAY > paidAt.getTime();
  return addMonths(open ? current : paidAt, 1);
}

export type PaymentConfig = {
  feePkr: number;
  card: { url: string } | null;
  bank: { name: string; title: string; iban: string } | null;
  /** The pilot's public free code (pilotCode), or null: no pilot note. */
  pilotCode: string | null;
};

/**
 * What the payment screen may offer, from the server's settings. Collaboration codes are never sent to the browser,
 * except the one pilot code the owner chose to show (pilotCode).
 */
export function paymentConfig(): PaymentConfig {
  const url = (process.env.CARD_PAYMENT_URL || "").trim();
  const iban = (process.env.BANK_IBAN || "").trim();
  const title = (process.env.BANK_ACCOUNT_TITLE || "").trim();
  return {
    feePkr: MONTHLY_FEE_PKR,
    card: /^https:\/\/\S+$/.test(url) ? { url } : null,
    bank: iban && title ? { name: (process.env.BANK_NAME || "").trim(), title, iban } : null,
    pilotCode: pilotCode(),
  };
}

/**
 * The pilot (owner, 2026-12-18): free with one public code, payment only after the pilot. PILOT_CODE is that code;
 * the payment screen shows it ("Free during the pilot: use code …") only while it is also an accepted collaboration
 * code (COLLAB_CODES), so it never offers a code that fails. Unset = no pilot note. Remove it when payments start.
 */
export function pilotCode(): string | null {
  const c = (process.env.PILOT_CODE || "").trim();
  return c && collabCodes().includes(c) ? c : null;
}

export const methodOpen = (c: PaymentConfig, m: unknown): m is PayMethod => (m === "card" && !!c.card) || (m === "bank" && !!c.bank);

/** The receipt or transaction number as typed: 4–60 letters, digits and simple separators. */
export function cleanReference(raw: unknown): string | null {
  const s = String(raw ?? "").replace(/\s+/g, " ").trim();
  return /^[\p{L}\p{N}][\p{L}\p{N} \-/#.:_]{3,59}$/u.test(s) ? s : null;
}

export type PaymentChoice = { kind: "collab"; code: string } | { kind: "pay"; method: PayMethod; reference: string };
export type ChoiceError = "payment_required" | "method_unavailable" | "bad_reference";

/** The family's choice on the payment screen: a collaboration code, or a payment by an open method with its reference. */
export function parsePaymentChoice(body: Record<string, unknown>, c: PaymentConfig): PaymentChoice | { error: ChoiceError } {
  const code = String(body.collabCode ?? "").trim();
  if (code) return { kind: "collab", code };
  if (body.method !== "card" && body.method !== "bank") return { error: "payment_required" };
  if (!methodOpen(c, body.method)) return { error: "method_unavailable" };
  const reference = cleanReference(body.reference);
  return reference ? { kind: "pay", method: body.method, reference } : { error: "bad_reference" };
}

/**
 * The owner's collaboration codes: COLLAB_CODES (comma-separated); 7671 when unset or empty (Render can create a
 * variable empty); "none" turns them off. Partner organisations' family codes (PARTNER_<KEY>_CODES, lib/partners.ts)
 * are accepted too (checkCollabCode), whatever COLLAB_CODES says, and also link the family to that partner.
 */
export function collabCodes(): string[] {
  const raw = (process.env.COLLAB_CODES || "").trim() || "7671";
  return raw.toLowerCase() === "none" ? [] : raw.split(",").map((s) => s.trim()).filter(Boolean);
}

const sha = (s: string) => crypto.createHash("sha256").update(s).digest();
const sameCode = (a: string, b: string) => crypto.timingSafeEqual(sha(a), sha(b));

/**
 * Checks a collaboration code. A short code can be guessed by trying them all, so wrong codes are limited per visitor
 * (10 per 15 minutes; 30 in demo mode, for the tests) and from everyone together (100 an hour). Over a limit, even
 * the right code waits: otherwise the limit wouldn't stop guessing.
 */
export function checkCollabCode(code: string, visitor: string, now = Date.now()): "ok" | "wrong" | "too_many" {
  const perVisitor = process.env.SHOW_DEV_OTP === "true" ? 30 : 10;
  if (limited(`collab:${visitor}`, perVisitor, 15 * 60000, now) || limited("collab:all", 100, 3600000, now)) return "too_many";
  if ([...collabCodes(), ...partnerCodes()].some((c) => sameCode(c, code))) return "ok";
  record(`collab:${visitor}`, now);
  record("collab:all", now);
  return "wrong";
}
