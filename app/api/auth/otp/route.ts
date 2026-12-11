import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { normalizePhone, createSession } from "@/lib/auth";
import { cityInfo } from "@/lib/geo";
import { parseLangs } from "@/lib/i18n";
import { MAX_PIN_FAILS, PIN_LOCK_MINUTES, PIN_RE, hashPin, isDemoFamily, staffPasswordOk, verifyPin } from "@/lib/pin";
import { parseBornMonth } from "@/lib/community-tag";

export const runtime = "nodejs";

const MAX_WRONG_ATTEMPTS = 5; // then the code is burned, which stops guessing a 6-digit code
// Stops SMS spam and guessing with fresh codes. Relaxed only in demo mode (codes are shown on screen there anyway,
// and the demo accounts are used by many people and by the automated tests).
const MAX_CODES_PER_15_MIN = process.env.SHOW_DEV_OTP === "true" ? 30 : 5;
const RELATIONSHIPS = ["mother", "father", "grandparent", "other", "health_worker"];

/** Errors carry a stable `code` so the screen can show them in the family's languages; `error` stays as English. */
const fail = (code: string, error: string, status: number) => NextResponse.json({ code, error }, { status });

/** A wrong PIN or staff password: counted; the 5th in a row locks the account for 30 minutes. */
async function pinFailed(userId: string, fails: number) {
  const n = fails + 1;
  if (n >= MAX_PIN_FAILS) {
    await prisma.user.update({ where: { id: userId }, data: { pinFails: 0, pinLockedUntil: new Date(Date.now() + PIN_LOCK_MINUTES * 60000) } });
    return NextResponse.json({ code: "pin_locked", minutes: PIN_LOCK_MINUTES, error: `Too many wrong tries. Try again in ${PIN_LOCK_MINUTES} minutes.` }, { status: 429 });
  }
  await prisma.user.update({ where: { id: userId }, data: { pinFails: n } });
  return NextResponse.json({ code: "wrong_pin", left: MAX_PIN_FAILS - n, error: "Wrong PIN." }, { status: 401 });
}

