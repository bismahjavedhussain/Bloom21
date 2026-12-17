import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { emailEnabled, sendEmail, type Email } from "@/lib/email";
import { hashPin } from "@/lib/pin";

/**
 * Account recovery and account records (owner, 2026-12-16: "if they forget their PIN they should be able to recover
 * it"). There are still no sign-in codes by SMS or WhatsApp, so a forgotten PIN is reset one of two ways:
 *
 *   1. Email link: a family that added a recovery email (at sign-up or in Settings → Account and security; saved only
 *      after they tap Confirm email on the link's page) asks on /forgot-pin; we email a link that opens /reset-pin for
 *      30 minutes, once.
 *   2. The team: a family without email asks for a call (/forgot-pin → a callback in /admin). Someone on the team
 *      calls the number registered on the account, checks it's them, and makes a 6-digit code in /admin → "Reset a
 *      family's PIN" (valid 24 hours, 5 tries), which the family types on /reset-pin with their number.
 *
 * Either way the new PIN signs out every other phone. Secrets are random, single-use and stored only as SHA-256
 * hashes (a database copy can't reset anyone). Answers never say whether a number has an account, or an email.
 * Every change lands in AccountEvent (Settings → Account activity).
 */

export const RESET_LINK_MINUTES = 30;
export const VERIFY_LINK_HOURS = 24;
export const RESET_CODE_HOURS = 24;
export const RESET_CODE_TRIES = 5;

export type TokenPurpose = "verify_email" | "reset_pin_link" | "reset_pin_code";
export type EventType =
  | "signed_up" | "pin_changed" | "pin_reset_email" | "pin_reset_code" | "reset_code_made"
  | "email_verified" | "email_removed" | "signed_out_others" | "pin_locked";

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const codeHash = (userId: string, code: string) => sha256(`${userId}:${code}`);

/** The public address links in emails point to. Never taken from the request in production (a forged Host header
 * would send reset links to someone else's site): SITE_URL, else the address Render gives the service. */
export function siteUrl(req?: Request): string | null {
  const set = (process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL || "").trim().replace(/\/+$/, "");
  if (set) return set;
  if (process.env.NODE_ENV === "production") return null;
  return req ? new URL(req.url).origin : "http://localhost:3000";
}

export const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[^\s@<>"'.]{2,}$/;
export function cleanEmail(raw: unknown): string | null {
  const e = String(raw ?? "").trim().toLowerCase();
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
}

/** "s•••@gmail.com": enough for the family to recognise, not enough to read off a shoulder. */
export function maskEmail(e: string): string {
  const [name, domain] = e.split("@");
  return `${name.slice(0, 1)}•••@${domain}`;
}
export const maskPhone = (p: string) => `${p.slice(0, 4)}•••${p.slice(-4)}`;

/** Records something that happened to an account. Never fails the action it records. */
export async function logEvent(userId: string, type: EventType, actor?: string | null) {
  try {
    await prisma.accountEvent.create({ data: { userId, type, actor: actor ?? null } });
  } catch (e) {
    console.error("[recovery] could not record the account event:", (e as Error).message);
  }
}

/**
 * A new one-time secret: a 6-digit code (reset_pin_code) or a long random link token. Any older live secret with the
 * same purpose stops working, so only the newest link or code works.
 */
async function issue(userId: string, purpose: TokenPurpose, ms: number, extra: { email?: string; createdBy?: string } = {}) {
  await prisma.accountToken.updateMany({ where: { userId, purpose, usedAt: null }, data: { usedAt: new Date() } });
  for (let i = 0; ; i++) {
    const secret = purpose === "reset_pin_code"
      ? String(crypto.randomInt(0, 1_000_000)).padStart(6, "0")
      : crypto.randomBytes(32).toString("base64url");
    const tokenHash = purpose === "reset_pin_code" ? codeHash(userId, secret) : sha256(secret);
    try {
      await prisma.accountToken.create({ data: { userId, purpose, tokenHash, expiresAt: new Date(Date.now() + ms), ...extra } });
      return secret;
    } catch (e) {
      if (i >= 2) throw e; // a repeated code for the same account (one in a million): draw again
    }
  }
}

/** The live (unused, unexpired) link token with this secret and purpose, with its account; else null. Doesn't use it. */
export async function findLink(secret: unknown, purpose: "verify_email" | "reset_pin_link") {
  const s = String(secret ?? "");
  if (s.length < 20 || s.length > 100) return null;
  const t = await prisma.accountToken.findUnique({ where: { tokenHash: sha256(s) }, include: { user: true } });
  if (!t || t.purpose !== purpose || t.usedAt || t.expiresAt < new Date()) return null;
  return t;
}

/** Uses a token once. False when it was used at the same moment by another request (a double tap). */
async function spendToken(id: string) {
  const r = await prisma.accountToken.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });
  return r.count === 1;
}

