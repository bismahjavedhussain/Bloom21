import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser, childrenForUser } from "@/lib/auth";

export const runtime = "nodejs";

/** DELETE: remove one heart watch check, for example a film of the wrong child. The child's parents, or whoever made it. */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "signin", code: "signin" }, { status: 401 });
  const { id } = await params;
  const row = await prisma.heartCheck.findUnique({ where: { id }, select: { childId: true, userId: true } });
  const mine = row && (user.role === "parent" || row.userId === user.id) && (await childrenForUser(user)).some((c) => c.id === row.childId);
  if (!mine) return NextResponse.json({ error: "not_found", code: "not_found" }, { status: 404 });
  await prisma.heartCheck.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
