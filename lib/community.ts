/** Shared community helpers: the public post shape (used by the page, GET, POST and the live stream) and voice-note rules. */
import { MOD_NOTES, noteMsg } from "@/lib/moderation-notes";
import { communityTag, type TagUser } from "@/lib/community-tag";

/** Prisma `include` that adds voice-note metadata to a post, never the audio bytes. */
export const voiceMeta = { voice: { select: { id: true, durationSec: true, transcribed: true } } } as const;

/**
 * Everything a post shows: voice-note metadata and what its author's community tag is made of (lib/community-tag.ts;
 * publicPost turns it into the tag, so the birth month itself never leaves the server).
 */
export const postInclude = {
  ...voiceMeta,
  user: {
    select: {
      role: true, relationship: true, childSex: true, childBorn: true,
      guardianOf: { select: { relationship: true, child: { select: { dateOfBirth: true, sex: true } } }, orderBy: { createdAt: "asc" }, take: 1 },
    },
  },
} as const;

type PostRow = {
  id: string; authorName: string; content: string; status: string; modNote: string | null; createdAt: Date; isBot: boolean; userId: string | null;
  voice?: { id: string; durationSec: number; transcribed: boolean } | null;
  user?: TagUser | null;
};

export type PublicPost = ReturnType<typeof publicPost>;

export function publicPost(p: PostRow) {
  const hidden = p.status === "hidden";
  let note: { code?: string; en: string; roman: string; ur: string } | null = null;
  if (p.modNote) { try { note = noteMsg(JSON.parse(p.modNote)); } catch { note = null; } }
  return {
    id: p.id, authorName: p.authorName, content: hidden ? "" : p.content, status: p.status, note,
    createdAt: p.createdAt.toISOString(), isBot: p.isBot, userId: p.userId,
    voice: p.voice && !hidden ? { id: p.voice.id, durationSec: p.voice.durationSec, transcribed: p.voice.transcribed } : null,
    // "Mother · Boy, 7 years": relationship, sex and a rough age only (see lib/community-tag.ts)
    tag: p.isBot ? null : communityTag(p.user),
  };
}

export const VOICE_LIMITS = {
  maxBytes: 3_000_000, // about 2 minutes even when a browser ignores the 32 kbps bitrate hint
  minBytes: 1_000,
  maxSec: 125, // the recorder stops at 120 s; a little slack for timing
  minSec: 0.8,
  perTenMinutes: 10, // flood guard per user
} as const;

/** Identify the container from the file's first bytes. The browser's declared type is not trusted. */
export function sniffAudio(b: Uint8Array): "audio/webm" | "audio/ogg" | "audio/mp4" | null {
  if (b.length < 12) return null;
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "audio/webm"; // EBML (WebM / Matroska)
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return "audio/ogg"; // "OggS"
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return "audio/mp4"; // "ftyp" (Safari / iOS)
  return null;
}

/** Note shown to everyone when a member reports a message. `kind` lets a moderator's "keep" remove it again. */
export const REPORT_NOTE = { code: "report", kind: "report", ...MOD_NOTES.report };

/** True for the "reported" note (current or legacy), which a moderator's "keep" removes. */
export function isReportNote(json: string | null) {
  if (!json) return false;
  try { const n = JSON.parse(json); return n.kind === "report" || n.code === "report"; } catch { return false; }
}
