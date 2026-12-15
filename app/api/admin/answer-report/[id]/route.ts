import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A registry admin marks a reported Sage answer as dealt with (/admin, "Reported answers"). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const r = await prisma.answerReport.updateMany({ where: { id, status: "open" }, data: { status: "done", reviewedAt: new Date(), reviewedBy: user.name || user.phone } });
  return NextResponse.json({ ok: true, updated: r.count });
}
