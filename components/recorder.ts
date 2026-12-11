"use client";
/**
 * Records one spoken question as 16 kHz mono WAV, for the server to write down (/api/stt) when the browser's own
 * voice typing can't (Edge rejects Urdu; Firefox has none). Plain Web Audio, so it works in every browser, and WAV
 * because every speech service accepts it (Chrome's WebM is not on Gemini's list). It stops by itself after a
 * 2-second pause once the parent has spoken, after 8 s of silence, or at 30 s.
 */

export type RecordProblem = "blocked" | "insecure" | "notFound" | "failed";
export type RecordResult = { wav: Blob; ms: number; heard: boolean } | { error: RecordProblem; name?: string };
export interface Recording { stop(): void; cancel(): void }

const RATE = 16000;
const MAX_MS = 30_000, PAUSE_END_MS = 2000, NO_SPEECH_MS = 8000;
const SPEECH_RMS = 0.02; // with noise suppression and auto gain, room noise stays well under this and speech well over

/** Average the samples into a lower rate (a box filter, which is also a simple low-pass: fine for speech). */
export function downsample(x: Float32Array, from: number, to = RATE): Float32Array {
  if (from === to) return x;
  const ratio = from / to, n = Math.floor(x.length / ratio), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * ratio), b = Math.min(x.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let j = a; j < b; j++) s += x[j];
    out[i] = s / Math.max(1, b - a);
  }
  return out;
}

/** 16-bit PCM mono WAV. */
export function encodeWav(samples: Float32Array, rate = RATE): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([buf], { type: "audio/wav" });
}

/** onStart fires when sound is really arriving (the microphone can take a second to open): only then say "Recording". */
export function recordSpeech({ onStart, onLevel, onEnd }: { onStart?: () => void; onLevel?: (v: number) => void; onEnd: (r: RecordResult) => void }): Recording {
  let finished = false, cancelled = false, wantStop = false;
  let ctx: AudioContext | null = null, stream: MediaStream | null = null;
  let src: MediaStreamAudioSourceNode | null = null, node: ScriptProcessorNode | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  const chunks: Float32Array[] = [];
  let rate = 48000, startedAt = 0, heardAt = 0, lastLoud = 0;

  const release = () => {
    clearInterval(timer);
    try { node?.disconnect(); src?.disconnect(); } catch { /* already gone */ }
    stream?.getTracks().forEach((t) => t.stop());
    void ctx?.close().catch(() => {});
  };
  const finish = () => {
    if (finished) return;
    finished = true;
    release();
    if (cancelled) return;
    let n = 0;
    for (const c of chunks) n += c.length;
    const pcm = new Float32Array(n);
    let o = 0;
    for (const c of chunks) { pcm.set(c, o); o += c.length; }
    onEnd({ wav: encodeWav(downsample(pcm, rate)), ms: Math.round((n / rate) * 1000), heard: heardAt > 0 });
  };
  const fail = (error: RecordProblem, name?: string) => {
    if (finished) return;
    finished = true;
    release();
    if (!cancelled) onEnd({ error, name });
  };

  void (async () => {
    if (typeof window === "undefined") return;
    if (!window.isSecureContext) return fail("insecure", "insecure-context");
    if (!navigator.mediaDevices?.getUserMedia) return fail("failed", "no-getUserMedia");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      const name = (e as Error)?.name || "error";
      return fail(name === "NotAllowedError" || name === "SecurityError" ? "blocked" : name === "NotFoundError" || name === "OverconstrainedError" ? "notFound" : "failed", name);
    }
    if (finished) { stream.getTracks().forEach((t) => t.stop()); return; } // cancelled while the microphone was opening
    if (wantStop) return finish();
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    rate = ctx.sampleRate;
    await ctx.resume().catch(() => {});
    src = ctx.createMediaStreamSource(stream);
    node = ctx.createScriptProcessor(4096, 1, 1);
    startedAt = Date.now();
    let started = false;
    node.onaudioprocess = (ev) => {
      if (!started) { started = true; startedAt = Date.now(); onStart?.(); }
      const d = ev.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(d));
      let s = 0;
      for (let i = 0; i < d.length; i++) s += d[i] * d[i];
      const rms = Math.sqrt(s / d.length);
      onLevel?.(Math.min(1, rms / 0.12));
      if (rms > SPEECH_RMS) { const now = Date.now(); if (!heardAt) heardAt = now; lastLoud = now; }
    };
    src.connect(node);
    node.connect(ctx.destination); // a ScriptProcessor only runs when connected; it outputs silence
    timer = setInterval(() => {
      const now = Date.now();
      if (now - startedAt > MAX_MS || (heardAt && now - lastLoud > PAUSE_END_MS) || (!heardAt && now - startedAt > NO_SPEECH_MS)) finish();
    }, 200);
  })().catch((e) => fail("failed", (e as Error)?.name));

  return {
    /** Stop and keep what was said. */
    stop() { wantStop = true; if (ctx) finish(); },
    /** Stop and throw it away (the screen is going away). */
    cancel() { cancelled = true; finish(); },
  };
}

/** Whether the server can write down speech; asked once per page load. */
let available: Promise<boolean> | null = null;
export function sttAvailable(): Promise<boolean> {
  available ??= fetch("/api/stt").then((r) => (r.ok ? r.json() : { available: false })).then((j) => !!j.available).catch(() => false);
  return available;
}

export class SttClientError extends Error { constructor(public code: string, public status: number) { super(code); } }

/** The server's transcript ("" when nothing was said). */
export async function transcribe(wav: Blob, lang: "ur" | "en", signal?: AbortSignal): Promise<string> {
  const r = await fetch(`/api/stt?lang=${lang}`, { method: "POST", headers: { "Content-Type": "audio/wav" }, body: wav, signal });
  const j = (await r.json().catch(() => ({}))) as { text?: string; code?: string };
  if (!r.ok) throw new SttClientError(j.code || `http_${r.status}`, r.status);
  return String(j.text || "").trim();
}
