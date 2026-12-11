import { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { STT_MAX_BYTES, STT_MAX_SECONDS, STT_MIN_SECONDS, SttError, sttConfigured, transcribeGemini, wavInfo } from "@/lib/stt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (obj: unknown, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// 20 recordings per 10 minutes per parent: enough for a conversation, not for running up the API bill.
const LIMIT = 20, WINDOW_MS = 10 * 60_000;
const recent = new Map<string, number[]>();

/** Whether the server can write down speech (the phone then records when its browser can't). */
export async function GET() {
  return json({ available: sttConfigured() });
}

/** Body: a 16 kHz mono WAV (audio/wav). ?lang=ur|en. Answers {text}. The audio is never stored. */
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return json({ code: "signin" }, 401);
  if (!sttConfigured()) return json({ code: "stt_unavailable" }, 503);

  const now = Date.now();
  const mine = (recent.get(user.id) || []).filter((t) => now - t < WINDOW_MS);
  if (mine.length >= LIMIT) return json({ code: "stt_busy" }, 429);

  if (Number(req.headers.get("content-length") || 0) > STT_MAX_BYTES) return json({ code: "too_big" }, 413);
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length > STT_MAX_BYTES) return json({ code: "too_big" }, 413);
  const info = wavInfo(buf);
  if (!info) return json({ code: "not_wav" }, 415);
  if (info.seconds < STT_MIN_SECONDS || info.seconds > STT_MAX_SECONDS) return json({ code: "bad_length" }, 422);

  mine.push(now);
  recent.set(user.id, mine);
  const lang = req.nextUrl.searchParams.get("lang") === "en" ? "en" : "ur";
  try {
    return json({ text: await transcribeGemini(buf, lang) });
  } catch (e) {
    const err = e instanceof SttError ? e : new SttError("stt_failed");
    // Google's reason, shortened (it never contains the key or the audio): lets a failure be diagnosed from the phone.
    return json({ code: err.code, ...(err.detail ? { detail: err.detail.slice(0, 160) } : {}) }, err.status);
  }
}
