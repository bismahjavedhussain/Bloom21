import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAccount } from "@/lib/auth";
import { emailEnabled } from "@/lib/email";
import { isDemoFamily } from "@/lib/pin";
import { limited, record } from "@/lib/ratelimit";
import { cleanEmail, logEvent, maskEmail, sendVerifyEmail } from "@/lib/recovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (code: string, error: string, status: number) => NextResponse.json({ code, error }, { status });

/**
 * The recovery email (Settings → Account and security; lib/recovery.ts). Family accounts only: staff use the staff
 * password, and the shared demo accounts can't have one.
 *   POST {email}  emails a confirmation link; the address is saved only when the family confirms on /verify-email.
 *   DELETE        removes the recovery email.
 */
async function familyAccount() {
  const user = await getAccount();
  if (!user) return { error: fail("signin", "Please sign in", 401) };
  if (user.role !== "parent") return { error: fail("staff", "Staff accounts use the staff password.", 403) };
  if (isDemoFamily(user.phone)) return { error: fail("demo", "The shared demo accounts can't have a recovery email.", 403) };
  return { user };
}

export async function POST(req: NextRequest) {
  const a = await familyAccount();
  if ("error" in a) return a.error;
  if (!emailEnabled()) return fail("email_off", "Email isn't set up on this server yet.", 503);
  const { email: raw } = await req.json().catch(() => ({}));
  const email = cleanEmail(raw);
  if (!email) return fail("bad_email", "Please write a valid email address.", 400);
  const key = `verify-email:${a.user.id}`;
  if (limited(key, process.env.SHOW_DEV_OTP === "true" ? 100 : 5, 3600_000)) return fail("too_many", "Too many tries. Please wait an hour.", 429);
  record(key);
  if (!(await sendVerifyEmail(a.user, email, req))) return fail("send_failed", "We couldn't send the email.", 502);
  return NextResponse.json({ ok: true, sentTo: maskEmail(email) });
}

export async function DELETE() {
  const a = await familyAccount();
  if ("error" in a) return a.error;
  await prisma.$transaction([
    prisma.user.update({ where: { id: a.user.id }, data: { email: null, emailVerifiedAt: null } }),
    // a confirmation link still on its way must not bring the address back
    prisma.accountToken.updateMany({ where: { userId: a.user.id, purpose: { in: ["verify_email", "reset_pin_link"] }, usedAt: null }, data: { usedAt: new Date() } }),
  ]);
  await logEvent(a.user.id, "email_removed");
  return NextResponse.json({ ok: true });
}
