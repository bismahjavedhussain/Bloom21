"use client";
/* WhatsApp-style voice messages for the community: a recorder (tap the mic, speak, Send) and a small player.
   - Audio: MediaRecorder at 32 kbps Opus (WebM, Ogg, or MP4 on Safari), max 2 minutes.
   - Live level meter, which also catches a muted or covered microphone before anything is sent.
   - On computers the browser's speech recognition writes a transcript while recording, so Bloom 21's safety check
     can read the message. On phones this is skipped: on Android, recognition and recording compete for the
     microphone. Those notes are posted as "not checked" and can be reported. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, LoaderCircle, Mic, Pause, Play, Square, Trash2, X } from "lucide-react";
import { fmt, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { cx } from "@/components/ui/cx";
import { createRecognizer } from "./voice";

const C = S.community;
export const VOICE_MAX_SEC = 120;
const MIN_SEC = 1;
const SILENCE_RMS = 0.003; // peak loudness below this means nothing was heard
const MIMES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"];

export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ player */

let playingNow: HTMLAudioElement | null = null; // one voice note at a time, like WhatsApp

/**
 * Plays one voice note. The audio downloads only when tapped (preload="none") to save mobile data.
 * tone "sun" is for the parent's own (yellow) bubbles: every colour there is navy on yellow.
 */
export function VoicePlayer({ src, durationSec, locked = false, tone = "plain" }: { src: string; durationSec: number; locked?: boolean; tone?: "plain" | "sun" }) {
  const ref = useRef<HTMLAudioElement>(null);
  const tx = useTx();
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [state, setState] = useState<"ready" | "loading" | "error">("ready");
  const total = durationSec > 0 ? durationSec : 0;
  const pct = total ? Math.min(100, (pos / total) * 100) : 0;
  const sun = tone === "sun";

  async function toggle() {
    const a = ref.current;
    if (!a || locked) return;
    if (!a.paused) { a.pause(); return; }
    if (playingNow && playingNow !== a) playingNow.pause();
    playingNow = a;
    setState("loading");
    try { await a.play(); setState("ready"); } catch { setState("error"); }
  }

  return (
    <div className="flex min-w-[min(220px,60vw)] items-center gap-3 py-1" dir="ltr">
      <button type="button" onClick={toggle} disabled={locked} aria-label={tx(playing ? C.pauseVoice : C.playVoice)}
        className={cx("press grid h-10 w-10 shrink-0 place-items-center rounded-full disabled:opacity-50", sun ? "bg-on-sun text-sun" : "btn-grad")}>
        {state === "loading" ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />
          : playing ? <Pause size={18} fill="currentColor" aria-hidden="true" /> : <Play size={18} fill="currentColor" className="translate-x-px" aria-hidden="true" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className={cx("h-1.5 overflow-hidden rounded-full", sun ? "bg-on-sun/20" : "bg-line")}>
          <div className={cx("h-full rounded-full", sun ? "bg-on-sun" : "bg-ink")} style={{ width: `${pct}%` }} />
        </div>
        <div className={cx("mt-1 flex justify-between gap-2 text-caption tabular-nums", sun ? "text-on-sun" : "text-ink-2")}>
          <span className="inline-flex min-w-0 items-center gap-1">
            <Mic size={12} aria-hidden="true" className="shrink-0" />
            {locked ? <T s={C.signInToListen} /> : state === "error" ? <T s={C.couldNotPlay} /> : fmtDuration(playing || pos > 0 ? pos : total)}
          </span>
          <span>{fmtDuration(total)}</span>
        </div>
      </div>
      {!locked && (
        <audio ref={ref} src={src} preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); setPos(0); }}
          onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)}
          onError={() => { setPlaying(false); setState("error"); }} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- recorder */

export interface VoiceRecording { blob: Blob; durationSec: number; transcript: string }
/** "sent": done. "rejected": the server refused it (e.g. hurtful words), so drop it. "failed": network or server error, so keep it to retry. */
export type SendResult = "sent" | "rejected" | "failed";
type Phase = "idle" | "starting" | "recording" | "review" | "sending";

interface Session {
  stream: MediaStream; rec: MediaRecorder; stopped: Promise<Blob>; chunks: Blob[]; t0: number; ticker: number;
  ac: AudioContext | null; measured: boolean; peak: number;
  recog: ReturnType<typeof createRecognizer>; recogOn: boolean; restarts: number; committed: string; live: string;
}

