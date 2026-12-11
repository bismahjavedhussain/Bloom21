import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { publicPost, postInclude, REPORT_NOTE } from "@/lib/community";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST { postId }: a member reports a message, for example a voice note the automatic check could not read.
 * The post is flagged and everyone sees a short "reported" note. A moderator then hides or keeps it from the
 * registry dashboard. Reporting the same post again does nothing new.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ groupId: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in to report a message", code: "signin" }, { status: 401 });
  const { groupId } = await params;
  const { postId } = await req.json().catch(() => ({}));
  const post = await prisma.post.findUnique({ where: { id: String(postId || "") } });
  if (!post || post.groupId !== groupId || post.status === "hidden") return NextResponse.json({ error: "Message not found", code: "not_found" }, { status: 404 });
  if (post.userId === user.id) return NextResponse.json({ error: "You can't report your own message", code: "own" }, { status: 400 });

  const alreadyReported = (post.modReason || "").includes("reported by a member");
  const updated = await prisma.post.update({
    where: { id: post.id },
    data: {
      status: "flagged",
      modReason: alreadyReported ? post.modReason : post.modReason ? `${post.modReason}; reported by a member` : "reported by a member",
      modNote: post.modNote ?? JSON.stringify(REPORT_NOTE),
    },
    include: postInclude,
  });
  return NextResponse.json({ ok: true, post: publicPost(updated) });
}
