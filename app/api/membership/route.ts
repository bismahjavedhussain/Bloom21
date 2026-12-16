import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAccount } from "@/lib/auth";
import { checkCollabCode, MONTHLY_FEE_PKR, parsePaymentChoice, paymentConfig } from "@/lib/membership";
import { clientIp, limited, record } from "@/lib/ratelimit";
import { partnerOfCode } from "@/lib/partners";

export const runtime = "nodejs";
const fail = (code: string, error: string, status: number) => NextResponse.json({ code, error }, { status });

/**
 * POST from /membership, for the signed-in account (with or without access; lib/membership.ts):
 *   {collabCode}          → the account becomes free ("collab") with a correct code → {ok, plan:"collab"}
 *   {method, reference}   → a payment for one month, waiting for an admin to confirm it → {ok, status:"pending"}.
 *                           A payment already waiting is updated instead (e.g. a mistyped transaction number).
 * Staff and free accounts have nothing to pay.
 */
export async function POST(req: NextRequest) {
  const user = await getAccount();
  if (!user) return fail("signed_out", "Please sign in", 401);
  if (user.role !== "parent" || user.plan === "free" || user.plan === "collab") return fail("no_payment_needed", "This account doesn't need a payment.", 400);
  if (limited(`pay:${user.id}`, 20, 3600000)) return fail("too_many", "Too many tries. Please wait a while.", 429);
  record(`pay:${user.id}`);

  const body = await req.json().catch(() => ({}));
  const choice = parsePaymentChoice(body, paymentConfig());
  if ("error" in choice) return fail(choice.error, choice.error === "bad_reference" ? "Write the receipt or transaction number." : "Choose how to pay.", 400);

  if (choice.kind === "collab") {
    const c = checkCollabCode(choice.code, clientIp(req));
    if (c === "too_many") return fail("too_many", "Too many wrong codes. Please wait 15 minutes.", 429);
    if (c === "wrong") return fail("bad_collab", "That collaboration code isn't right.", 400);
    const partner = partnerOfCode(choice.code); // a partner organisation's code also links the family to it
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { plan: "collab", ...(partner ? { partner } : {}) } }),
      // a payment still waiting is no longer needed
      prisma.payment.updateMany({ where: { userId: user.id, status: "pending" }, data: { status: "rejected", reviewedAt: new Date(), reviewedBy: "collaboration code" } }),
    ]);
    return NextResponse.json({ ok: true, plan: "collab" });
  }

  const waiting = await prisma.payment.findFirst({ where: { userId: user.id, status: "pending" }, orderBy: { createdAt: "desc" } });
  const data = { method: choice.method, reference: choice.reference, amountPkr: MONTHLY_FEE_PKR };
  if (waiting) await prisma.payment.update({ where: { id: waiting.id }, data });
  else await prisma.payment.create({ data: { ...data, userId: user.id } });
  return NextResponse.json({ ok: true, status: "pending" });
}
