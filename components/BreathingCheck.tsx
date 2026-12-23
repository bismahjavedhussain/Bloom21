"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Baby, Camera, Check, CircleAlert, CircleCheck, Download, Hand, LoaderCircle, MessageCircleHeart, PersonStanding, Phone, Play, RotateCcw, Siren, Square, Upload, Video } from "lucide-react";
import { DANGER_SIGNS, decideBreathing, tapsToBpm, whoThreshold, type DangerSignId, type BreathResult } from "@/lib/breathing";
import { fmt, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { cx } from "@/components/ui/cx";
import { KEYS } from "./storage";
import { enqueue, isNetworkError } from "./outbox";

/**
 * Breathing check flow:
 *   age → danger signs → ONE 1-minute recording (or upload) → parent counts breaths from the REPLAY
 *   (pause/slow down) while the automatic video check runs in the background → result.
 * The parent's count is the measurement. The automatic estimate is only shown when it RAISES concern.
 */

const B = S.breathing;
interface ChildOpt { id: string; label: string; ageMonths: number }
interface Clip { url: string; blob: Blob; source: "camera" | "upload" }
interface Ai { status: "pending" | "done" | "failed"; bpm?: number; quality?: "good" | "low" }
interface Count { taps: number; seconds: number; bpm: number | null }
/** `offline`: decided on the phone (same rules as the server). "queued" = will be sent to the child's record later. */
interface Decision { result: BreathResult; threshold: number; videoUnclear: boolean; reasons: string[]; savedId: string | null; offline?: "queued" | "local" }

const RECORD_SECONDS = 60;     // WHO counts breaths over one full minute
const MIN_RECORD_SECONDS = 30; // the parent may stop early after 30 s
// 480p at 1.2 Mbit/s: a minute is about 9 MB, not 19 (slow mobile internet; the check has 90 s, upload included). The
// video model works on a tiny copy anyway: its answers changed by 0.2 breaths on average (24 children, both settings).
const CAMERA: MediaTrackConstraints = { facingMode: "environment", width: { ideal: 854 }, height: { ideal: 480 } };
const VIDEO_BITS = 1_200_000;
const AGE_BANDS: { label: Msg; months: number }[] = [
  { label: B.bandUnder2m, months: 1 },
  { label: B.band2to11, months: 6 },
  { label: B.band1to5, months: 30 },
];

function pickMime(): string {
  const options = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
  if (typeof MediaRecorder === "undefined") return "";
  return options.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

/** Step heading: where you are (a 4-part bar and a numbered disc), the step's name, then the question. */
function StepHead({ n, step, title }: { n: number; step: Msg; title: Msg }) {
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

/** Big tap button used while counting. */
function TapButton({ count, onTap, disabled }: { count: number; onTap: () => void; disabled?: boolean }) {
  const tx = useTx();
  return (
    <button type="button" disabled={disabled} onPointerDown={(e) => { e.preventDefault(); onTap(); }} aria-label={tx(B.tapEach)} data-testid="breath-tap"
      className="grid h-40 w-40 select-none place-items-center rounded-full bg-sky text-on-sky shadow-[var(--shadow-card)] transition-transform active:scale-95 disabled:opacity-40">
      <span className="text-[2.6rem] font-bold leading-none tabular-nums">{count}</span>
      <span className="px-4 text-center text-footnote font-semibold leading-tight"><T s={B.tapEach} variant="stack" /></span>
    </button>
  );
}

const Card = ({ children, className, testId }: { children: ReactNode; className?: string; testId?: string }) => (
  <section className={cx("card p-4 sm:p-5", className)} data-testid={testId}>{children}</section>
);

export default function BreathingCheck({ childOptions, signedIn = false }: { childOptions: ChildOpt[]; signedIn?: boolean }) {
  const langs = useLangs();
  const tx = useTx();
  const [step, setStep] = useState<"age" | "danger" | "measure" | "finishing" | "result">("age");
  const [ageMonths, setAgeMonths] = useState<number | null>(null);
  const [childId, setChildId] = useState<string | null>(null);
  const [danger, setDanger] = useState<DangerSignId[]>([]);
  const [mode, setMode] = useState<"camera" | "upload" | "live">("camera");
  const [clip, setClip] = useState<Clip | null>(null);
  const [ai, setAi] = useState<Ai | null>(null);
  const aiPromise = useRef<Promise<Ai> | null>(null);
  const [count, setCount] = useState<Count | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [err, setErr] = useState<Msg | null>(null);
  const [restored, setRestored] = useState(false);

  // ---- camera recording (one clip, up to 60 s)
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const [camReady, setCamReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [aspect, setAspect] = useState(16 / 9);

  const stopCamera = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setCamReady(false); };
  useEffect(() => () => stopCamera(), []);

  // Keep the last result in this browser tab so a page reload (or a dev-server refresh) cannot wipe it.
  const STORE_KEY = KEYS.breathLast;
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved?.decision || Date.now() - (saved.at || 0) > 30 * 60 * 1000) return;
      setAgeMonths(saved.ageMonths); setChildId(saved.childId ?? null); setDecision(saved.decision);
      setCount(saved.count ?? null); setAi(saved.ai ?? null); setRestored(true); setStep("result");
    } catch { /* storage unavailable — nothing to restore */ }
  }, [STORE_KEY]);
  useEffect(() => {
    if (step !== "result" || !decision || restored) return;
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ at: Date.now(), ageMonths, childId, decision, count, ai: ai?.status === "done" ? { status: "done", bpm: ai.bpm, quality: ai.quality } : ai ? { status: ai.status } : null }));
    } catch { /* ignore */ }
  }, [STORE_KEY, step, decision, restored, ageMonths, childId, count, ai]);

  async function startCamera() {
    setErr(null);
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
      setErr(B.cameraFailed);
    }
  }

  /** Start the automatic check as soon as a clip exists — it runs while the parent counts. */
  function startAutomaticCheck(c: Clip) {
    const fd = new FormData();
    fd.append("video", c.blob, c.source === "upload" ? "upload" : "clip.webm");
    fd.append("ageMonths", String(ageMonths));
    setAi({ status: "pending" });
    // Never keep a parent waiting: after 90 s the result goes ahead without the (optional) automatic check.
    const p: Promise<Ai> = fetch("/api/breathing/video", { method: "POST", body: fd, signal: AbortSignal.timeout(90000) })
      .then((r) => r.json())
      .then((j) => (j.ok ? { status: "done" as const, bpm: j.bpm as number, quality: j.quality as "good" | "low" }
        : j.reason === "no_breathing_seen" ? { status: "done" as const, quality: "low" as const } // it ran, but nothing in the video moves like breathing
          : { status: "failed" as const }))
      .catch(() => ({ status: "failed" as const }));
    aiPromise.current = p;
    p.then(setAi);
  }

  function acceptClip(c: Clip) {
    setClip(c);
    setCount(null);
    startAutomaticCheck(c);
  }

  function startRecording() {
    const s = streamRef.current;
    if (!s) return;
    const mime = pickMime();
    let rec: MediaRecorder;
    try { rec = new MediaRecorder(s, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: VIDEO_BITS }); } catch { setErr(B.cantRecord); return; }
    const chunks: Blob[] = [];
    const t0 = Date.now();
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType || "video/webm" });
      setRecording(false);
      stopCamera();
      acceptClip({ url: URL.createObjectURL(blob), blob, source: "camera" });
    };
    recRef.current = rec;
    rec.start(1000);
    setRecording(true);
    setElapsed(0);
    const timer = setInterval(() => {
      const secs = Math.floor((Date.now() - t0) / 1000);
      setElapsed(secs);
      if (secs >= RECORD_SECONDS || rec.state === "inactive") { clearInterval(timer); if (rec.state !== "inactive") rec.stop(); }
    }, 250);
  }

  // ---- counting from the replay (pause / slow down)
  const replayRef = useRef<HTMLVideoElement>(null);
  const [speed, setSpeed] = useState<"1" | "0.75" | "0.5">("0.75");
  const [counting, setCounting] = useState(false);
  const [taps, setTaps] = useState(0);
  const tapsRef = useRef(0);
  const tap = () => { tapsRef.current += 1; setTaps(tapsRef.current); };

  function startCounting() {
    const v = replayRef.current;
    if (!v) return;
    tapsRef.current = 0; setTaps(0); setCount(null);
    v.currentTime = 0;
    v.playbackRate = Number(speed);
    v.play().catch(() => {});
    setCounting(true);
  }
  function finishCounting() {
    const v = replayRef.current;
    if (!v) return;
    v.pause();
    const seconds = v.currentTime; // VIDEO seconds — slow-motion playback does not change the result
    setCounting(false);
    setCount({ taps: tapsRef.current, seconds, bpm: tapsToBpm(tapsRef.current, seconds) });
  }

  // ---- live counting without a camera (one full minute)
  const [liveRunning, setLiveRunning] = useState(false);
  const [liveLeft, setLiveLeft] = useState(60);
  function startLive() {
    tapsRef.current = 0; setTaps(0); setCount(null); setLiveRunning(true); setLiveLeft(60);
    const t0 = Date.now();
    const timer = setInterval(() => {
      const remaining = 60 - Math.floor((Date.now() - t0) / 1000);
      setLiveLeft(Math.max(0, remaining));
      if (remaining <= 0) { clearInterval(timer); setLiveRunning(false); setCount({ taps: tapsRef.current, seconds: 60, bpm: tapsToBpm(tapsRef.current, 60) }); }
    }, 250);
  }

  /**
   * No internet: decide on the phone with the same rules as the server (lib/breathing.ts). For a signed-in parent,
   * the measurement waits in the outbox and is sent to the child's record (and, for emergencies, to the
   * health worker's callback list) when the connection returns.
   */
  function decideOffline(body: { ageMonths: number; dangerSigns: DangerSignId[]; childId: string | null; tapBpm: number | null; videoBpm: number | null; videoQuality: "good" | "low" | null }) {
    const d = decideBreathing(body);
    if (signedIn) enqueue("breath-check", "/api/breathing/check", { ...body, measuredAt: new Date().toISOString() });
    setDecision({ ...d, savedId: null, offline: signedIn ? "queued" : "local" });
    setStep("result");
  }

  async function finish(skipCount = false) {
    setErr(null);
    setStep("finishing");
    const autoCheck = aiPromise.current ? await aiPromise.current : null;
    const tapBpm = skipCount ? null : count?.bpm ?? null;
    const body = {
      ageMonths: ageMonths ?? 0, dangerSigns: danger, childId, tapBpm,
      videoBpm: autoCheck?.status === "done" ? autoCheck.bpm ?? null : null,
      videoQuality: autoCheck?.status === "done" ? autoCheck.quality ?? null : null,
    };
    try {
      const res = await fetch("/api/breathing/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "error");
      setDecision(j);
      setStep("result");
    } catch (e) {
      if (isNetworkError(e) && ageMonths != null) return decideOffline(body);
      setErr(B.serverDown);
      setStep("measure");
    }
  }

  async function recordDangerOnly() {
    const body = { ageMonths: ageMonths ?? 0, dangerSigns: danger, childId, tapBpm: null, videoBpm: null, videoQuality: null };
    try {
      const res = await fetch("/api/breathing/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      setDecision(await res.json());
      setStep("result");
    } catch (e) {
      if (isNetworkError(e) && ageMonths != null) decideOffline(body); // the emergency message is already on screen
    }
  }

  function restart() {
    try { sessionStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
    setRestored(false);
    setClip(null); setAi(null); aiPromise.current = null; setCount(null); setDecision(null); setDanger([]); setTaps(0); setStep(ageMonths != null ? "danger" : "age");
  }

  const threshold = ageMonths != null ? whoThreshold(ageMonths) : 0;
  const errBox = err && <p role="alert" className="flex items-start gap-2 rounded-2xl bg-alert-tint p-3 text-subhead text-alert-ink" data-testid="breath-error"><CircleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" /><T s={err} variant="stack" /></p>;

  // ================================================================ UI
  if (step === "age") return (
    <Card testId="breath-age">
      <StepHead n={1} step={B.stepAge} title={B.ageTitle} />
      {childOptions.length > 0 && (
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          {childOptions.map((c) => (
            <button key={c.id} type="button" onClick={() => { setChildId(c.id); setAgeMonths(c.ageMonths); setStep("danger"); }} data-testid={`breath-child-${c.id}`}
              className="chip press flex min-h-13 items-center gap-3 rounded-2xl p-3 text-start font-semibold">
              <span aria-hidden="true" className="hue-dot hue-mint h-8 w-8"><Baby size={16} /></span>{c.label}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-3">
        {AGE_BANDS.map((b, i) => (
          <button key={b.months} type="button" onClick={() => { setChildId(null); setAgeMonths(b.months); setStep("danger"); }} data-testid={`band-${b.months}`}
            className="chip press flex min-h-13 flex-col items-center justify-center gap-1.5 rounded-2xl p-3.5 text-center font-semibold">
            <span aria-hidden="true" className={cx("hue-dot h-8 w-8", ["hue-lav", "hue-sky", "hue-mint"][i] ?? "hue-sky")}>{i < 2 ? <Baby size={16} /> : <PersonStanding size={16} />}</span>
            <T s={b.label} variant="stack" />
          </button>
        ))}
      </div>
      <div className="mt-3 text-footnote text-ink-2"><T s={B.ageNote} variant="block" /></div>
    </Card>
  );

  if (step === "danger") return (
    <Card testId="breath-danger">
      <StepHead n={2} step={B.stepSigns} title={B.dangerTitle} />
      <div className="space-y-2">
        {DANGER_SIGNS.map((d) => {
          const on = danger.includes(d.id);
          return (
            <button key={d.id} type="button" role="checkbox" aria-checked={on} data-testid={`danger-${d.id}`}
              onClick={() => setDanger((x) => (on ? x.filter((y) => y !== d.id) : [...x, d.id]))}
              className={cx("press flex w-full items-start gap-3 rounded-2xl border p-3.5 text-start", on ? "alert-panel" : "chip")}>
              <span aria-hidden="true" className={cx("mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border-2", on ? "border-alert bg-alert text-on-alert" : "border-ink-2/50")}>
                {on && <Check size={15} strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1"><T s={{ en: d.en, roman: d.roman, ur: d.ur }} variant="stack" /></span>
            </button>
          );
        })}
      </div>
      {danger.length > 0 ? (
        <div className="mt-4 space-y-3 rounded-[20px] bg-alert p-4 text-on-alert" role="alert" data-testid="breath-emergency">
          <div className="flex items-start gap-2 text-headline"><Siren size={22} className="mt-0.5 shrink-0" aria-hidden="true" /><T s={B.emergencyNow} variant="stack" /></div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="tel:1122" variant="onAlert" size="lg" className="py-2 text-start" icon={<Phone size={18} className="shrink-0" aria-hidden="true" />}><T s={S.common.call1122} variant="stack" /></ButtonLink>
            <button type="button" onClick={recordDangerOnly} data-testid="breath-record-danger"
              className="press inline-flex min-h-11 items-center rounded-2xl border-2 border-on-alert/60 px-4 py-2 text-start font-semibold text-on-alert">
              <T s={B.recordThis} variant="stack" />
            </button>
          </div>
        </div>
      ) : (
        <Button full size="lg" className="mt-4 py-2" onClick={() => setStep("measure")} data-testid="breath-none"><T s={B.noneOfThese} variant="stack" /></Button>
      )}
    </Card>
  );

  if (step === "measure") return (
    <div className="space-y-4">
      {!clip && (
        <Card testId="breath-measure">
          <StepHead n={3} step={B.stepRecord} title={B.measureTitle} />
          <div className="text-subhead text-ink-2"><T s={B.measureBody} variant="block" /></div>
          {/* Three ways to measure, as a list: with two languages, three labels don't fit side by side on a phone */}
          <div role="radiogroup" aria-label={tx(B.modeLabel)} className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line">
            {([["camera", B.modeCamera, Video, "violet"], ["upload", B.modeUpload, Upload, "sky"], ["live", B.modeLive, Hand, "mint"]] as const).map(([m, label, Icon, hue]) => {
              const on = mode === m;
              return (
                <button key={m} type="button" role="radio" aria-checked={on} data-testid={`mode-${m}`} onClick={() => { setMode(m); if (m !== "camera") stopCamera(); }}
                  className={cx("press flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-start", on ? "chip-on" : "bg-grouped hover:bg-raised")}>
                  <span aria-hidden="true" className={cx("hue-chip h-9 w-9 rounded-xl", `hue-${hue}`)}><Icon size={18} /></span>
                  <span className="min-w-0 flex-1 font-semibold"><T s={label} variant="stack" /></span>
                  {on && <Check size={18} strokeWidth={2.6} className="shrink-0 text-tint" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          <ul className="mt-4 space-y-2 text-subhead">
            {[B.tipCalm, B.tipChest].map((t, i) => (
              <li key={i} className="flex items-start gap-2"><CircleCheck size={16} className="mt-1 shrink-0 text-ok" aria-hidden="true" /><div className="min-w-0 flex-1"><T s={t} variant="stack" /></div></li>
            ))}
          </ul>
        </Card>
      )}

      {!clip && mode === "camera" && (
        <Card>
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
        </Card>
      )}

      {!clip && mode === "upload" && (
        <Card>
          <label className="press flex min-h-13 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-ink px-5 font-semibold text-bg">
            <Upload size={20} aria-hidden="true" /><T s={B.chooseVideo} />
            <input type="file" accept="video/*" className="sr-only" data-testid="breath-upload-input"
              onChange={(e) => {
                const f = e.target.files?.[0]; e.target.value = "";
                if (!f) return;
                if (f.size > 60 * 1024 * 1024) { setErr(B.tooLarge); return; }
                setErr(null);
                acceptClip({ url: URL.createObjectURL(f), blob: f, source: "upload" });
              }} />
          </label>
          <div className="mt-3 text-footnote text-ink-2"><T s={B.uploadHint} variant="block" /></div>
        </Card>
      )}

      {!clip && mode === "live" && (
        <Card className="flex flex-col items-center gap-4 text-center" testId="breath-live">
          <div className="text-subhead"><T s={B.liveHint} variant="block" /></div>
          {liveRunning ? (
            <><div className="text-title-2 tabular-nums" aria-live="polite"><T s={fmt(B.secondsLeft, { n: liveLeft })} /></div><TapButton count={taps} onTap={tap} /></>
          ) : count ? (
            <div>
              <div className="text-title-1 text-tint" data-testid="breath-bpm">{count.bpm != null ? <T s={fmt(B.perMinute, { n: count.bpm })} variant="stack" /> : <T s={B.tooFew} />}</div>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Button onClick={() => finish()} disabled={count.bpm == null} data-testid="breath-see-result"><T s={B.seeResult} /></Button>
                <Button variant="ghost" onClick={startLive}><T s={B.countAgain} /></Button>
              </div>
            </div>
          ) : (
            <Button size="lg" onClick={startLive} data-testid="breath-live-start" icon={<Hand size={18} aria-hidden="true" />}><T s={B.startLive} /></Button>
          )}
        </Card>
      )}

      {clip && (
        <Card testId="breath-count">
          <StepHead n={4} step={B.stepCount} title={B.countTitle} />
          <div className="text-subhead text-ink-2"><T s={B.countBody} variant="block" /></div>
          {/* The box is sized before the video loads, so the buttons below never jump (a tap meant for
              "Can't count" must not land on the video). Uploads of any shape fit inside (object-contain). */}
          <video ref={replayRef} src={clip.url} playsInline controls={!counting} onEnded={() => counting && finishCounting()} data-testid="breath-replay"
            className="mt-4 w-full max-w-xl rounded-2xl bg-black object-contain" style={{ aspectRatio: clip.source === "camera" ? String(aspect) : "4 / 3" }} />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="text-footnote font-semibold text-ink-2"><T s={B.speed} /></span>
            <Segmented size="sm" className={cx("w-48", counting && "pointer-events-none opacity-50")} label={tx(B.speed)} value={speed} onChange={setSpeed}
              options={(["1", "0.75", "0.5"] as const).map((s) => ({ value: s, label: <span dir="ltr">{s}×</span>, testId: `speed-${s}` }))} />
            <span className="ms-auto inline-flex items-center gap-1.5 text-footnote text-ink-2" data-testid="breath-ai-status">
              {ai?.status === "pending" && <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />}
              {ai?.status === "pending" ? <T s={B.aiRunning} /> : ai?.status === "done" ? <T s={B.aiDone} /> : ai?.status === "failed" ? <T s={B.aiFailed} /> : null}
            </span>
          </div>
          <div className="mt-5 flex flex-col items-center gap-3">
            {counting ? (
              <>
                <TapButton count={taps} onTap={tap} />
                <Button variant="ghost" size="sm" onClick={finishCounting} data-testid="breath-stop-counting"><T s={B.stopCountingHere} /></Button>
              </>
            ) : count ? (
              <div className="text-center">
                <div className="text-title-1 text-tint" data-testid="breath-bpm">{count.bpm != null ? <T s={fmt(B.perMinute, { n: count.bpm })} variant="stack" /> : <T s={B.tooFew} />}</div>
                <div className="mt-1 text-footnote text-ink-2"><T s={fmt(B.countedIn, { taps: count.taps, s: Math.round(count.seconds) })} /></div>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <Button onClick={() => finish()} disabled={count.bpm == null} data-testid="breath-see-result"><T s={B.seeResult} /></Button>
                  <Button variant="ghost" onClick={startCounting} icon={<RotateCcw size={16} aria-hidden="true" />}><T s={B.countAgain} /></Button>
                </div>
              </div>
            ) : (
              <Button size="lg" onClick={startCounting} data-testid="breath-start-counting" icon={<Play size={18} fill="currentColor" aria-hidden="true" />}><T s={B.startCounting} /></Button>
            )}
          </div>
          <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-line pt-3 text-subhead">
            <button type="button" onClick={() => { setClip(null); setAi(null); aiPromise.current = null; setCount(null); }} className="press min-h-11 rounded-xl px-2 font-medium text-tint" data-testid="breath-record-again"><T s={B.recordAgain} /></button>
            {!counting && !count && <button type="button" onClick={() => finish(true)} className="press min-h-11 rounded-xl px-2 text-start font-medium text-ink-2 underline" data-testid="breath-cant-count"><T s={B.cantCount} variant="stack" /></button>}
          </div>
        </Card>
      )}
      {errBox}
    </div>
  );

  if (step === "finishing") return (
    <Card className="flex flex-col items-center gap-3 p-6 text-center" testId="breath-finishing">
      <LoaderCircle size={32} className="animate-spin text-tint" aria-hidden="true" />
      <div className="text-headline" role="status"><T s={B.finishing} variant="stack" /></div>
      <div className="text-subhead text-ink-2"><T s={B.finishingBody} variant="block" /></div>
    </Card>
  );

  // ================================================================ result
  const d = decision!;
  const aiRaised = ai?.status === "done" && ai.bpm != null && ai.bpm >= threshold; // the only case where the estimate is shown
  const aiUnclear = ai?.status === "done" && d.videoUnclear; // it isn't sure of its own answer: never "no extra warning"
  const RESULT: Record<BreathResult, { cls: string; text: Msg; urgent: boolean }> = {
    emergency: { cls: "bg-alert text-on-alert", text: B.rEmergency, urgent: true },
    fast: { cls: "bg-alert text-on-alert", text: fmt(B.rFast, { n: threshold }), urgent: true },
    counts_disagree: { cls: "bg-warn-tint text-ink", text: fmt(B.rDisagree, { n: threshold }), urgent: false },
    need_tap_count: { cls: "bg-warn-tint text-ink", text: B.rNeedCount, urgent: false },
    not_fast_by_count: { cls: "bg-grouped text-ink", text: fmt(B.rNotFast, { n: threshold }), urgent: false },
  };
  const res = RESULT[d.result];
  const q = count?.bpm != null ? fmt(B.askSageQ, { n: count.bpm }) : B.askSageQNoCount;
  return (
    <div className="space-y-4">
      <section className={cx("space-y-3 rounded-[22px] p-5", res.cls)} role={res.urgent ? "alert" : undefined} data-testid="breath-result" data-result={d.result}>
        <div className="flex items-start gap-3 text-headline">
          {res.urgent ? <Siren size={24} className="mt-0.5 shrink-0" aria-hidden="true" /> : <CircleAlert size={22} className="mt-0.5 shrink-0" aria-hidden="true" />}
          <div className="min-w-0 flex-1"><T s={res.text} variant="block" /></div>
        </div>
        {res.urgent && <ButtonLink href="tel:1122" variant="onAlert" size="lg" className="py-2 text-start" icon={<Phone size={18} className="shrink-0" aria-hidden="true" />}><T s={S.common.call1122} variant="stack" /></ButtonLink>}
        {(d.result === "need_tap_count" || d.result === "counts_disagree") && (
          <Button onClick={() => { setCount(null); setDecision(null); if (!clip) setMode("live"); setStep("measure"); }} icon={<Hand size={18} aria-hidden="true" />} data-testid="breath-count-again">
            <T s={clip ? B.countFromRecording : B.countOneMinute} />
          </Button>
        )}
      </section>
      <section className="space-y-1.5" data-testid="breath-measured">
        <h2 className="px-4 text-footnote font-semibold text-ink-2"><T s={B.measured} /></h2>
        <dl className="card divide-y divide-line overflow-hidden p-0 text-subhead">
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3"><dt className="text-ink-2"><T s={B.yourCount} /></dt>
            <dd className="font-semibold">{count?.bpm != null && d.result !== "need_tap_count" ? <T s={fmt(B.perMinute, { n: count.bpm })} /> : <T s={B.notDone} />}</dd></div>
          <div className="flex flex-wrap justify-between gap-2 px-4 py-3"><dt className="text-ink-2"><T s={B.fastAtAge} /></dt>
            <dd className="font-semibold"><T s={fmt(B.orMore, { n: threshold })} /></dd></div>
          {clip && (
            <div className="flex flex-wrap justify-between gap-2 px-4 py-3"><dt className="text-ink-2"><T s={B.autoCheck} /></dt>
              <dd className={cx("font-semibold", aiRaised && "text-alert-ink")}>{aiRaised ? <T s={fmt(B.aiRaised, { n: Math.round(ai!.bpm!) })} /> : aiUnclear ? <T s={B.aiUnclear} /> : ai?.status === "done" ? <T s={B.aiNoExtra} /> : <T s={B.aiCouldNot} />}</dd></div>
          )}
        </dl>
        <div className="space-y-1.5 px-4 pt-1 text-footnote">
          {clip && !aiRaised && ai?.status === "done" && <div className="text-ink-2" data-testid="breath-ai-note"><T s={aiUnclear ? B.aiUnclearNote : B.aiNote} variant="block" /></div>}
          {d.savedId && <div className="font-semibold text-tint" data-testid="breath-saved"><T s={B.savedRecord} /></div>}
          {d.offline === "queued" && <div className="font-semibold text-ink" data-testid="breath-offline"><T s={B.offlineQueued} variant="block" /></div>}
          {d.offline === "local" && <div className="font-semibold text-ink" data-testid="breath-offline"><T s={B.offlineLocal} variant="block" /></div>}
          {restored && <div className="text-ink-2" data-testid="breath-restored"><T s={B.restoredNote} variant="block" /></div>}
        </div>
      </section>
      <div className="flex flex-wrap gap-2">
        {clip && (
          <ButtonLink href={clip.url} variant="ghost" icon={<Download size={16} aria-hidden="true" />} download={`breathing-${new Date().toISOString().slice(0, 10)}.${clip.blob.type.includes("mp4") ? "mp4" : "webm"}`}>
            <T s={B.saveVideo} />
          </ButtonLink>
        )}
        <ButtonLink href={`/sage?q=${encodeURIComponent(q[langs[0]] || q.en)}`} variant="tinted" icon={<MessageCircleHeart size={16} aria-hidden="true" />}><T s={B.askSage} /></ButtonLink>
        <Button variant="ghost" onClick={restart} icon={<RotateCcw size={16} aria-hidden="true" />} data-testid="breath-restart"><T s={B.checkAgain} /></Button>
      </div>
    </div>
  );
}
