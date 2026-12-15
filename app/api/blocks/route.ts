import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Community blocking (lib/blocks.ts). POST { userId } blocks a member; DELETE { userId } unblocks.
 * Members only. Blocking again, or unblocking someone not blocked, is not an error.
 */
async function target(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return { error: NextResponse.json({ error: "Please sign in", code: "signin" }, { status: 401 }) };
  const { userId } = await req.json().catch(() => ({}));
  const id = typeof userId === "string" ? userId.slice(0, 64) : "";
  if (!id) return { error: NextResponse.json({ error: "Who?", code: "not_found" }, { status: 400 }) };
  if (id === user.id) return { error: NextResponse.json({ error: "You can't block yourself", code: "own" }, { status: 400 }) };
  return { user, id };
}

export async function POST(req: NextRequest) {
  const t = await target(req);
  if ("error" in t) return t.error;
  const other = await prisma.user.findUnique({ where: { id: t.id }, select: { id: true } });
  if (!other) return NextResponse.json({ error: "Member not found", code: "not_found" }, { status: 404 });
  await prisma.block.upsert({
    where: { blockerId_blockedId: { blockerId: t.user.id, blockedId: t.id } },
    create: { blockerId: t.user.id, blockedId: t.id },
    update: {},
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const t = await target(req);
  if ("error" in t) return t.error;
  await prisma.block.deleteMany({ where: { blockerId: t.user.id, blockedId: t.id } });
  return NextResponse.json({ ok: true });
}