/** Sets a new PIN: clears any lock, signs out every phone (the caller signs this one in again), records it. */
export async function setNewPin(userId: string, pin: string, type: "pin_changed" | "pin_reset_email" | "pin_reset_code", keepSession?: string) {
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { pinHash: hashPin(pin), pinFails: 0, pinLockedUntil: null, pinChangedAt: new Date() } }),
    prisma.session.deleteMany({ where: { userId, ...(keepSession ? { token: { not: keepSession } } : {}) } }),
  ]);
  await logEvent(userId, type);
}

// ---------- 1. Email link ----------

/** Emails a link to confirm `email` as the account's recovery email (saved only once confirmed on /verify-email). */
export async function sendVerifyEmail(user: { id: string; name: string | null; phone: string }, email: string, req?: Request) {
  const base = siteUrl(req);
  if (!base || !emailEnabled()) return false;
  const secret = await issue(user.id, "verify_email", VERIFY_LINK_HOURS * 3600_000, { email });
  return sendEmail(verifyEmailMessage(email, `${base}/verify-email?token=${secret}`, user));
}

/**
 * /verify-email opening the link: what it can do, without using it. The family confirms with a button (owner,
 * 2026-12-17), so an email app that opens links to scan them can't confirm for them. "ready": unused and in time;
 * "done": already used, and that address is the account's confirmed email; null: bad, expired, or replaced by a
 * newer link.
 */
export async function checkVerifyLink(secret: unknown): Promise<{ state: "ready" | "done"; email: string } | null> {
  const s = String(secret ?? "");
  if (s.length < 20 || s.length > 100) return null;
  const t = await prisma.accountToken.findUnique({ where: { tokenHash: sha256(s) }, include: { user: true } });
  if (!t || t.purpose !== "verify_email" || !t.email) return null;
  if (t.usedAt) return t.user.email === t.email && t.user.emailVerifiedAt ? { state: "done", email: t.email } : null;
  return t.expiresAt < new Date() ? null : { state: "ready", email: t.email };
}

/**
 * The Confirm email button (/api/auth/verify-email): saves the email as verified. Returns the account and email, or
 * null if the link is bad. A second tap (or another phone) still succeeds while that address is the account's
 * confirmed email.
 */
export async function confirmEmail(secret: unknown) {
  const s = String(secret ?? "");
  if (s.length < 20 || s.length > 100) return null;
  const t = await prisma.accountToken.findUnique({ where: { tokenHash: sha256(s) }, include: { user: true } });
  if (!t || t.purpose !== "verify_email" || !t.email) return null;
  if (t.usedAt) return t.user.email === t.email && t.user.emailVerifiedAt ? { userId: t.userId, email: t.email } : null;
  if (t.expiresAt < new Date() || !(await spendToken(t.id))) return null;
  await prisma.user.update({ where: { id: t.userId }, data: { email: t.email, emailVerifiedAt: new Date() } });
  await logEvent(t.userId, "email_verified");
  return { userId: t.userId, email: t.email };
}

