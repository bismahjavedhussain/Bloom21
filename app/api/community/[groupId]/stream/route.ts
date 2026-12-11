import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { publicPost, postInclude } from "@/lib/community";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Server-Sent Events: pushes new posts in a group in real time (DB poll every 1.5s server-side). Signed-in members only. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ groupId: string }> }) {
  if (!(await getSessionUser())) return new Response("Please sign in", { status: 401 });
  const { groupId } = await params;
  let since = new Date(req.nextUrl.searchParams.get("after") || Date.now());
  if (isNaN(since.getTime())) since = new Date();
  const enc = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | null = null;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(enc.encode(`retry: 3000\n\n`));
      timer = setInterval(async () => {
        try {
          const posts = await prisma.post.findMany({ where: { groupId, createdAt: { gt: since }, status: { not: "hidden" } }, orderBy: { createdAt: "asc" }, include: postInclude });
          for (const p of posts) {
            since = p.createdAt;
            controller.enqueue(enc.encode(`data: ${JSON.stringify(publicPost(p))}\n\n`));
          }
          controller.enqueue(enc.encode(`: ping\n\n`));
        } catch {
          if (timer) clearInterval(timer);
          try { controller.close(); } catch { /* closed */ }
        }
      }, 1500);
      req.signal.addEventListener("abort", () => { if (timer) clearInterval(timer); try { controller.close(); } catch { /* closed */ } });
    },
    cancel() { if (timer) clearInterval(timer); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
}
