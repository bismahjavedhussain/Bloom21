import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { moderate, noteJSON } from "@/lib/moderation";
import { publicPost, postInclude } from "@/lib/community";
import { wakeGroup } from "@/lib/community-feed";
import { blockedIds, notBlocked } from "@/lib/blocks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET ?after=ISO -> posts (polling fallback). POST {content} -> moderated post.
 * Reading needs an account too: a family's messages say their child has Down syndrome, so they are not public.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ groupId: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in", code: "signin" }, { status: 401 });
  const { groupId } = await params;
  const hide = notBlocked(await blockedIds(user.id)); // members this reader blocked (lib/blocks.ts)
  const after = req.nextUrl.searchParams.get("after");
  const afterDate = after ? new Date(after) : null;
  if (afterDate && isNaN(afterDate.getTime())) return NextResponse.json({ error: "Bad date", code: "bad_after" }, { status: 400 });
  // With ?after= return the next messages in order; without it, the LATEST 200 (oldest → newest).
  const posts = afterDate
    ? await prisma.post.findMany({ where: { groupId, status: { not: "hidden" }, createdAt: { gt: afterDate }, ...hide }, orderBy: { createdAt: "asc" }, take: 200, include: postInclude })
    : (await prisma.post.findMany({ where: { groupId, status: { not: "hidden" }, ...hide }, orderBy: { createdAt: "desc" }, take: 200, include: postInclude })).reverse();
  return NextResponse.json(posts.map(publicPost));
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in to post", code: "signin" }, { status: 401 });
  // Google Play's user-generated content policy: the rules are agreed to before a first post (/api/community/rules)
  if (!user.communityRulesAt) return NextResponse.json({ error: "Please agree to the community rules first", code: "rules" }, { status: 403 });
  const { content } = await req.json().catch(() => ({}));
  const text = String(content || "").trim().slice(0, 1500);
  if (!text) return NextResponse.json({ error: "Empty", code: "empty" }, { status: 400 });
  const group = await prisma.group.findUnique({ where: { id: groupId } });
  if (!group) return NextResponse.json({ error: "Group not found", code: "no_group" }, { status: 404 });
  const mod = await moderate(text);
  const post = await prisma.post.create({
    data: {
      groupId, userId: user.id, authorName: user.name || "Parent", content: mod.maskedContent, status: mod.status,
      modReason: mod.reason, modNote: noteJSON(mod.note),
    },
    include: postInclude,
  });
  wakeGroup(groupId); // readers with the group open get it now
  return NextResponse.json({ post: publicPost(post), moderation: { status: mod.status, reason: mod.reason } });
}
