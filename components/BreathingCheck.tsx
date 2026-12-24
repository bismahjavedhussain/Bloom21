"use client";
import { useEffect, useRef, useState } from "react";
import { Baby, CircleAlert, Download, Hand, LoaderCircle, MessageCircleHeart, PersonStanding, Phone, RotateCcw, Siren } from "lucide-react";
import { DANGER_SIGNS, decideBreathing, whoThreshold, type DangerSignId, type BreathResult } from "@/lib/breathing";
import { fmt, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { Button, ButtonLink } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { BreathCapture, CheckRow, checkVideo, EmergencyNow, ErrorLine, ReplayCount, StepCard as Card, StepHead, type CaptureMode, type Clip, type Count, type VideoCheck } from "@/components/breathing/capture";
import { KEYS } from "./storage";
import { enqueue, isNetworkError } from "./outbox";

/**
 * Breathing check flow:
 *   age → danger signs → ONE 1-minute recording (or upload) → parent counts breaths from the REPLAY
 *   (pause/slow down) while the automatic video check runs in the background → result.
 * The parent's count is the measurement. The automatic estimate is only shown when it RAISES concern.
 * Filming, counting and the video model's call are shared with the heart watch: components/breathing/capture.tsx.
 */

const B = S.breathing;
interface ChildOpt { id: string; label: string; ageMonths: number }
/** `offline`: decided on the phone (same rules as the server). "queued" = will be sent to the child's record later. */
interface Decision { result: BreathResult; threshold: number; videoUnclear: boolean; reasons: string[]; savedId: string | null; offline?: "queued" | "local" }

const AGE_BANDS: { label: Msg; months: number }[] = [
  { label: B.bandUnder2m, months: 1 },
  { label: B.band2to11, months: 6 },
  { label: B.band1to5, months: 30 },
];

export default function BreathingCheck({ childOptions, signedIn = false }: { childOptions: ChildOpt[]; signedIn?: boolean }) {
  const langs = useLangs();
  const [step, setStep] = useState<"age" | "danger" | "measure" | "finishing" | "result">("age");
  const [ageMonths, setAgeMonths] = useState<number | null>(null);
  const [childId, setChildId] = useState<string | null>(null);
  const [danger, setDanger] = useState<DangerSignId[]>([]);
  const [mode, setMode] = useState<CaptureMode>("camera");
  const [clip, setClip] = useState<Clip | null>(null);
  const [ai, setAi] = useState<VideoCheck | null>(null);
  const aiPromise = useRef<Promise<VideoCheck> | null>(null);
  const [count, setCount] = useState<Count | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [err, setErr] = useState<Msg | null>(null);
  const [restored, setRestored] = useState(false);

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

  /** The automatic check starts as soon as a clip exists, and runs while the parent counts. */
  function acceptClip(c: Clip) {
    setClip(c);
    setCount(null);
    setAi({ status: "pending" });
    aiPromise.current = checkVideo(c, ageMonths ?? 0);
    aiPromise.current.then(setAi);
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
    setClip(null); setAi(null); aiPromise.current = null; setCount(null); setDecision(null); setDanger([]); setStep(ageMonths != null ? "danger" : "age");
  }

  const threshold = ageMonths != null ? whoThreshold(ageMonths) : 0;

  // ================================================================ UI
  if (step === "age") return (
    <Card testId="breath-age">
      <StepHead n={1} step={B.stepAge} title={B.ageTitle} />
      {childOptions.length > 0 && (
        <div className="mb-3 grid grid-cols-1 gap-2 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
          {childOptions.map((c) => (
            <button key={c.id} type="button" onClick={() => { setChildId(c.id); setAgeMonths(c.ageMonths); setStep("danger"); }} data-testid={`breath-child-${c.id}`}
              className="chip press flex min-h-13 items-center gap-3 rounded-2xl p-3 text-start font-semibold">
              <span aria-hidden="true" className="hue-dot hue-mint h-8 w-8"><Baby size={16} /></span>{c.label}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))]">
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
        {DANGER_SIGNS.map((d) => (
          <CheckRow key={d.id} danger on={danger.includes(d.id)} label={{ en: d.en, roman: d.roman, ur: d.ur }} testId={`danger-${d.id}`}
            onToggle={() => setDanger((x) => (x.includes(d.id) ? x.filter((y) => y !== d.id) : [...x, d.id]))} />
        ))}
      </div>
      {danger.length > 0 ? (
        <EmergencyNow onRecord={recordDangerOnly} testId="breath-emergency" recordTestId="breath-record-danger" />
      ) : (
        <Button full size="lg" className="mt-4 py-2" onClick={() => setStep("measure")} data-testid="breath-none"><T s={B.noneOfThese} variant="stack" /></Button>
      )}
    </Card>
  );

  if (step === "measure") return (
    <div className="space-y-4">
      {!clip && (
        <BreathCapture mode={mode} onMode={setMode} onClip={acceptClip} onError={setErr} count={count} onCount={setCount} onDone={() => finish()}
          head={<StepHead n={3} step={B.stepRecord} title={B.measureTitle} />} body={B.measureBody} tips={[B.tipCalm, B.tipChest]} />
      )}

      {clip && (
        <Card testId="breath-count">
          <StepHead n={4} step={B.stepCount} title={B.countTitle} />
          <div className="text-subhead text-ink-2"><T s={B.countBody} variant="block" /></div>
          <ReplayCount clip={clip} count={count} onCount={setCount} onDone={() => finish()}
            status={<>
              {ai?.status === "pending" && <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />}
              {ai && <T s={ai.status === "pending" ? B.aiRunning : ai.status === "done" ? B.aiDone : B.aiFailed} />}
            </>}
            footer={(counting) => (
              <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-line pt-3 text-subhead">
                <button type="button" onClick={() => { setClip(null); setAi(null); aiPromise.current = null; setCount(null); }} className="press min-h-11 rounded-xl px-2 font-medium text-tint" data-testid="breath-record-again"><T s={B.recordAgain} /></button>
                {!counting && !count && <button type="button" onClick={() => finish(true)} className="press min-h-11 rounded-xl px-2 text-start font-medium text-ink-2 underline" data-testid="breath-cant-count"><T s={B.cantCount} variant="stack" /></button>}
              </div>
            )} />
        </Card>
      )}
      {err && <ErrorLine s={err} />}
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
