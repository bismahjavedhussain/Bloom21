/**
 * Speech to text on the server, for browsers whose own voice typing can't do Urdu (Edge, Firefox, in-app browsers;
 * user's choice "A", 2026-12-11: Gemini). The phone records 16 kHz mono WAV (components/recorder.ts); the audio is
 * sent to Gemini in memory and never stored. Off unless GEMINI_API_KEY is set (STT_PROVIDER=none turns it off).
 * Privacy: on Gemini's free tier Google may use what is sent to improve its products; use a paid key for real families.
 */
import { failureKind, modelChain, restModel } from "@/lib/llm/provider";

export const STT_MAX_BYTES = 2_000_000; // 16 kHz 16-bit mono: about 60 s; the phone stops at 30 s
export const STT_MIN_SECONDS = 0.3;
export const STT_MAX_SECONDS = 40;

export class SttError extends Error {
  /** detail = Google's own reason (shown in the API answer and the server log: "bad audio" alone once hid a model problem). */
  constructor(public code: "stt_unavailable" | "stt_busy" | "stt_key" | "stt_bad_audio" | "stt_failed", public status = 502, public detail = "") { super(code); }
}

export function sttConfigured(): boolean {
  return (process.env.STT_PROVIDER || "gemini").toLowerCase() === "gemini" && !!process.env.GEMINI_API_KEY?.trim();
}

/** Format and length of a PCM WAV file, or null if it isn't one. */
export function wavInfo(buf: Buffer): { rate: number; channels: number; bits: number; seconds: number } | null {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") return null;
  let off = 12, rate = 0, channels = 0, bits = 0, format = 0, dataLen = -1;
  while (off + 8 <= buf.length) {
    const id = buf.toString("ascii", off, off + 4), size = buf.readUInt32LE(off + 4);
    if (id === "fmt " && off + 24 <= buf.length) {
      format = buf.readUInt16LE(off + 8); channels = buf.readUInt16LE(off + 10); rate = buf.readUInt32LE(off + 12); bits = buf.readUInt16LE(off + 22);
    } else if (id === "data") { dataLen = Math.min(size, buf.length - off - 8); break; }
    off += 8 + size + (size % 2);
  }
  if (format !== 1 || !rate || !channels || !bits || dataLen < 0) return null;
  return { rate, channels, bits, seconds: dataLen / (rate * channels * (bits / 8)) };
}

const INSTRUCTIONS = "You write down short voice questions from parents in Pakistan for a child-health app. Write exactly what is said. Never answer the question, translate it, summarise it, correct it or add anything.";
const LANG_RULES = {
  ur: "The parent is speaking Urdu and may mix in English words. Write the transcript in Urdu script; write English words the way they are usually written in Urdu script (for example ٹیسٹ، ڈاکٹر). Write numbers as digits.",
  en: "The parent is speaking English, perhaps with a few Urdu words; write those Urdu words in Roman letters. Write numbers as digits.",
};

/** Gemini's transcript of a WAV, "" when nothing was said. fetchImpl and model are for tests. */
export async function transcribeGemini(wav: Buffer, lang: "ur" | "en", opts: { fetchImpl?: typeof fetch; model?: string; key?: string } = {}): Promise<string> {
  const key = opts.key ?? process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new SttError("stt_unavailable", 503);
  const first = opts.model || process.env.GEMINI_STT_MODEL || process.env.GEMINI_CHAT_MODEL || "gemini-3.5-flash-lite";
  // The same backup models as the answers (lib/llm/provider.ts): the main model ran out of its free daily limit
  // on 2026-12-11 and voice typing stopped with it. A test passing its own model gets exactly that one.
  // (Gemma models are left out: they write text from text and images, not from audio.)
  const chain = opts.model ? [opts.model] : modelChain(first).filter((m) => !/^gemma/i.test(m));
  const f = opts.fetchImpl || fetch;
  let lastErr: SttError = new SttError("stt_failed", 502);

  for (const model of chain) {
    // Flash models can skip "thinking" (writing down speech needs none, and it saves seconds), but how to say so
    // differs between models: some reject thinkingBudget 0 with a 400, which the app showed as "bad audio"
    // (2026-12-11). So: try it, and on a 400 about thinking, the same request without it.
    for (const thinkingOff of /flash/.test(model) ? [true, false] : [false]) {
      const body = {
        systemInstruction: { parts: [{ text: INSTRUCTIONS }] },
        contents: [{
          role: "user",
          parts: [
            { inlineData: { mimeType: "audio/wav", data: wav.toString("base64") } },
            { text: `${LANG_RULES[lang]} If there is no speech, or it can't be understood, return an empty transcript.` },
          ],
        }],
        generationConfig: {
          temperature: 0, maxOutputTokens: 600, responseMimeType: "application/json",
          responseSchema: { type: "OBJECT", properties: { transcript: { type: "STRING" } }, required: ["transcript"] },
          ...(thinkingOff ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      };
      let res: Response;
      try {
        res = await f(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body),
          signal: AbortSignal.timeout(30_000),
        });
      } catch {
        lastErr = new SttError("stt_failed", 502);
        break; // network or timeout: try the next model
      }
      if (res.ok) return readTranscript(res);
      const detail = await res.text().catch(() => "");
      const why = (() => { try { return String((JSON.parse(detail) as { error?: { message?: string } }).error?.message || ""); } catch { return detail; } })();
      // Always log Google's own reason: "bad audio" alone hid the real cause.
      console.warn(`[stt] ${model} ${res.status}: ${why.slice(0, 200)}`);
      const kind = failureKind({ status: res.status, message: why });
      if (kind === "thinking" && thinkingOff) continue; // the same model, without the thinking setting
      if (res.status === 401 || res.status === 403) throw new SttError("stt_key", 503);
      if (kind === "daily") { if (!opts.model) restModel(model, 60 * 60000, "used up its free daily limit"); lastErr = new SttError("stt_busy", 429); break; }
      if (kind === "unavailable") { if (!opts.model) restModel(model, 6 * 60 * 60000, "isn't available to this key"); lastErr = new SttError("stt_failed", 502); break; }
      if (res.status === 429) throw new SttError("stt_busy", 429, why); // the per-minute limit: the parent tries again shortly
      if (res.status === 503) { lastErr = new SttError("stt_busy", 503, why); break; }
      // A 400 can be the model, not the audio: the live gemini-3.5-flash-lite rejected a clean Urdu recording that
      // gemini-3.1-flash-lite wrote down word for word (2026-12-11). So try the next model; "bad audio" only if
      // every model rejects it.
      if (res.status === 400) { lastErr = new SttError("stt_bad_audio", 422, why); break; }
      lastErr = new SttError("stt_failed", 502, why);
      break;
    }
  }
  throw lastErr;
}

async function readTranscript(res: Response): Promise<string> {
  const j = (await res.json().catch(() => null)) as { candidates?: { content?: { parts?: { text?: string }[] } }[] } | null;
  const raw = j?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") ?? "";
  let text = "";
  try { text = String((JSON.parse(raw) as { transcript?: unknown }).transcript ?? ""); } catch { text = raw; }
  return text.replace(/\s+/g, " ").trim().slice(0, 1000);
}
