import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser, childrenForUser } from "@/lib/auth";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const task = await prisma.careTask.findUnique({ where: { id: taskId } });
  if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const allowed = await childrenForUser(user);
  if (!allowed.some((c) => c.id === task.childId)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { status } = await req.json().catch(() => ({}));
  const s = status === "done" ? "done" : "pending";
  await prisma.careTask.update({ where: { id: taskId }, data: { status: s, completedAt: s === "done" ? new Date() : null } });
  return NextResponse.json({ ok: true });
}
