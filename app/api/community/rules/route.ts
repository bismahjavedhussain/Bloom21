import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST: the member agrees to the community rules (components/community/CommunityRules.tsx). Needed once, before a
 * first post or voice note (Google Play's user-generated content policy); the post routes refuse with code "rules"
 * until then. Agreeing again keeps the first date.
 */
export async function POST() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in", code: "signin" }, { status: 401 });
  if (!user.communityRulesAt) await prisma.user.update({ where: { id: user.id }, data: { communityRulesAt: new Date() } });
  return NextResponse.json({ ok: true });
}
