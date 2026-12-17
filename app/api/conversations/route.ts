import { NextResponse } from "next/server";
import { getChatKey, getSessionUser } from "@/lib/auth";
import { listConversations } from "@/lib/conversations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET: the signed-in person's Sage conversations, the most recently used first. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in", code: "signin" }, { status: 401 });
  return NextResponse.json({ conversations: await listConversations(user.id, await getChatKey()) }, { headers: { "Cache-Control": "private, no-store" } });
}
