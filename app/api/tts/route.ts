import { NextRequest } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-side text-to-speech using Microsoft Edge's free neural voices (ur-PK-UzmaNeural for Urdu).
 * Used because most phones/PCs have no Urdu voice installed; the client falls back to the
 * browser's speechSynthesis if this returns an error.
 *
 * The Edge Urdu voice is fragile: it silently drops the stream on some punctuation (tested:
 * ۔ ، : ; quotes, emoji variation selectors) and on some sentences without a final stop.
 * So we (1) whitelist characters, (2) synthesize sentence by sentence, each ending with ".",
 * (3) accept a sentence only when the service signals completion ("end"), and
 * (4) retry a failed sentence once with all punctuation removed.
 */
const VOICES: Record<string, string> = { ur: "ur-PK-UzmaNeural", roman: "ur-PK-UzmaNeural", en: "en-IN-NeerjaNeural" };

function cleanForTTS(text: string) {
  return text
    .replace(/\[\d+\]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[︀-️​-‏‪-‮⁦-⁩]/g, "") // variation selectors, bidi/zero-width marks
    .replace(/۔/g, ".")
    .replace(/[،؛:;]/g, ",")
    .replace(/؟/g, "?")
    .replace(/\n+/g, ". ")
    .replace(/[^\p{L}\p{M}\p{N}\s.,?!()\-/]/gu, " ")
    .replace(/\s*([.,?!])(\s*[.,?!])+/g, "$1")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 3000);
}

function sentences(text: string): string[] {
  const parts = text.split(/(?<=[.?!])\s+/).map((s) => s.replace(/^[\s.,?!-]+/, "").trim()).filter((s) => /[\p{L}\p{N}]/u.test(s));
  // Merge very short pieces so we don't make dozens of requests.
  const out: string[] = [];
  for (const p of parts) {
    const withStop = /[.?!]$/.test(p) ? p : p + ".";
    if (out.length && out[out.length - 1].length < 40) out[out.length - 1] += " " + withStop;
    else out.push(withStop);
  }
  return out.slice(0, 25);
}

async function synthesize(voice: string, input: string): Promise<Buffer> {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(input);
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      let ended = false;
      const timer = setTimeout(() => reject(new Error("tts timeout")), 20000);
      audioStream.on("data", (c: Buffer) => chunks.push(c));
      audioStream.on("end", () => { ended = true; clearTimeout(timer); resolve(); });
      audioStream.on("error", (e: Error) => { clearTimeout(timer); reject(e); });
      audioStream.on("close", () => { clearTimeout(timer); if (!ended) reject(new Error("stream closed before completion")); });
    });
    const buf = Buffer.concat(chunks);
    if (!buf.length) throw new Error("empty audio");
    return buf;
  } finally {
    try { tts.close(); } catch { /* already closed */ }
  }
}

const ALT_VOICE: Record<string, string> = { "ur-PK-UzmaNeural": "ur-PK-AsadNeural", "en-IN-NeerjaNeural": "en-IN-PrabhatNeural" };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Primary voice -> alternate voice -> primary again with punctuation stripped, after a short pause. */
async function synthesizeRobust(voice: string, sentence: string): Promise<Buffer | null> {
  const bare = sentence.replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim() + ".";
  const attempts: [string, string, number][] = [[voice, sentence, 0], [ALT_VOICE[voice] || voice, sentence, 150], [voice, bare, 700]];
  for (const [v, text, wait] of attempts) {
    if (wait) await sleep(wait);
    try { return await synthesize(v, text); } catch { /* try next */ }
  }
  return null;
}

export async function POST(req: NextRequest) {
  const { text, lang } = await req.json().catch(() => ({}));
  if (!text) return new Response("no text", { status: 400 });
  const voice = VOICES[lang] || VOICES.ur;
  const parts = sentences(cleanForTTS(String(text)));
  if (!parts.length) return new Response("no speakable text", { status: 400 });
  // Small parallelism: the free service throttles many simultaneous connections.
  const buffers: (Buffer | null)[] = new Array(parts.length).fill(null);
  const BATCH = 2;
  for (let i = 0; i < parts.length; i += BATCH) {
    const res = await Promise.all(parts.slice(i, i + BATCH).map((s) => synthesizeRobust(voice, s)));
    res.forEach((b, j) => { buffers[i + j] = b; });
  }
  const okCount = buffers.filter(Boolean).length;
  if (okCount / parts.length < 0.75) {
    console.error(`[tts] only ${okCount}/${parts.length} sentences synthesized`);
    // Client falls back to the browser's own speech synthesis.
    return new Response(JSON.stringify({ error: "tts unavailable" }), { status: 503 });
  }
  const audio = Buffer.concat(buffers.filter((b): b is Buffer => !!b));
  return new Response(new Uint8Array(audio), {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store", "X-TTS-Sentences": `${okCount}/${parts.length}` },
  });
}
