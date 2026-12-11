import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { normalizePhone, createSession } from "@/lib/auth";
import { cityInfo } from "@/lib/geo";
import { parseLangs } from "@/lib/i18n";

export const runtime = "nodejs";

const MAX_WRONG_ATTEMPTS = 5; // then the code is burned, which stops guessing a 6-digit code
// Stops SMS spam and guessing with fresh codes. Relaxed only in demo mode (codes are shown on screen there anyway,
// and the demo accounts are used by many people and by the automated tests).
const MAX_CODES_PER_15_MIN = process.env.SHOW_DEV_OTP === "true" ? 30 : 5;
const RELATIONSHIPS = ["mother", "father", "grandparent", "other", "health_worker"];

/** Errors carry a stable `code` so the screen can show them in the family's languages; `error` stays as English. */
const fail = (code: string, error: string, status: number) => NextResponse.json({ code, error }, { status });

/**
 * POST {phone} sends a code (mocked: logged, and returned as devCode in demo mode).
 * POST {phone, code, name?, relationship?, city?, langs?} verifies it and signs in, creating the account if new.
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
    console.log(`[OTP] ${phone}: ${code}`); // replace with an SMS gateway in production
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

  let user = await prisma.user.findUnique({ where: { phone } });
  if (!user && !name) return NextResponse.json({ needsProfile: true });
  await prisma.otp.update({ where: { id: otp.id }, data: { used: true } });

  const isNew = !user;
  if (!user) {
    user = await prisma.user.create({ data: { phone, name, relationship, city, language: langs ? langs.join(",") : "ur" } });
  } else {
    // Fill only what's missing (never overwrite a name or city the family set before), and remember the latest languages.
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(langs ? { language: langs.join(",") } : {}),
        ...(!user.name && name ? { name } : {}),
        ...(!user.city && city ? { city } : {}),
        ...(!user.relationship && relationship ? { relationship } : {}),
      },
    });
  }
  // Link any registry entries where this phone is the guardian.
  await prisma.guardian.updateMany({ where: { phone, userId: null }, data: { userId: user.id } });
  await createSession(user.id);
  return NextResponse.json({ ok: true, role: user.role, isNew });
}