/**
 * /forgot-pin → "Email me a link". Sends the reset link only when the number belongs to a family account with a
 * confirmed email and email is set up. The caller answers the same way whatever happened.
 */
export async function sendResetLink(phone: string, req?: Request) {
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user || user.role !== "parent" || !user.email || !user.emailVerifiedAt) return false;
  const base = siteUrl(req);
  if (!base || !emailEnabled()) return false;
  const secret = await issue(user.id, "reset_pin_link", RESET_LINK_MINUTES * 60_000);
  return sendEmail(resetEmailMessage(user.email, `${base}/reset-pin?token=${secret}`, user));
}

/** /reset-pin with a link: sets the new PIN. Returns the user id, or null if the link is bad, used or expired. */
export async function resetWithLink(secret: unknown, pin: string) {
  const t = await findLink(secret, "reset_pin_link");
  if (!t || t.user.role !== "parent" || !(await spendToken(t.id))) return null;
  await setNewPin(t.userId, pin, "pin_reset_email");
  return t.userId;
}

// ---------- 2. The team ----------

const CALL_REASON = "PIN reset: this family forgot their PIN. Call the number on the account, check it's them, then make a one-time code in Reset a family's PIN.";

/** /forgot-pin → "Ask the team to call me": a callback for a family account (once a day per account). */
export async function requestResetCall(phone: string) {
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user || user.role !== "parent") return false;
  const recent = await prisma.callback.findFirst({
    where: { userId: user.id, status: "open", reason: CALL_REASON, createdAt: { gt: new Date(Date.now() - 86400_000) } },
  });
  if (!recent) await prisma.callback.create({ data: { userId: user.id, phone: user.phone, reason: CALL_REASON, priority: "normal" } });
  return true;
}

/** /admin: a 6-digit code for a family account, shown once to the staff member. Closes that family's reset calls. */
export async function makeResetCode(userId: string, staffName: string) {
  const code = await issue(userId, "reset_pin_code", RESET_CODE_HOURS * 3600_000, { createdBy: staffName });
  await prisma.callback.updateMany({ where: { userId, status: "open", reason: CALL_REASON }, data: { status: "done" } });
  await logEvent(userId, "reset_code_made", staffName);
  return code;
}

/**
 * /reset-pin with a code: number + code + new PIN. Any failure gets the same answer (unknown number, wrong code, no
 * code, expired, too many tries), so it never tells whether a number has an account. Five wrong tries end the code.
 */
