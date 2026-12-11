import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET: streams a voice note to signed-in members only (a voice is personal; group messages are members-only too).
 * Supports Range requests, which Safari/iOS needs to play audio. Notes hidden by a moderator are not served.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ groupId: string; clipId: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in to listen" }, { status: 401 });
  const { groupId, clipId } = await params;
  const clip = await prisma.voiceClip.findUnique({ where: { id: clipId }, include: { post: { select: { groupId: true, status: true } } } });
  if (!clip || clip.post.groupId !== groupId || clip.post.status === "hidden") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const data = clip.bytes;
  const total = data.length;
  const ext = clip.mime === "audio/mp4" ? "m4a" : clip.mime === "audio/ogg" ? "ogg" : "webm";
  const headers: Record<string, string> = {
    "Content-Type": clip.mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `inline; filename="voice-note.${ext}"`,
  };

  const range = req.headers.get("range");
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    let start = -1, end = -1;
    if (m && (m[1] !== "" || m[2] !== "")) {
      if (m[1] === "") { start = Math.max(0, total - Number(m[2])); end = total - 1; } // suffix range: the last N bytes
      else { start = Number(m[1]); end = m[2] === "" ? total - 1 : Math.min(Number(m[2]), total - 1); }
    }
    if (start < 0 || start > end || start >= total) {
      return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${total}` } });
    }
    const chunk = new Uint8Array(data.subarray(start, end + 1));
    return new Response(chunk, { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${total}`, "Content-Length": String(chunk.length) } });
  }
  return new Response(new Uint8Array(data), { status: 200, headers: { ...headers, "Content-Length": String(total) } });
}
