import crypto from "node:crypto";
import { partnerPassword } from "@/lib/partners";

/**
 * Sign-in PIN and staff password (2026-12-11). Since 2026-12-12 there are no sign-in codes at all (user: nothing by
 * text message or WhatsApp): the mobile number and this PIN are the whole sign-in (app/api/auth/signin). So:
 *   - families choose a 4–6 digit PIN when they create their account (/join step 2), and give it on every new phone;
 *   - staff (any role but "parent") give a password set by the owner in the server's environment: health workers
 *     STAFF_PASSWORD; admins ADMIN_PASSWORD when it is set, else STAFF_PASSWORD too. Without one, they can't sign in.
 *     Who is staff comes from ADMIN_PHONES / HEALTH_WORKER_PHONES (lib/staff.ts);
 *   - 5 wrong in a row lock the account for 30 minutes (a 4-digit PIN can't be guessed by trying them all);
 *   - the two shared demo family accounts skip the PIN in demo mode (everyone uses them; they hold demo data only).
 * Only a scrypt hash of a PIN is stored.
 */
export const PIN_RE = /^\d{4,6}$/;
export const MAX_PIN_FAILS = 5;
export const PIN_LOCK_MINUTES = 30;
const DEMO_FAMILIES = ["03002222222", "03003333333"]; // Ayesha, Fatima (scripts/seed.ts)

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pin, salt, 32);
  return `s1$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  const [v, s, h] = stored.split("$");
  if (v !== "s1" || !s || !h) return false;
  const want = Buffer.from(h, "base64");
  const got = crypto.scryptSync(pin, Buffer.from(s, "base64"), want.length);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

/**
 * Whether `given` is the password for a staff account with this `role`; null = not set up (no password of at least 8
 * characters). Admins use ADMIN_PASSWORD when it is set (even a too-short one: then they can't sign in, rather than
 * quietly falling back), else STAFF_PASSWORD. Keep the two different on a real service: every health worker knows
 * STAFF_PASSWORD, and an admin account also sees payments and moderation. A partner's health worker uses only its
 * partner's password (PARTNER_<KEY>_PASSWORD, lib/partners.ts), never STAFF_PASSWORD.
 */
export function staffPasswordOk(given: string, role: string, partner?: string | null): boolean | null {
  const admin = process.env.ADMIN_PASSWORD?.trim();
  const want = role === "partner_worker" ? partnerPassword(partner) : role === "admin" && admin ? admin : process.env.STAFF_PASSWORD?.trim();
  if (!want || want.length < 8) return null;
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

/** The shared demo family accounts, in demo mode only: no PIN (see above). */
export const isDemoFamily = (phone: string) => process.env.SHOW_DEV_OTP === "true" && DEMO_FAMILIES.includes(phone);
