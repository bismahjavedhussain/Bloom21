import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { moderate, noteJSON } from "@/lib/moderation";
import { publicPost, postInclude, sniffAudio, VOICE_LIMITS } from "@/lib/community";
import { wakeGroup } from "@/lib/community-feed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST multipart/form-data { audio: Blob, durationSec: number, transcript?: string }
 * Stores a WhatsApp-style voice note. When the browser produced a live transcript, it goes through the same
 * moderation as a text post:
 *   - abuse: not posted;
 *   - harmful advice: safety note;
 *   - emergency: 1122 note;
 *   - phone numbers and CNIC numbers: masked.
 * With no transcript (phones, browsers without speech recognition) the note is posted as "not checked" and
 * members can report it for a moderator to review.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in to send a voice message", code: "signin" }, { status: 401 });
  if (!user.communityRulesAt) return NextResponse.json({ error: "Please agree to the community rules first", code: "rules" }, { status: 403 });
  if (Number(req.headers.get("content-length") || 0) > VOICE_LIMITS.maxBytes + 64 * 1024) {
    return NextResponse.json({ error: "This voice message is too long. Please keep it under 2 minutes.", code: "too_long" }, { status: 413 });
  }
  const group = await prisma.group.findUnique({ where: { id: groupId } });
  if (!group) return NextResponse.json({ error: "Group not found", code: "no_group" }, { status: 404 });

  const recent = await prisma.voiceClip.count({ where: { createdAt: { gt: new Date(Date.now() - 10 * 60000) }, post: { userId: user.id } } });
  if (recent >= VOICE_LIMITS.perTenMinutes) {
    return NextResponse.json({ error: "You have sent many voice messages in a short time. Please wait a few minutes.", code: "too_many" }, { status: 429 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("audio");
  if (!form || !(file instanceof Blob)) return NextResponse.json({ error: "No recording was received. Please try again.", code: "no_audio" }, { status: 400 });
  if (file.size > VOICE_LIMITS.maxBytes) return NextResponse.json({ error: "This voice message is too long. Please keep it under 2 minutes.", code: "too_long" }, { status: 413 });
  if (file.size < VOICE_LIMITS.minBytes) return NextResponse.json({ error: "The recording was empty. Please try again.", code: "empty_audio" }, { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffAudio(bytes);
  if (!mime) return NextResponse.json({ error: "This is not a supported audio recording.", code: "bad_audio" }, { status: 400 });
  const durationSec = Number(form.get("durationSec"));
  if (!Number.isFinite(durationSec) || durationSec < VOICE_LIMITS.minSec || durationSec > VOICE_LIMITS.maxSec) {
    return NextResponse.json({ error: "The recording length is not valid. Please record again.", code: "bad_length" }, { status: 400 });
  }
  const transcript = String(form.get("transcript") || "").replace(/\s+/g, " ").trim().slice(0, 1500);

  let status = "visible", reason: string | null = null, modNote: string | null = null, content = "";
  if (transcript) {
    const mod = await moderate(transcript);
    // Abusive notes are not stored at all.
    if (mod.status === "hidden") return NextResponse.json({ post: null, moderation: { status: "hidden", reason: mod.reason } });
    status = mod.status; reason = mod.reason; content = mod.maskedContent;
    modNote = noteJSON(mod.note);
  }

  const post = await prisma.post.create({
    data: {
      groupId, userId: user.id, authorName: user.name || "Parent", content, status, modReason: reason, modNote,
      voice: { create: { mime, bytes, sizeBytes: bytes.length, durationSec: Math.round(durationSec * 10) / 10, transcribed: !!transcript } },
    },
    include: postInclude,
  });
  wakeGroup(groupId); // readers with the group open get it now
  return NextResponse.json({ post: publicPost(post), moderation: { status, reason } });
}
