import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { publicPost, postInclude } from "@/lib/community";
import { subscribe } from "@/lib/community-feed";
import { blockedIds, notBlocked } from "@/lib/blocks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-Sent Events: pushes new posts in a group as they arrive. Signed-in members only.
 * ?after=ISO: first sends what this screen missed since then (once), then the group's shared live feed
 * (lib/community-feed.ts: one database check per group, however many people have it open).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ groupId: string }> }) {
  const user = await getSessionUser();
  if (!user) return new Response("Please sign in", { status: 401 });
  const { groupId } = await params;
  // Members this reader blocked (lib/blocks.ts), as they were when the stream opened; a block made later is
  // filtered on the screen too.
  const blocked = await blockedIds(user.id);
  let since = new Date(req.nextUrl.searchParams.get("after") || Date.now());
  if (isNaN(since.getTime())) since = new Date();
  const enc = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const write = (s: string) => {
        if (closed) return;
        try { controller.enqueue(enc.encode(s)); } catch { stop(); }
      };
      const send = (p: ReturnType<typeof publicPost>) => { if (!p.userId || !blocked.includes(p.userId)) write(`data: ${JSON.stringify(p)}\n\n`); };
      write(`retry: 3000\n\n`);
      // Join the live feed first, then catch up, so nothing falls between the two (a post sent twice is fine: the
      // screen merges by id).
      const unsubscribe = subscribe(groupId, send);
      const ping = setInterval(() => write(`: ping\n\n`), 15000);
      stop = () => {
        if (closed) return;
        closed = true;
        clearInterval(ping);
        unsubscribe();
        try { controller.close(); } catch { /* already closed */ }
      };
      req.signal.addEventListener("abort", () => stop());
      void prisma.post
        .findMany({ where: { groupId, createdAt: { gt: since }, status: { not: "hidden" }, ...notBlocked(blocked) }, orderBy: { createdAt: "desc" }, take: 200, include: postInclude })
        .then((missed) => { for (const p of missed.reverse()) send(publicPost(p)); })
        .catch((e) => console.error("[community stream]", (e as Error).message));
    },
    cancel() { stop(); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
}
