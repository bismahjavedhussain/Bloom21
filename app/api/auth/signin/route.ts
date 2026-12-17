import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { normalizePhone, createSession } from "@/lib/auth";
import { parseLangs } from "@/lib/i18n";
import { MAX_PIN_FAILS, PIN_LOCK_MINUTES, PIN_RE, hashPin, isDemoFamily, staffPasswordOk, verifyPin } from "@/lib/pin";
import { hasAccess } from "@/lib/membership";
import { clear, clientIp, count, limited, record } from "@/lib/ratelimit";
import { logEvent } from "@/lib/recovery";
import { openChatKey } from "@/lib/chatlock";

export const runtime = "nodejs";

const fail = (code: string, error: string, status: number, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ code, error, ...extra }, { status });
const WRONG = () => fail("wrong_login", "That number and PIN don't match an account.", 401);
const LOCKED = (minutes: number) => fail("pin_locked", `Too many wrong tries. Try again in ${minutes} minutes.`, 429, { minutes });
const LOCK_MS = PIN_LOCK_MINUTES * 60000;

/**
 * POST {phone, pin, langs?}: signs in with the mobile number and the PIN (families) or the staff password (staff
 * accounts: STAFF_PASSWORD, or ADMIN_PASSWORD for admins when set; lib/pin.ts staffPasswordOk).
 * There are no sign-in codes any more (user, 2026-12-12: no codes by text message or WhatsApp).
 *
 * Privacy: Bloom 21 must never reveal whether a number has an account (that would reveal a child with Down
 * syndrome). A wrong PIN and an unknown number get the same answer, and an unknown number "locks" after five tries
 * just like a real account. The shared demo family accounts (demo mode only) need no PIN. An older account that never
 * chose a PIN (or had it reset with scripts/reset-pin.ts) takes the PIN given now as its PIN.
 * Signed in without a membership (lib/membership.ts), the family gets a session but is sent to /membership.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const phone = normalizePhone(String(body.phone || ""));
  if (!phone) return fail("bad_phone", "Enter a valid Pakistani mobile number, e.g. 03001234567", 400);
  const pin = String(body.pin ?? "").trim().slice(0, 200);

  const ip = clientIp(req);
  const perVisitor = process.env.SHOW_DEV_OTP === "true" ? 1000 : 30; // demo mode: the whole test suite runs from one PC
  if (limited(`signin:${ip}`, perVisitor, 15 * 60000)) return fail("too_many", "Too many tries. Please wait 15 minutes.", 429);
  record(`signin:${ip}`);

  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    // the same five-tries lock as a real account, kept in memory
    const key = `nouser:${phone}`;
    if (count(key, LOCK_MS) >= MAX_PIN_FAILS) return LOCKED(PIN_LOCK_MINUTES);
    record(key);
    return count(key, LOCK_MS) >= MAX_PIN_FAILS ? LOCKED(PIN_LOCK_MINUTES) : WRONG();
  }
  if (user.pinLockedUntil && user.pinLockedUntil > new Date()) {
    return LOCKED(Math.max(1, Math.ceil((user.pinLockedUntil.getTime() - Date.now()) / 60000)));
  }

  let setPin: string | null = null;
  let ok: boolean;
  if (user.role !== "parent") {
    const staff = staffPasswordOk(pin, user.role, user.partner);
    if (staff === null) return fail("staff_not_set_up", "Staff sign-in isn't set up yet.", 403);
    ok = staff;
  } else if (isDemoFamily(phone)) {
    ok = true; // a shared demo account: everyone uses it, demo data only
  } else if (user.pinHash) {
    ok = PIN_RE.test(pin) && verifyPin(pin, user.pinHash);
  } else {
    // no PIN yet (an older account, or one reset by the team): this PIN becomes theirs. Anything else is "wrong",
    // like everywhere else, so the answer never tells that this account has no PIN.
    ok = PIN_RE.test(pin);
    if (ok) setPin = hashPin(pin);
  }
  if (!ok) {
    const n = user.pinFails + 1;
    if (n >= MAX_PIN_FAILS) {
      await prisma.user.update({ where: { id: user.id }, data: { pinFails: 0, pinLockedUntil: new Date(Date.now() + LOCK_MS) } });
      await logEvent(user.id, "pin_locked"); // the family sees it in Settings → Account activity
      return LOCKED(PIN_LOCK_MINUTES);
    }
    await prisma.user.update({ where: { id: user.id }, data: { pinFails: n } });
    return WRONG();
  }

  const langs = parseLangs(Array.isArray(body.langs) ? body.langs.join(".") : body.langs);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      lastSignInAt: new Date(),
      ...(langs ? { language: langs.join(",") } : {}),
      ...(setPin ? { pinHash: setPin, pinChangedAt: new Date() } : {}),
      ...(user.pinFails || user.pinLockedUntil ? { pinFails: 0, pinLockedUntil: null } : {}),
    },
  });
  clear(`nouser:${phone}`);
  // Link any registry entries where this phone is the guardian.
  await prisma.guardian.updateMany({ where: { phone, userId: null }, data: { userId: user.id } });
  // The PIN (staff: password) just checked opens the account's chat key; this phone then keeps it (lib/chatkey.ts).
  await createSession(user.id, await openChatKey(user, pin));
  return NextResponse.json({ ok: true, role: user.role, member: hasAccess(user) });
}
