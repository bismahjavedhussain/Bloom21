import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isTeam, partnerCallbackWhere } from "@/lib/partners";

/** POST: marks a call-back done. Bloom 21's staff: any; a partner's health worker: only its own families' (lib/partners.ts). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user || user.role === "parent") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  if (!isTeam(user.role)) {
    const mine = user.role === "partner_worker" && user.partner
      ? await prisma.callback.count({ where: { AND: [{ id }, await partnerCallbackWhere(user.partner)] } })
      : 0;
    if (!mine) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await prisma.callback.update({ where: { id }, data: { status: "done" } });
  return NextResponse.json({ ok: true });
}