export function voiceRecordingSupported(): boolean {
  return typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

/** Live transcript only on computers: on Android, recognition and recording compete for the microphone. */
function transcribeWhileRecording(): boolean {
  return typeof navigator !== "undefined" && !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

function teardown(s: Session) {
  window.clearInterval(s.ticker);
  s.recogOn = false;
  try { s.recog?.abort(); } catch { /* already stopped */ }
  try { if (s.rec.state !== "inactive") s.rec.stop(); } catch { /* already stopped */ }
  s.stream.getTracks().forEach((t) => t.stop());
  s.ac?.close().catch(() => {});
}

const roundBtn = "press grid h-11 w-11 shrink-0 place-items-center rounded-full";

/**
 * Owns the whole voice-message flow. While idle it renders `renderIdle(recordButton)`, the normal text composer
 * with the record button placed inside it. While recording it replaces the composer with the recording bar.
 * Its fast-changing state (timer, level) stays inside this component, so a long chat list does not re-render 10 times a second.
 */
export function VoiceRecorder({ onRecorded, onNotice, renderIdle }: {
  onRecorded: (r: VoiceRecording) => Promise<SendResult>;
  onNotice: (msg: Msg | null) => void;
  renderIdle: (recordButton: ReactNode) => ReactNode;
}) {
  const tx = useTx();
  const [phase, setPhase] = useState<Phase>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState("");
  const [review, setReview] = useState<{ rec: VoiceRecording; url: string } | null>(null);
  const sess = useRef<Session | null>(null);

  useEffect(() => () => { if (sess.current) teardown(sess.current); sess.current = null; }, []);
  useEffect(() => () => { if (review) URL.revokeObjectURL(review.url); }, [review]);

  function listen(s: Session) {
    const r = createRecognizer("ur");
    if (!r) return;
    r.continuous = true;
    r.interimResults = true;
    s.recog = r;
    s.recogOn = true;
    r.onresult = (e) => {
      let t = "";
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript + " ";
      s.live = t.trim();
      setHeard(`${s.committed} ${s.live}`.trim());
    };
    r.onerror = (e) => {
      // No transcript is fine: the note is then posted as "not checked". Just don't retry in a loop.
      if (["not-allowed", "service-not-allowed", "network", "audio-capture", "language-not-supported"].includes(e.error)) s.recogOn = false;
    };
    r.onend = () => {
      s.committed = `${s.committed} ${s.live}`.trim();
      s.live = "";
      // Chrome stops listening after a pause; keep listening for as long as the recording runs.
      if (s.recogOn && sess.current === s && s.restarts < 30) {
        s.restarts++;
        try { r.start(); } catch { s.recogOn = false; }
      }
    };
    try { r.start(); } catch { s.recogOn = false; }
  }

  async function start() {
    if (phase !== "idle") return;
    onNotice(null);
    if (window.isSecureContext === false) { onNotice(C.needHttps); return; }
    if (!voiceRecordingSupported()) { onNotice(C.cantRecord); return; }
    setPhase("starting"); setElapsed(0); setLevel(0); setHeard("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      setPhase("idle");
      const name = (e as { name?: string })?.name;
      onNotice(name === "NotAllowedError" || name === "SecurityError" ? C.micBlocked : C.noMicFound);
      return;
    }
    const mime = MIMES.find((m) => typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(m));
    let rec: MediaRecorder;
    try { rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 }); }
    catch { rec = new MediaRecorder(stream); }
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    const stopped = new Promise<Blob>((resolve) => {
      rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" }));
    });

    let ac: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    try {
      ac = new AudioContext();
      ac.resume?.().catch(() => {});
      analyser = ac.createAnalyser();
      // ~85 ms of sound per reading, read every 100 ms: almost nothing falls between readings, so a short or soft
      // word still counts as "heard". (With 1024 samples, ~21 ms, short sounds were missed about half the time.)
      analyser.fftSize = 4096;
      ac.createMediaStreamSource(stream).connect(analyser);
    } catch { analyser = null; }

    const s: Session = { stream, rec, stopped, chunks, t0: performance.now(), ticker: 0, ac, measured: !!analyser, peak: 0, recog: null, recogOn: false, restarts: 0, committed: "", live: "" };
    const buf = analyser ? new Float32Array(analyser.fftSize) : null;
    s.ticker = window.setInterval(() => {
      const sec = (performance.now() - s.t0) / 1000;
      setElapsed(sec);
      if (analyser && buf) {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        if (rms > s.peak) s.peak = rms;
        setLevel(Math.min(1, rms * 8));
      }
      if (sec >= VOICE_MAX_SEC) void finish("review"); // stop at 2 minutes and let the parent listen and send
    }, 100);
    sess.current = s;
    rec.start(250);
    if (transcribeWhileRecording()) listen(s);
    setPhase("recording");
  }

  async function finish(mode: "send" | "review" | "cancel") {
    const s = sess.current;
    if (!s) return;
    sess.current = null;
    window.clearInterval(s.ticker);
    const durationSec = Math.min(VOICE_MAX_SEC, (performance.now() - s.t0) / 1000);
    const measured = s.measured && s.ac?.state === "running";
    s.recogOn = false;
    try { s.recog?.stop(); } catch { /* already stopped */ }
    try { if (s.rec.state !== "inactive") s.rec.stop(); } catch { /* already stopped */ }
    const blob = await Promise.race([
      s.stopped,
      new Promise<Blob>((res) => setTimeout(() => res(new Blob(s.chunks, { type: s.rec.mimeType || "audio/webm" })), 3000)),
    ]);
    s.stream.getTracks().forEach((t) => t.stop());
    s.ac?.close().catch(() => {});
    if (mode === "cancel") { setHeard(""); setPhase("idle"); return; }
    if (s.recog) await new Promise((r) => setTimeout(r, 400)); // let the recogniser deliver its last words
    const transcript = `${s.committed} ${s.live}`.replace(/\s+/g, " ").trim();
    setHeard("");
    if (durationSec < MIN_SEC) { setPhase("idle"); onNotice(C.tooShort); return; }
    // Silence compresses to almost nothing, so a near-empty file after a normal-length recording also means "nothing heard".
    if ((measured && s.peak < SILENCE_RMS) || blob.size < 1000) { setPhase("idle"); onNotice(C.silent); return; }
    const recd: VoiceRecording = { blob, durationSec, transcript };
    if (mode === "review") { setReview({ rec: recd, url: URL.createObjectURL(blob) }); setPhase("review"); return; }
    await deliver(recd);
  }

  async function deliver(recd: VoiceRecording) {
    setPhase("sending");
    const result = await onRecorded(recd).catch((): SendResult => "failed");
    if (result === "failed") {
      // Never lose a recorded message to a bad connection: keep it so the parent can send it again.
      setReview((r) => r ?? { rec: recd, url: URL.createObjectURL(recd.blob) });
      setPhase("review");
      return;
    }
    setReview(null);
    setPhase("idle");
  }

  const recordButton = (
    <button type="button" onClick={start} disabled={phase !== "idle"} aria-label={tx(C.record)} title={tx(C.voiceMessage)} data-testid="voice-record"
      className={cx(roundBtn, "bg-sun text-on-sun disabled:opacity-60")}>
      <Mic size={22} aria-hidden="true" />
    </button>
  );

  if (phase === "idle" || phase === "starting") return <>{renderIdle(recordButton)}</>;

  const bar = "material flex items-center gap-2 rounded-[26px] border border-line p-1.5 shadow-[var(--shadow-card)]";

  if (phase === "sending") {
    return (
      <div className={cx(bar, "min-h-14 px-4 text-subhead font-medium")} role="status">
        <LoaderCircle size={18} className="animate-spin text-ink-2" aria-hidden="true" /><T s={C.sendingVoice} />
      </div>
    );
  }

  if (phase === "review" && review) {
    return (
      <div className={cx(bar, "flex-col items-stretch gap-1 rounded-[22px] p-3")} role="group" aria-label={tx(C.readyToSend)}>
        <div className="px-1 text-footnote font-semibold text-ink-2"><T s={C.listenFirst} /></div>
        <VoicePlayer src={review.url} durationSec={review.rec.durationSec} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => { setReview(null); setPhase("idle"); }} aria-label={tx(C.deleteVoice)}
            className="press inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 font-semibold text-alert-ink hover:bg-alert-tint">
            <Trash2 size={18} aria-hidden="true" /><T s={S.common.delete} />
          </button>
          <button type="button" onClick={() => deliver(review.rec)} aria-label={tx(C.sendVoice)}
            className="press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-sun px-5 font-semibold text-on-sun">
            <ArrowUp size={18} strokeWidth={2.2} aria-hidden="true" /><T s={S.common.send} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className={bar} role="group" aria-label={tx(C.recordingNow)}>
        <button type="button" onClick={() => finish("cancel")} aria-label={tx(C.cancelVoice)} title={tx(S.common.cancel)}
          className={cx(roundBtn, "text-ink-2 hover:bg-grouped")}>
          <X size={22} aria-hidden="true" />
        </button>
        <span className="listening h-3 w-3 shrink-0 rounded-full bg-alert" aria-hidden="true" />
        <span className="w-11 font-mono text-subhead tabular-nums" aria-label={tx(C.recordingTime)}>{fmtDuration(elapsed)}</span>
        <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-grouped" aria-hidden="true">
          <div className="h-full rounded-full bg-sun transition-[width] duration-100" style={{ width: `${Math.round(level * 100)}%` }} />
        </div>
        <span className="hidden text-caption text-ink-2 sm:inline"><T s={fmt(C.maxLength, { t: fmtDuration(VOICE_MAX_SEC) })} /></span>
        <button type="button" onClick={() => finish("review")} aria-label={tx(C.stopListen)} title={tx(C.stopListen)}
          className={cx(roundBtn, "bg-grouped text-ink")}>
          <Square size={16} fill="currentColor" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => finish("send")} aria-label={tx(C.sendVoice)}
          className={cx(roundBtn, "bg-sun text-on-sun")}>
          <ArrowUp size={22} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
      {heard && <div className="mt-1 truncate px-3 text-footnote text-ink-2" dir="auto"><T s={C.hearing} /> {heard}</div>}
    </div>
  );
}
