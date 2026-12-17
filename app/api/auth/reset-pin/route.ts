import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSession, normalizePhone } from "@/lib/auth";
import { PIN_RE } from "@/lib/pin";
import { hasAccess } from "@/lib/membership";
import { clientIp, limited, record } from "@/lib/ratelimit";
import { resetWithCode, resetWithLink } from "@/lib/recovery";
import { restartChatKey } from "@/lib/chatlock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (code: string, error: string, status: number) => NextResponse.json({ code, error }, { status });

/**
 * POST from /reset-pin (lib/recovery.ts), either
 *   {token, newPin}              the link from the email; or
 *   {phone, code, newPin}        the 6-digit code the team read to the family.
 * On success every other phone is signed out and this one is signed in → {ok, member}. Every failure of a kind gets
 * the same answer (bad_link / bad_code), so it never tells whether a number has an account.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const pin = String(body.newPin ?? "").trim();
  if (!PIN_RE.test(pin)) return fail("bad_pin", "Use 4 to 6 digits.", 400);

  const demo = process.env.SHOW_DEV_OTP === "true";
  const ip = clientIp(req);
  if (limited(`reset:${ip}`, demo ? 1000 : 20, 15 * 60000)) return fail("too_many", "Too many tries. Please wait 15 minutes.", 429);
  record(`reset:${ip}`);

  let userId: string | null;
  if (body.token) {
    userId = await resetWithLink(body.token, pin);
    if (!userId) return fail("bad_link", "This link has expired or was already used. Ask for a new one.", 400);
  } else {
    const phone = normalizePhone(String(body.phone || ""));
    if (!phone) return fail("bad_phone", "Enter a valid Pakistani mobile number, e.g. 03001234567", 400);
    const perNumber = `resetcode:${phone}`;
    if (limited(perNumber, demo ? 1000 : 10, 3600_000)) return fail("too_many", "Too many tries. Please wait and try again.", 429);
    record(perNumber);
    userId = await resetWithCode(phone, String(body.code ?? "").replace(/\D/g, ""), pin);
    if (!userId) return fail("bad_code", "That code isn't right, or it has expired.", 400);
  }

  const user = await prisma.user.update({ where: { id: userId }, data: { lastSignInAt: new Date() } });
  // The old chat key can't be opened without the old PIN: past chats are cleared, a new key starts (lib/chatlock.ts).
  await createSession(userId, await restartChatKey(userId, pin));
  return NextResponse.json({ ok: true, member: hasAccess(user) });
}
