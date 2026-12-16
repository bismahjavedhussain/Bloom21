import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isReportNote } from "@/lib/community";
import { isTeam } from "@/lib/partners";

export const runtime = "nodejs";

/**
 * POST { action: "hide" | "keep" }: a moderator (Bloom 21's health workers and admins; never a partner organisation's
 * health worker: the community is everyone's) reviews a flagged or reported community message.
 *   hide: hidden from everyone, and a voice note's audio is no longer served. The row is kept for audit.
 *   keep: visible again. A "reported" note is removed, but an automatic safety note (e.g. about honey) stays.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user || !isTeam(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const { action } = await req.json().catch(() => ({}));
  if (action !== "hide" && action !== "keep") return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  const post = await prisma.post.findUnique({ where: { id } });
  if (!post) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const reviewed = `reviewed by ${user.name || user.role}: ${action === "hide" ? "hidden" : "kept"}`;
  if (action === "hide") {
    await prisma.post.update({ where: { id }, data: { status: "hidden", modReason: [post.modReason, reviewed].filter(Boolean).join("; ") } });
  } else {
    const note = isReportNote(post.modNote) ? null : post.modNote;
    await prisma.post.update({ where: { id }, data: { status: "visible", modNote: note, modReason: [post.modReason, reviewed].filter(Boolean).join("; ") } });
  }
  return NextResponse.json({ ok: true });
}
