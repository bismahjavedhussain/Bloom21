"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Camera, Check, CircleAlert, CircleCheck, Hand, Phone, Play, RotateCcw, Siren, Square, Upload, Video } from "lucide-react";
import { tapsToBpm } from "@/lib/breathing";
import { fmt, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { cx } from "@/components/ui/cx";

/**
 * Filming and counting a child's breathing. Shared by the breathing check (components/BreathingCheck.tsx) and the heart
 * watch (components/heart/HeartCheck.tsx):
 *   BreathCapture: one 1-minute film from the camera, a chosen video, or a live count without a camera
 *   checkVideo:    sends the film to the video model (ml/rr_core.py); the server deletes it after the count
 *   ReplayCount:   the parent counts from the replay, which can be slowed down
 */
const B = S.breathing;

export interface Clip { url: string; blob: Blob; source: "camera" | "upload"; /** width / height of the replay's box */ aspect: number }
export type CaptureMode = "camera" | "upload" | "live";
export interface Count { taps: number; seconds: number; bpm: number | null }
/** The video model's answer. "done" without a number: it ran, but nothing in the video moves like breathing. */
export interface VideoCheck { status: "pending" | "done" | "failed"; bpm?: number; sure?: number; quality?: "good" | "low" }

const RECORD_SECONDS = 60;     // WHO counts breaths over one full minute
const MIN_RECORD_SECONDS = 30; // the parent may stop early after 30 s
const MAX_UPLOAD = 60 * 1024 * 1024;
// 480p at 1.2 Mbit/s: a minute is about 9 MB, not 19 (slow mobile internet; the check has 90 s, upload included). The
// video model works on a tiny copy anyway: its answers changed by 0.2 breaths on average (24 children, both settings).
const CAMERA: MediaTrackConstraints = { facingMode: "environment", width: { ideal: 854 }, height: { ideal: 480 } };
const VIDEO_BITS = 1_200_000;

function pickMime(): string {
  const options = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
  if (typeof MediaRecorder === "undefined") return "";
  return options.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

/** Never keeps a parent waiting: after 90 s the screen goes on without the video model. Never throws. */
export function checkVideo(c: Clip, ageMonths: number): Promise<VideoCheck> {
  const fd = new FormData();
  fd.append("video", c.blob, c.source === "upload" ? "upload" : "clip.webm");
  fd.append("ageMonths", String(ageMonths));
  return fetch("/api/breathing/video", { method: "POST", body: fd, signal: AbortSignal.timeout(90000) })
    .then((r) => r.json())
    .then((j): VideoCheck => (j.ok ? { status: "done", bpm: j.bpm as number, sure: j.sure as number, quality: j.quality as "good" | "low" }
      : j.reason === "no_breathing_seen" ? { status: "done", quality: "low" }
        : { status: "failed" }))
    .catch((): VideoCheck => ({ status: "failed" }));
}

export const StepCard = ({ children, className, testId }: { children: ReactNode; className?: string; testId?: string }) => (
  <section className={cx("card p-4 sm:p-5", className)} data-testid={testId}>{children}</section>
);

/** Step heading: where you are (a 4-part bar and a numbered disc), the step's name, then the question. */
export function StepHead({ n, step, title }: { n: number; step: Msg; title: Msg }) {
  return (
    <div className="mb-4 space-y-2">
      <div aria-hidden="true" className="flex gap-1.5">
        {[1, 2, 3, 4].map((i) => <span key={i} className={cx("h-1.5 flex-1 rounded-full", i <= n ? "step-num" : "bg-grouped")} />)}
      </div>
      <div className="flex items-center gap-2 text-footnote font-semibold text-ink-2">
        <span aria-hidden="true" className="step-num grid h-6 w-6 place-items-center rounded-full text-caption font-bold">{n}</span>
        <T s={step} /><span aria-hidden="true" className="text-ink-2/60">· {n}/4</span>
      </div>
      <h2 className="text-title-3"><T s={title} variant="stack" /></h2>
    </div>
  );
}

/** One sign to tick. Danger signs turn coral when ticked; other signs take the app's usual "chosen" look. */
export function CheckRow({ on, label, onToggle, danger = false, testId }: { on: boolean; label: Msg; onToggle: () => void; danger?: boolean; testId: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} data-testid={testId} onClick={onToggle}
      className={cx("press flex w-full items-start gap-3 rounded-2xl border p-3.5 text-start", !on ? "chip" : danger ? "alert-panel" : "chip-on")}>
      <span aria-hidden="true" className={cx("mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border-2", !on ? "border-ink-2/50" : danger ? "border-alert bg-alert text-on-alert" : "border-sage bg-sage text-on-sage")}>
        {on && <Check size={15} strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1"><T s={label} variant="stack" /></span>
    </button>
  );
}

/**
 * "This is an emergency": hospital now, 1122, and a button that saves the check. Fixed text, works offline.
 * It opens under the list of signs, which is longer than a small phone's screen: it scrolls into view, above the tab bar.
 */
export function EmergencyNow({ onRecord, testId, recordTestId }: { onRecord: () => void; testId: string; recordTestId: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, []);
  return (
    <div ref={box} className="mt-4 scroll-mb-[calc(var(--tabbar-h,0px)+1rem)] space-y-3 rounded-[20px] bg-alert p-4 text-on-alert" role="alert" data-testid={testId}>
      <div className="flex items-start gap-2 text-headline"><Siren size={22} className="mt-0.5 shrink-0" aria-hidden="true" /><T s={B.emergencyNow} variant="stack" /></div>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href="tel:1122" variant="onAlert" size="lg" className="py-2 text-start" icon={<Phone size={18} className="shrink-0" aria-hidden="true" />}><T s={S.common.call1122} variant="stack" /></ButtonLink>
        <button type="button" onClick={onRecord} data-testid={recordTestId}
          className="press inline-flex min-h-11 items-center rounded-2xl border-2 border-on-alert/60 px-4 py-2 text-start font-semibold text-on-alert">
          <T s={B.recordThis} variant="stack" />
        </button>
      </div>
    </div>
  );
}

export const ErrorLine = ({ s }: { s: Msg }) => (
  <p role="alert" className="flex items-start gap-2 rounded-2xl bg-alert-tint p-3 text-subhead text-alert-ink" data-testid="breath-error"><CircleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" /><T s={s} variant="stack" /></p>
);

/** Big tap button used while counting. */
function TapButton({ count, onTap }: { count: number; onTap: () => void }) {
  const tx = useTx();
  return (
    <button type="button" onPointerDown={(e) => { e.preventDefault(); onTap(); }} aria-label={tx(B.tapEach)} data-testid="breath-tap"
      className="grid h-40 w-40 select-none place-items-center rounded-full bg-sky text-on-sky shadow-[var(--shadow-card)] transition-transform active:scale-95">
      <span className="text-[2.6rem] font-bold leading-none tabular-nums">{count}</span>
      <span className="px-4 text-center text-footnote font-semibold leading-tight"><T s={B.tapEach} variant="stack" /></span>
    </button>
  );
}

/** Taps, counted in a ref too: the timer that ends a count reads the latest number. */
function useTaps() {
  const [taps, setTaps] = useState(0);
  const now = useRef(0);
  return { taps, now, tap: () => { now.current += 1; setTaps(now.current); }, reset: () => { now.current = 0; setTaps(0); } };
}

/** The finished count, with "See the result" and "Count again". */
function CountDone({ count, onDone, onAgain, detail }: { count: Count; onDone: () => void; onAgain: () => void; detail?: boolean }) {
  return (
    <div className="text-center">
      <div className="text-title-1 text-tint" data-testid="breath-bpm">{count.bpm != null ? <T s={fmt(B.perMinute, { n: count.bpm })} variant="stack" /> : <T s={B.tooFew} />}</div>
      {detail && <div className="mt-1 text-footnote text-ink-2"><T s={fmt(B.countedIn, { taps: count.taps, s: Math.round(count.seconds) })} /></div>}
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Button onClick={onDone} disabled={count.bpm == null} data-testid="breath-see-result"><T s={B.seeResult} /></Button>
        <Button variant="ghost" onClick={onAgain} icon={detail ? <RotateCcw size={16} aria-hidden="true" /> : undefined}><T s={B.countAgain} /></Button>
      </div>
    </div>
  );
}

export function BreathCapture({ mode, onMode, onClip, onError, count, onCount, onDone, head, body, tips }: {
  mode: CaptureMode; onMode: (m: CaptureMode) => void;
  onClip: (c: Clip) => void;
  onError: (e: Msg | null) => void;
  /** The live count, once it is finished. */
  count: Count | null; onCount: (c: Count | null) => void; onDone: () => void;
  head: ReactNode; body: Msg; tips: Msg[];
}) {
  const tx = useTx();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const [camReady, setCamReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [aspect, setAspect] = useState(16 / 9);

  const stopCamera = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setCamReady(false); };
  // Leaving the screen: the camera goes off, and a half-made film is dropped, not sent.
  useEffect(() => () => {
    clearInterval(timerRef.current);
    if (recRef.current) recRef.current.onstop = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  async function startCamera() {
    onError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: CAMERA, audio: false });
      streamRef.current = s;
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        videoRef.current.onloadedmetadata = () => { const v = videoRef.current!; if (v.videoWidth) setAspect(v.videoWidth / v.videoHeight); };
        await videoRef.current.play().catch(() => {});
      }
      setCamReady(true);
    } catch {
      onError(B.cameraFailed);
    }
  }

  function startRecording() {
    const s = streamRef.current;
    if (!s) return;
    const mime = pickMime();
    let rec: MediaRecorder;
    try { rec = new MediaRecorder(s, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: VIDEO_BITS }); } catch { onError(B.cantRecord); return; }
    const chunks: Blob[] = [];
    const t0 = Date.now();
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType || "video/webm" });
      setRecording(false);
      stopCamera();
      onClip({ url: URL.createObjectURL(blob), blob, source: "camera", aspect });
    };
    recRef.current = rec;
    rec.start(1000);
    setRecording(true);
    setElapsed(0);
    timerRef.current = setInterval(() => {
      const secs = Math.floor((Date.now() - t0) / 1000);
      setElapsed(secs);
      if (secs >= RECORD_SECONDS || rec.state === "inactive") { clearInterval(timerRef.current); if (rec.state !== "inactive") rec.stop(); }
    }, 250);
  }

  // ---- live counting without a camera (one full minute)
  const { taps, now, tap, reset } = useTaps();
  const [liveRunning, setLiveRunning] = useState(false);
  const [liveLeft, setLiveLeft] = useState(60);
  function startLive() {
    reset(); onCount(null); setLiveRunning(true); setLiveLeft(60);
    const t0 = Date.now();
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      const remaining = 60 - Math.floor((Date.now() - t0) / 1000);
      setLiveLeft(Math.max(0, remaining));
      if (remaining <= 0) { clearInterval(timerRef.current); setLiveRunning(false); onCount({ taps: now.current, seconds: 60, bpm: tapsToBpm(now.current, 60) }); }
    }, 250);
  }

  return (
    <>
      <StepCard testId="breath-measure">
        {head}
        <div className="text-subhead text-ink-2"><T s={body} variant="block" /></div>
        {/* Three ways to measure, as a list: with two languages, three labels don't fit side by side on a phone */}
        <div role="radiogroup" aria-label={tx(B.modeLabel)} className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line">
          {([["camera", B.modeCamera, Video, "violet"], ["upload", B.modeUpload, Upload, "sky"], ["live", B.modeLive, Hand, "mint"]] as const).map(([m, label, Icon, hue]) => {
            const on = mode === m;
            return (
              <button key={m} type="button" role="radio" aria-checked={on} data-testid={`mode-${m}`} onClick={() => { onMode(m); if (m !== "camera") stopCamera(); }}
                className={cx("press flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-start", on ? "chip-on" : "bg-grouped hover:bg-raised")}>
                <span aria-hidden="true" className={cx("hue-chip h-9 w-9 rounded-xl", `hue-${hue}`)}><Icon size={18} /></span>
                <span className="min-w-0 flex-1 font-semibold"><T s={label} variant="stack" /></span>
                {on && <Check size={18} strokeWidth={2.6} className="shrink-0 text-tint" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <ul className="mt-4 space-y-2 text-subhead">
          {tips.map((t, i) => (
            <li key={i} className="flex items-start gap-2"><CircleCheck size={16} className="mt-1 shrink-0 text-ok" aria-hidden="true" /><div className="min-w-0 flex-1"><T s={t} variant="stack" /></div></li>
          ))}
        </ul>
      </StepCard>

      {mode === "camera" && (
        <StepCard>
          {!camReady && <Button full size="lg" className="py-2" onClick={startCamera} icon={<Camera size={20} className="shrink-0" aria-hidden="true" />} data-testid="breath-open-camera"><T s={B.openCamera} variant="stack" /></Button>}
          <div className={cx("relative mx-auto w-full max-w-xl overflow-hidden rounded-2xl bg-black", camReady ? "" : "hidden")} style={{ aspectRatio: String(aspect) }}>
            <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-fill" />
            {/* Guide box. The automatic check uses the full width and the top 80% of the picture; a child filling only half
                of that is read as well as one filling it all (232 videos). */}
            <div className="pointer-events-none absolute rounded-lg border-4 border-dashed border-sun" style={{ left: "22%", right: "22%", top: "15%", bottom: "28%" }}>
              <span className="absolute -top-8 start-0 rounded-md bg-sun px-2 py-0.5 text-caption font-bold text-on-sun"><T s={B.boxLabel} /></span>
            </div>
            {recording && <div className="absolute end-2 top-2 rounded-full bg-alert px-3 py-1 text-subhead font-bold tabular-nums text-on-alert" dir="ltr">● {RECORD_SECONDS - elapsed}s</div>}
          </div>
          {camReady && (
            <div className="mt-4 flex justify-center gap-2">
              {!recording ? (
                <Button size="lg" onClick={startRecording} data-testid="breath-record" icon={<span aria-hidden="true" className="h-3 w-3 rounded-full bg-alert" />}><T s={B.recordMinute} /></Button>
              ) : (
                <Button variant="ghost" size="lg" onClick={() => recRef.current?.stop()} disabled={elapsed < MIN_RECORD_SECONDS} icon={<Square size={16} aria-hidden="true" />}>
                  <T s={elapsed < MIN_RECORD_SECONDS ? fmt(B.stopAfter, { n: MIN_RECORD_SECONDS - elapsed }) : B.stop} />
                </Button>
              )}
            </div>
          )}
        </StepCard>
      )}

      {mode === "upload" && (
        <StepCard>
          <label className="press flex min-h-13 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-ink px-5 font-semibold text-bg">
            <Upload size={20} aria-hidden="true" /><T s={B.chooseVideo} />
            <input type="file" accept="video/*" className="sr-only" data-testid="breath-upload-input"
              onChange={(e) => {
                const f = e.target.files?.[0]; e.target.value = "";
                if (!f) return;
                if (f.size > MAX_UPLOAD) { onError(B.tooLarge); return; }
                onError(null);
                onClip({ url: URL.createObjectURL(f), blob: f, source: "upload", aspect: 4 / 3 });
              }} />
          </label>
          <div className="mt-3 text-footnote text-ink-2"><T s={B.uploadHint} variant="block" /></div>
        </StepCard>
      )}

      {mode === "live" && (
        <StepCard className="flex flex-col items-center gap-4 text-center" testId="breath-live">
          <div className="text-subhead"><T s={B.liveHint} variant="block" /></div>
          {liveRunning ? (
            <><div className="text-title-2 tabular-nums" aria-live="polite"><T s={fmt(B.secondsLeft, { n: liveLeft })} /></div><TapButton count={taps} onTap={tap} /></>
          ) : count ? (
            <CountDone count={count} onDone={onDone} onAgain={startLive} />
          ) : (
            <Button size="lg" onClick={startLive} data-testid="breath-live-start" icon={<Hand size={18} aria-hidden="true" />}><T s={B.startLive} /></Button>
          )}
        </StepCard>
      )}
    </>
  );
}

/** The parent counts from the replay: a big button for each breath, at full, three-quarter or half speed. */
export function ReplayCount({ clip, count, onCount, onDone, status, footer }: {
  clip: Clip; count: Count | null; onCount: (c: Count | null) => void; onDone: () => void;
  /** Beside the speed: what the automatic check is doing. */
  status?: ReactNode;
  footer?: (counting: boolean) => ReactNode;
}) {
  const tx = useTx();
  const video = useRef<HTMLVideoElement>(null);
  const [speed, setSpeed] = useState<"1" | "0.75" | "0.5">("0.75");
  const [counting, setCounting] = useState(false);
  const { taps, now, tap, reset } = useTaps();

  function start() {
    const v = video.current;
    if (!v) return;
    reset(); onCount(null);
    v.currentTime = 0;
    v.playbackRate = Number(speed);
    v.play().catch(() => {});
    setCounting(true);
  }
  function finish() {
    const v = video.current;
    if (!v) return;
    v.pause();
    const seconds = v.currentTime; // VIDEO seconds: slow-motion playback does not change the result
    setCounting(false);
    onCount({ taps: now.current, seconds, bpm: tapsToBpm(now.current, seconds) });
  }
  return (
    <>
      {/* The box is sized before the video loads, so the buttons below never jump (a tap meant for
          "Can't count" must not land on the video). Uploads of any shape fit inside (object-contain). */}
      <video ref={video} src={clip.url} playsInline controls={!counting} onEnded={() => counting && finish()} data-testid="breath-replay"
        className="mt-4 w-full max-w-xl rounded-2xl bg-black object-contain" style={{ aspectRatio: String(clip.aspect) }} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span className="text-footnote font-semibold text-ink-2"><T s={B.speed} /></span>
        <Segmented size="sm" className={cx("w-48", counting && "pointer-events-none opacity-50")} label={tx(B.speed)} value={speed} onChange={setSpeed}
          options={(["1", "0.75", "0.5"] as const).map((s) => ({ value: s, label: <span dir="ltr">{s}×</span>, testId: `speed-${s}` }))} />
        {status && <span className="ms-auto inline-flex items-center gap-1.5 text-footnote text-ink-2" data-testid="breath-ai-status">{status}</span>}
      </div>
      <div className="mt-5 flex flex-col items-center gap-3">
        {counting ? (
          <>
            <TapButton count={taps} onTap={tap} />
            <Button variant="ghost" size="sm" onClick={finish} data-testid="breath-stop-counting"><T s={B.stopCountingHere} /></Button>
          </>
        ) : count ? (
          <CountDone count={count} onDone={onDone} onAgain={start} detail />
        ) : (
          <Button size="lg" onClick={start} data-testid="breath-start-counting" icon={<Play size={18} fill="currentColor" aria-hidden="true" />}><T s={B.startCounting} /></Button>
        )}
      </div>
      {footer?.(counting)}
    </>
  );
}