export async function resetWithCode(phone: string, code: string, pin: string): Promise<string | null> {
  if (!/^\d{6}$/.test(code)) return null;
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user || user.role !== "parent") return null;
  const t = await prisma.accountToken.findFirst({
    where: { userId: user.id, purpose: "reset_pin_code", usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!t) return null;
  const a = Buffer.from(codeHash(user.id, code)), b = Buffer.from(t.tokenHash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    const tries = t.attempts + 1;
    await prisma.accountToken.update({ where: { id: t.id }, data: { attempts: tries, ...(tries >= RESET_CODE_TRIES ? { usedAt: new Date() } : {}) } });
    return null;
  }
  if (!(await spendToken(t.id))) return null;
  await setNewPin(user.id, pin, "pin_reset_code");
  return user.id;
}

// ---------- The emails (English and Urdu in each: families read either) ----------

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const LTR = (s: string) => `⁦${s}⁩`; // keeps a number's digits in order inside Urdu text

function layout(parts: { en: string[]; ur: string[]; link: string; button: { en: string; ur: string } }): string {
  const p = (t: string) => `<p style="margin:0 0 12px">${t}</p>`;
  const btn = (label: string) =>
    `<p style="margin:16px 0"><a href="${esc(parts.link)}" style="display:inline-block;background:#3f7a52;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:999px">${esc(label)}</a></p>`;
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#fbf7f0;font-family:Arial,Helvetica,sans-serif;color:#22303a;font-size:16px;line-height:1.5">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:24px">
<p style="margin:0 0 16px;font-weight:bold;font-size:18px;color:#3f7a52">Bloom 21</p>
<div lang="en" dir="ltr">${parts.en.map(p).join("")}${btn(parts.button.en)}</div>
<hr style="border:none;border-top:1px solid #e8e0d4;margin:20px 0">
<div lang="ur" dir="rtl" style="text-align:right;font-size:17px;line-height:1.9">${parts.ur.map(p).join("")}${btn(parts.button.ur)}</div>
<p style="margin:20px 0 0;font-size:13px;color:#5d6b75;word-break:break-all" dir="ltr">${esc(parts.link)}</p>
</div></body></html>`;
}

function resetEmailMessage(to: string, link: string, user: { name: string | null; phone: string }): Email {
  const phone = maskPhone(user.phone);
  const hi = user.name ? `Assalam o Alaikum ${user.name},` : "Assalam o Alaikum,";
  const hiUr = user.name ? `السلام علیکم ${user.name}،` : "السلام علیکم،";
  const en = [
    hi,
    `Someone asked to reset the PIN of the Bloom 21 account for ${phone}. To choose a new PIN, open this link within ${RESET_LINK_MINUTES} minutes. It works once.`,
    "If it wasn't you, ignore this email: your PIN stays the same.",
  ];
  const ur = [
    hiUr,
    `کسی نے ${LTR(phone)} کے بلوم 21 اکاؤنٹ کا پن بدلنے کو کہا ہے۔ نیا پن بنانے کے لیے یہ لنک ${RESET_LINK_MINUTES} منٹ کے اندر کھولیں۔ یہ ایک ہی بار کام کرتا ہے۔`,
    "اگر یہ آپ نہیں تھے تو اس ای میل کو نظرانداز کریں: آپ کا پن وہی رہے گا۔",
  ];
  return {
    to,
    subject: "Bloom 21: set a new PIN · نیا پن بنائیں",
    text: [...en, link, "", ...ur, link, "", "Bloom 21"].join("\n\n"),
    html: layout({ en: en.map(esc), ur: ur.map(esc), link, button: { en: "Set a new PIN", ur: "نیا پن بنائیں" } }),
  };
}

function verifyEmailMessage(to: string, link: string, user: { name: string | null; phone: string }): Email {
  const phone = maskPhone(user.phone);
  const hi = user.name ? `Assalam o Alaikum ${user.name},` : "Assalam o Alaikum,";
  const hiUr = user.name ? `السلام علیکم ${user.name}،` : "السلام علیکم،";
  const en = [
    hi,
    `Please confirm that this is your email for the Bloom 21 account of ${phone}. If you ever forget your PIN, we'll send a link here to set a new one. Open this link within ${VERIFY_LINK_HOURS} hours and tap Confirm email.`,
    "If you didn't ask for this, ignore this email.",
  ];
  const ur = [
    hiUr,
    `براہِ کرم تصدیق کریں کہ یہ ${LTR(phone)} کے بلوم 21 اکاؤنٹ کے لیے آپ کی ای میل ہے۔ اگر آپ کبھی اپنا پن بھول جائیں تو ہم نیا پن بنانے کا لنک یہیں بھیجیں گے۔ یہ لنک ${VERIFY_LINK_HOURS} گھنٹے کے اندر کھولیں اور «ای میل کی تصدیق کریں» دبائیں۔`,
    "اگر آپ نے یہ نہیں کہا تو اس ای میل کو نظرانداز کریں۔",
  ];
  return {
    to,
    subject: "Bloom 21: confirm your email · اپنی ای میل کی تصدیق کریں",
    text: [...en, link, "", ...ur, link, "", "Bloom 21"].join("\n\n"),
    html: layout({ en: en.map(esc), ur: ur.map(esc), link, button: { en: "Confirm my email", ur: "ای میل کی تصدیق کریں" } }),
  };
}
