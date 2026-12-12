import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { nextPaidUntil } from "@/lib/membership";

export const runtime = "nodejs";

/**
 * POST {action: "confirm" | "reject"}: a registry admin checks a family's payment against the bank or the card
 * partner's dashboard (lib/membership.ts). Health workers can't: payments are the admin's job.
 *   confirm: the account is open for one more month (from the end of the current month, or from the day they paid).
 *   reject:  the family sees "We couldn't confirm your payment" on /membership and can send it again.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getSessionUser();
  if (!admin || admin.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const { action } = await req.json().catch(() => ({}));
  if (action !== "confirm" && action !== "reject") return NextResponse.json({ error: "Unknown action" }, { status: 400 });

  const payment = await prisma.payment.findUnique({ where: { id }, include: { user: { select: { id: true } } } });
  if (!payment) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (payment.status !== "pending") return NextResponse.json({ code: "already_reviewed", error: "Already reviewed" }, { status: 409 });

  const reviewed = { reviewedAt: new Date(), reviewedBy: admin.name || "admin" };
  if (action === "reject") {
    await prisma.payment.update({ where: { id }, data: { status: "rejected", ...reviewed } });
    return NextResponse.json({ ok: true });
  }
  const paidUntil = await prisma.$transaction(async (tx) => {
    // only if still pending: two admins clicking at once can't add two months
    const r = await tx.payment.updateMany({ where: { id, status: "pending" }, data: { status: "confirmed", ...reviewed } });
    if (!r.count) return null;
    const u = await tx.user.findUniqueOrThrow({ where: { id: payment.user.id }, select: { paidUntil: true } });
    const until = nextPaidUntil(u.paidUntil, payment.createdAt);
    await tx.user.update({ where: { id: payment.user.id }, data: { paidUntil: until } });
    return until;
  });
  if (!paidUntil) return NextResponse.json({ code: "already_reviewed", error: "Already reviewed" }, { status: 409 });
  return NextResponse.json({ ok: true, paidUntil });
}
