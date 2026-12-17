import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getChatKey, getSessionUser } from "@/lib/auth";
import { getConversation } from "@/lib/conversations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (code: string, error: string, status: number) => NextResponse.json({ error, code }, { status });

/** GET: one of the signed-in person's conversations, every message in order (404 for anyone else's). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in", 401);
  const c = await getConversation(user.id, (await params).id, await getChatKey());
  if (!c) return fail("not_found", "Not found", 404);
  return NextResponse.json({ conversation: c }, { headers: { "Cache-Control": "private, no-store" } });
}

/** DELETE: removes the conversation and all its messages. */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in", 401);
  const { id } = await params;
  const c = await prisma.conversation.findFirst({ where: { id, userId: user.id }, select: { id: true } });
  if (!c) return fail("not_found", "Not found", 404);
  await prisma.conversation.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