/**
 * POST {phone} sends a code (mocked: logged, and returned as devCode in demo mode).
 * POST {phone, code, name?, relationship?, city?, langs?, pin?, newPin?} verifies it and signs in, creating the
 * account if new. After a correct code: {needsPin:true(, staff:true)} asks for the PIN (or the staff password),
 * {needsNewPin:true} asks the family to create one (lib/pin.ts); the code stays valid until all is right.
 *
 * Privacy: Bloom 21 must never reveal whether a number has an account. That would reveal that a family has a
 * child with Down syndrome. So the first step answers identically for every number. If a correct code arrives for
 * a new number without a name, the reply is {needsProfile:true}: no session, code not used up. The screen then
 * asks for the sign-up details and sends the same code again.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const phone = normalizePhone(String(body.phone || ""));
  if (!phone) return fail("bad_phone", "Enter a valid Pakistani mobile number, e.g. 03001234567", 400);

  if (!body.code) {
    const recent = await prisma.otp.count({ where: { phone, createdAt: { gt: new Date(Date.now() - 15 * 60000) } } });
    if (recent >= MAX_CODES_PER_15_MIN) return fail("too_many", "Too many codes requested. Please wait 15 minutes and try again.", 429);
    const code = String(crypto.randomInt(100000, 999999));
    await prisma.otp.create({ data: { phone, code, expiresAt: new Date(Date.now() + 10 * 60000) } });
    // Phone numbers and codes never go into the server's logs in production (anyone with log access could sign in).
    if (process.env.NODE_ENV !== "production") console.log(`[OTP] ${phone}: ${code}`);
    return NextResponse.json({ sent: true, devCode: process.env.SHOW_DEV_OTP === "true" ? code : undefined });
  }

  // Only the newest unused code counts; every wrong guess is recorded against it.
  const otp = await prisma.otp.findFirst({ where: { phone, used: false, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
  if (!otp) return fail("expired", "This code has expired. Please request a new one.", 400);
  if (otp.code !== String(body.code).trim()) {
    const attempts = otp.attempts + 1;
    await prisma.otp.update({ where: { id: otp.id }, data: { attempts, used: attempts >= MAX_WRONG_ATTEMPTS } });
    return attempts >= MAX_WRONG_ATTEMPTS
      ? fail("burned", "Too many wrong codes. Please request a new code.", 429)
      : fail("wrong_code", "Wrong code. Please check and try again.", 400);
  }

  const name = String(body.name || "").replace(/\s+/g, " ").trim().slice(0, 80);
  const relationship = RELATIONSHIPS.includes(body.relationship) ? body.relationship : null;
  const cityRaw = String(body.city || "").trim().slice(0, 60);
  const city = cityRaw ? cityInfo(cityRaw)?.name ?? cityRaw : null;
  const langs = parseLangs(Array.isArray(body.langs) ? body.langs.join(".") : body.langs || body.language);

  // The child's sex and birth month: the family's community tag (lib/community-tag.ts). Not asked of health workers.
  const childSex = body.childSex === "male" || body.childSex === "female" ? body.childSex : null;
  const childBorn = parseBornMonth(body.childBorn);

  let user = await prisma.user.findUnique({ where: { phone } });
  if (!user && !name) return NextResponse.json({ needsProfile: true });
  if (!user && relationship !== "health_worker" && (!childSex || !childBorn)) return fail("child_info", "Please choose your child's sex and birth month.", 400);

  // The PIN or staff password (lib/pin.ts). While codes are shown on screen, this is what protects an account.
  // Asked for after a correct code; until it's right the code stays valid (like needsProfile) and no session is made.
  const pin = String(body.pin ?? "").trim();
  const newPin = String(body.newPin ?? "").trim();
  let setPin: string | null = null;
  if (user?.pinLockedUntil && user.pinLockedUntil > new Date()) {
    const minutes = Math.max(1, Math.ceil((user.pinLockedUntil.getTime() - Date.now()) / 60000));
    return NextResponse.json({ code: "pin_locked", minutes, error: `Too many wrong tries. Try again in ${minutes} minutes.` }, { status: 429 });
  }
  if (user && user.role !== "parent") {
    // Staff: the owner's STAFF_PASSWORD (KDSP staff), never just the on-screen code.
    const ok = staffPasswordOk(pin);
    if (ok === null) return fail("staff_not_set_up", "Staff sign-in isn't set up yet.", 403);
    if (!pin) return NextResponse.json({ needsPin: true, staff: true });
    if (!ok) return pinFailed(user.id, user.pinFails);
  } else if (user && isDemoFamily(phone)) {
    // a shared demo account: no PIN (everyone uses it; demo data only)
  } else if (user?.pinHash) {
    if (!pin) return NextResponse.json({ needsPin: true });
    if (!verifyPin(pin, user.pinHash)) return pinFailed(user.id, user.pinFails);
  } else {
    // A new account, or an older one from before PINs: the family creates their PIN now.
    if (!PIN_RE.test(newPin)) return NextResponse.json({ needsNewPin: true, ...(newPin ? { code: "bad_pin" } : {}) });
    setPin = hashPin(newPin);
  }
  await prisma.otp.update({ where: { id: otp.id }, data: { used: true } });

  const isNew = !user;
  if (!user) {
    const child = relationship === "health_worker" ? {} : { childSex, childBorn };
    user = await prisma.user.create({ data: { phone, name, relationship, city, language: langs ? langs.join(",") : "ur", pinHash: setPin, ...child } });
  } else {
    // Fill only what's missing (never overwrite a name or city the family set before), and remember the latest languages.
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(langs ? { language: langs.join(",") } : {}),
        ...(!user.name && name ? { name } : {}),
        ...(!user.city && city ? { city } : {}),
        ...(!user.relationship && relationship ? { relationship } : {}),
        ...(!user.childSex && childSex ? { childSex } : {}),
        ...(!user.childBorn && childBorn ? { childBorn } : {}),
        ...(setPin ? { pinHash: setPin } : {}),
        ...(user.pinFails || user.pinLockedUntil ? { pinFails: 0, pinLockedUntil: null } : {}),
      },
    });
  }
  // Link any registry entries where this phone is the guardian.
  await prisma.guardian.updateMany({ where: { phone, userId: null }, data: { userId: user.id } });
  await createSession(user.id);
  return NextResponse.json({ ok: true, role: user.role, isNew });
}
