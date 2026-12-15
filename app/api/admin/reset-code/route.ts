import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser, normalizePhone } from "@/lib/auth";
import { makeResetCode, RESET_CODE_HOURS } from "@/lib/recovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (code: string, error: string, status: number) => NextResponse.json({ code, error }, { status });

/**
 * /admin → "Reset a family's PIN" (registry admins only: a code lets someone into a family's account).
 *   POST {phone, action:"find"}  → the family's name, whether they have a confirmed recovery email, an open request;
 *   POST {phone, action:"make"}  → a one-time 6-digit code (lib/recovery.ts), shown once, valid RESET_CODE_HOURS.
 * The staff member must have called the number on the account and checked it's them first (the screen says so).
 * Each code is recorded on the account (AccountEvent reset_code_made, with the staff member's name).
 */
export async function POST(req: NextRequest) {
  const staff = await getSessionUser();
  if (!staff || staff.role !== "admin") return fail("forbidden", "Admins only", 403);
  const body = await req.json().catch(() => ({}));
  const phone = normalizePhone(String(body.phone || ""));
  if (!phone) return fail("bad_phone", "Enter a valid Pakistani mobile number", 400);
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user || user.role !== "parent") return fail("not_found", "No family account has this number.", 404);

  if (body.action === "make") {
    const code = await makeResetCode(user.id, staff.name || staff.phone);
    return NextResponse.json({ ok: true, name: user.name || user.phone, code, hours: RESET_CODE_HOURS });
  }
  const openRequest = await prisma.callback.count({ where: { userId: user.id, status: "open", reason: { startsWith: "PIN reset" } } });
  return NextResponse.json({ ok: true, name: user.name || user.phone, hasEmail: !!user.emailVerifiedAt, openRequest: openRequest > 0 });
}
