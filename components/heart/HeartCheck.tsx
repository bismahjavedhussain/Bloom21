"use client";
import { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Download, FileText, Hand, HeartPulse, LoaderCircle, MessageCircleHeart, Moon, RotateCcw, Sun, Video } from "lucide-react";
import {
  assessHeart, nextCheck, parseWeight, weightSurprises, HEART_DANGERS, HEART_SIGNS, LIMITS,
  type HeartDangerId, type HeartInput, type HeartPast, type HeartResult, type HeartSignId,
} from "@/lib/heart";
import { fmt, fmtDate, same, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { dangerLabel, signLabel } from "@/lib/i18n/strings/heart";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { Button, ButtonLink } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { cx } from "@/components/ui/cx";
import {
  BreathCapture, CheckRow, checkVideo, EmergencyNow, ErrorLine, ReplayCount, StepCard, StepHead,
  type CaptureMode, type Clip, type Count, type VideoCheck,
} from "@/components/breathing/capture";
import { enqueue, newId } from "@/components/outbox";
import { ConcernBox, isConcern, usualMsg, type HeartChild } from "./parts";

/**
 * One heart watch check (rules: lib/heart.ts):
 *   danger signs → what is new or worse, fever, weight → one minute of film in sleep, counted by the video model → what to do.
 * The parent counts only when the video couldn't be counted, or when its number stands out so far that it may be double.
 * The server decides and saves. Without internet the phone decides with the same rules, and the check is sent later.
 */
const B = S.breathing, H = S.heart;

type Step = "danger" | "changes" | "film" | "counting" | "unclear" | "count" | "saving" | "result";
interface Outcome extends HeartResult { bpm: number | null; by: HeartInput["by"]; next: Date;
  /** later: decided on the phone and waiting to be sent; no: the server refused it (signed out meanwhile, for example). */
  saved: "yes" | "later" | "no" }

export function HeartCheck({ child, heart, history }: { child: HeartChild; heart: boolean; history: HeartPast[] }) {
  const tx = useTx();
  const langs = useLangs();
  const name: Msg = child.name ? same(child.name) : H.yourChild;
  const months = child.ageMonths;
  const [step, setStep] = useState<Step>("danger");
  /** Earlier checks, newest first, with the ones made on this screen. */
  const [past, setPast] = useState<HeartPast[]>(history);
  const [dangers, setDangers] = useState<HeartDangerId[]>([]);
  const [signs, setSigns] = useState<HeartSignId[]>([]);
  const [fever, setFever] = useState(false);
  const [weightText, setWeightText] = useState("");
  const [weight, setWeight] = useState<number | null>(null);
  const [weightAsk, setWeightAsk] = useState<{ s: Msg; kg?: number } | null>(null); // what is wrong, or a surprising weight asked about once
  const [asleep, setAsleep] = useState<boolean | null>(null);
  const [mode, setMode] = useState<CaptureMode>("camera");
  const [clip, setClip] = useState<Clip | null>(null);
  const [video, setVideo] = useState<VideoCheck | null>(null);
  const [count, setCount] = useState<Count | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [err, setErr] = useState<Msg | null>(null);

  // Each step starts at its top: the button that leads to it is at the end of a long list.
  const top = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    top.current?.scrollIntoView({ block: "start" });
  }, [step]);

  const input = (o: Partial<HeartInput> = {}): HeartInput => ({ at: new Date(), ageMonths: months, asleep: asleep ?? false, bpm: null, by: "video", signs, dangers, fever, weightKg: weight, ...o });
  /** What the ticks alone already mean, before any film. */
  const ticked = () => assessHeart(input(), past, heart).level;
  const lastWeight = past.find((p) => p.weightKg != null) ?? null;

  /** `again`: the parent's own count, right after the video's. The weight is already saved with the first. */
  async function save(m: { bpm: number | null; by: HeartInput["by"]; sure?: number | null }, again = false) {
    setErr(null);
    setStep("saving");
    const c = input({ bpm: m.bpm, by: m.by, ...(again ? { weightKg: null } : {}) });
    const body = { id: newId(), childId: child.id, asleep: c.asleep, bpm: c.bpm, by: c.by, sure: m.sure ?? null, signs, dangers, fever, weightKg: c.weightKg };
    const done = (r: HeartResult, next: Date, saved: Outcome["saved"]) => {
      setPast((p) => [{ ...c, level: r.level, reasons: r.reasons, seenAt: null }, ...p]);
      setOutcome({ ...r, bpm: c.bpm, by: c.by, next, saved });
      setStep("result");
    };
    let saved: Outcome["saved"] = "later";
    try {
      const res = await fetch("/api/heart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      if (res.ok) {
        const j = await res.json();
        return done(j, new Date(j.next), "yes");
      }
      if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) saved = "no";
    } catch { /* no internet: the phone decides below */ }
    const r = assessHeart(c, past, heart);
    if (saved === "later") enqueue("heart-check", "/api/heart", { ...body, measuredAt: c.at.toISOString() });
    done(r, nextCheck([{ ...c, level: r.level, reasons: r.reasons, seenAt: null }, ...past], new Date()).at, saved);
  }

  function leaveChanges() {
    let kg: number | null = null;
    if (weightText.trim()) {
      kg = parseWeight(weightText);
      if (kg == null) return setWeightAsk({ s: H.weightBad });
      if (weightAsk?.kg !== kg && weightSurprises(kg, lastWeight && { weightKg: lastWeight.weightKg!, at: lastWeight.at }, new Date())) return setWeightAsk({ s: fmt(H.weightSure, { kg }), kg });
    }
    setWeightAsk(null);
    setWeight(kg);
    setStep("film");
  }

  async function countFilm(c: Clip) {
    setClip(c); setCount(null); setErr(null); setVideo({ status: "pending" });
    setStep("counting");
    const v = await checkVideo(c, months);
    setVideo(v);
    if (v.status === "done" && v.bpm != null && (v.sure ?? 0) >= LIMITS.minSure) return save({ bpm: Math.round(v.bpm), by: "video", sure: v.sure });
    setStep("unclear");
  }
  const filmAgain = () => { setClip(null); setCount(null); setErr(null); setStep("film"); };
  const toggle = <X extends string>(list: X[], id: X) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const body = () => {
    // ================================================================ 1. danger signs
    if (step === "danger") return (
      <StepCard testId="heart-danger">
        <StepHead n={1} step={B.stepSigns} title={B.dangerTitle} />
        <div className="space-y-2">
          {HEART_DANGERS.map((id) => <CheckRow key={id} danger on={dangers.includes(id)} label={dangerLabel(id)} testId={`heart-danger-${id}`} onToggle={() => setDangers((x) => toggle(x, id))} />)}
        </div>
        {dangers.length > 0
          ? <EmergencyNow onRecord={() => save({ bpm: null, by: "video" })} testId="heart-emergency" recordTestId="heart-record-danger" />
          : <Button full size="lg" className="mt-4 py-2" onClick={() => setStep("changes")} data-testid="heart-none"><T s={B.noneOfThese} variant="stack" /></Button>}
      </StepCard>
    );

    // ================================================================ 2. what is new or worse
    if (step === "changes") {
      const now = ticked();
      return (
        <StepCard testId="heart-changes">
          <StepHead n={2} step={H.stepChanges} title={past.length ? H.changesTitle : H.changesFirst} />
          <div className="space-y-2">
            {HEART_SIGNS.map((s) => <CheckRow key={s.id} on={signs.includes(s.id)} label={signLabel(s.id, months)} testId={`heart-sign-${s.id}`} onToggle={() => setSigns((x) => toggle(x, s.id))} />)}
            <CheckRow on={fever} label={H.fever} testId="heart-fever" onToggle={() => setFever((x) => !x)} />
          </div>
          {now === "emergency" ? (
            <EmergencyNow onRecord={() => save({ bpm: null, by: "video" })} testId="heart-emergency" recordTestId="heart-record-danger" />
          ) : (
            <>
              <TextField className="mt-4" label={<T s={H.weight} />} value={weightText} inputMode="decimal" autoComplete="off" dir="ltr" maxLength={12} data-testid="heart-weight"
                onChange={(e) => { setWeightText(e.target.value); setWeightAsk(null); }}
                hint={lastWeight ? <T s={fmt(H.weightLast, { kg: lastWeight.weightKg!, date: fmtDate(lastWeight.at, langs, { day: "numeric", month: "short" }) })} /> : undefined}
                error={weightAsk ? <T s={weightAsk.s} /> : undefined} />
              <Button full size="lg" className="mt-4 py-2" onClick={leaveChanges} data-testid="heart-continue">
                <T s={signs.length || fever || weightText.trim() ? S.common.continue : H.nothingNew} variant="stack" />
              </Button>
            </>
          )}
        </StepCard>
      );
    }

    // ================================================================ 3. the film
    if (step === "film") {
      const today = ticked() === "today";
      return (
        <div className="space-y-4">
          {today && (
            <section className="alert-panel flex items-start gap-3 rounded-[22px] p-4" role="alert" data-testid="heart-already">
              <CircleAlert size={22} className="mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-headline"><T s={fmt(heart ? H.rTodayHeart : H.rToday, { name })} /></div>
                <div className="text-subhead"><T s={H.alreadyToday} variant="block" /></div>
              </div>
            </section>
          )}
          <StepCard testId="heart-film">
            <StepHead n={3} step={B.stepRecord} title={B.measureTitle} />
            <div className="font-semibold"><T s={fmt(H.asleepQ, { name })} /></div>
            <div role="radiogroup" aria-label={tx(fmt(H.asleepQ, { name }))} className="mt-2 flex flex-wrap gap-2">
              {([[true, H.asleepYes, Moon, "heart-asleep"], [false, H.asleepNo, Sun, "heart-awake"]] as const).map(([v, label, Icon, id]) => (
                <button key={id} type="button" role="radio" aria-checked={asleep === v} onClick={() => setAsleep(v)} data-testid={id}
                  className={cx("press flex min-h-13 flex-[1_1_7rem] items-center justify-center gap-2 rounded-2xl border px-3 py-2 font-semibold", asleep === v ? "chip-on" : "chip")}>
                  <Icon size={18} className="shrink-0" aria-hidden="true" /><T s={label} />
                </button>
              ))}
            </div>
            {asleep === false && <div className="mt-3 text-subhead text-ink-2" data-testid="heart-awake-note"><T s={H.awakeNote} variant="block" /></div>}
          </StepCard>
          {asleep != null && (
            <BreathCapture mode={mode} onMode={setMode} onClip={countFilm} onError={setErr} count={count} onCount={setCount} onDone={() => { if (count?.bpm != null) save({ bpm: count.bpm, by: "parent" }); }}
              head={null} body={H.filmBody} tips={[asleep ? H.tipAfter : B.tipCalm, H.tipLying, B.tipChest]} />
          )}
          {err && <ErrorLine s={err} />}
          {(signs.length > 0 || fever || weight != null) && (
            <div className="text-center"><button type="button" onClick={() => save({ bpm: null, by: "video" })} className="press min-h-11 rounded-xl px-3 text-subhead font-medium text-ink-2 underline" data-testid="heart-no-film"><T s={H.noFilm} /></button></div>
          )}
        </div>
      );
    }

    if (step === "counting" || step === "saving") return (
      <StepCard className="flex flex-col items-center gap-3 p-6 text-center" testId={`heart-${step}`}>
        <LoaderCircle size={32} className="animate-spin text-tint" aria-hidden="true" />
        <div className="text-headline" role="status"><T s={step === "counting" ? H.counting : S.child.saving} variant="stack" /></div>
        {step === "counting" && <div className="text-subhead text-ink-2"><T s={H.countingBody} variant="block" /></div>}
      </StepCard>
    );

    // ================================================================ the video couldn't be counted
    if (step === "unclear") {
      const failed = video?.status === "failed";
      return (
        <StepCard testId="heart-unclear">
          <StepHead n={3} step={B.stepRecord} title={failed ? H.failed : H.unclear} />
          <div className="text-subhead text-ink-body"><T s={failed ? H.failedBody : H.unclearBody} variant="block" /></div>
          <div className="mt-4 flex flex-col gap-2">
            {failed ? (
              <>
                <Button full onClick={() => { setCount(null); setStep("count"); }} icon={<Hand size={18} aria-hidden="true" />} data-testid="heart-count-myself"><T s={H.countMyself} /></Button>
                <Button full variant="tinted" onClick={() => clip && countFilm(clip)} icon={<RotateCcw size={18} aria-hidden="true" />} data-testid="heart-retry"><T s={S.common.retry} /></Button>
              </>
            ) : (
              <>
                <Button full onClick={filmAgain} icon={<Video size={18} aria-hidden="true" />} data-testid="heart-film-again"><T s={H.filmAgain} /></Button>
                <Button full variant="tinted" onClick={() => { setCount(null); setStep("count"); }} icon={<Hand size={18} aria-hidden="true" />} data-testid="heart-count-myself"><T s={H.countMyself} /></Button>
              </>
            )}
            {(signs.length > 0 || fever || weight != null) && <Button full variant="plain" onClick={() => save({ bpm: null, by: "video" })} data-testid="heart-no-film"><T s={H.noFilm} /></Button>}
          </div>
        </StepCard>
      );
    }

    // ================================================================ the parent counts from the film
    if (step === "count" && clip) return (
      <StepCard testId="heart-count">
        <StepHead n={4} step={B.stepCount} title={B.countTitle} />
        <div className="text-subhead text-ink-2"><T s={B.countBody} variant="block" /></div>
        <ReplayCount clip={clip} count={count} onCount={setCount} onDone={() => { if (count?.bpm != null) save({ bpm: count.bpm, by: "parent" }, !!outcome); }}
          footer={(counting) => !counting && !count && (
            <div className="mt-5 border-t border-line pt-3 text-subhead">
              {outcome?.again === "count"
                ? <div className="font-semibold text-ink"><T s={months < 2 ? H.rCantCountYoung : H.rCantCount} variant="block" /></div>
                : <button type="button" onClick={filmAgain} className="press min-h-11 rounded-xl px-2 font-medium text-tint" data-testid="heart-film-again"><T s={H.filmAgain} /></button>}
            </div>
          )} />
      </StepCard>
    );

    // ================================================================ 4. the result
    if (!outcome) return null;
    const o = outcome, concern = isConcern(o.level) ? o.level : null;
    const notes: Msg[] = [
      ...o.reasons.flatMap((r) => (r.code === "bit_faster" ? [fmt(H.nBitFaster, { usual: Math.round(r.usual), days: LIMITS.nextAfterRise })] : r.code === "slower_once" ? [fmt(H.nSlowerOnce, { usual: Math.round(r.usual), name })] : [])),
      ...o.notes.map((n) => ({ awake: H.nAwake, fever: fmt(H.nFever, { name }), cold: H.nCold, second_lower: H.nSecondLower })[n]),
    ];
    const ask = o.level === "today" ? H.askToday : o.level === "soon" ? H.askSoon : null;
    return (
      <div className="space-y-4" data-testid="heart-result" data-level={o.level}>
        {concern ? (
          <ConcernBox level={concern} by={o.by} reasons={o.reasons} child={child} ageMonths={months} name={name} heart={heart} testId="heart-concern">
            {o.again === "count" && clip && <Button onClick={() => { setCount(null); setStep("count"); }} icon={<Hand size={18} aria-hidden="true" />} data-testid="heart-count-again"><T s={B.countFromRecording} /></Button>}
          </ConcernBox>
        ) : (
          <section className="card flex items-start gap-3 p-4" role="status" data-testid="heart-saved">
            <CircleCheck size={24} className="mt-0.5 shrink-0 text-tint" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="text-headline"><T s={o.level === "learning" ? fmt(H.rLearning, { n: Math.min(o.learned, LIMITS.learnFrom), of: LIMITS.learnFrom }) : S.common.saved} /></h2>
              {o.level === "learning" && <div className="text-subhead text-ink-2"><T s={fmt(H.rLearningBody, { of: LIMITS.learnFrom, name })} variant="block" /></div>}
            </div>
          </section>
        )}
        {notes.length > 0 && (
          <ul className="card space-y-2 p-4 text-subhead" data-testid="heart-notes">
            {notes.map((n, i) => <li key={i} className="flex items-start gap-2"><CircleAlert size={17} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" /><div className="min-w-0 flex-1"><T s={n} variant="block" /></div></li>)}
          </ul>
        )}
        {o.bpm != null && (
          <dl className="card divide-y divide-line overflow-hidden p-0 text-subhead" data-testid="heart-numbers">
            <div className="flex flex-wrap justify-between gap-2 px-4 py-3"><dt className="text-ink-2"><T s={H.count} /></dt><dd className="font-semibold"><T s={fmt(B.perMinute, { n: o.bpm })} /></dd></div>
            {asleep && <div className="flex flex-wrap justify-between gap-2 px-4 py-3"><dt className="text-ink-2"><T s={fmt(H.usualFor, { name })} /></dt><dd className="font-semibold"><T s={usualMsg(o.usual, o.learned)} /></dd></div>}
            <div className="flex flex-wrap justify-between gap-2 px-4 py-3"><dt className="text-ink-2"><T s={B.fastAtAge} /></dt><dd className="font-semibold"><T s={fmt(B.orMore, { n: o.limit })} /></dd></div>
          </dl>
        )}
        <div className="space-y-1.5 px-1 text-footnote text-ink-2">
          <div data-testid="heart-never"><T s={H.never} variant="block" /></div>
          {!concern && <div className="font-semibold text-ink" data-testid="heart-next"><T s={fmt(H.nextFilm, { date: fmtDate(o.next, langs, { weekday: "long", day: "numeric", month: "long" }) })} /></div>}
          {o.saved === "yes" ? <div className="font-semibold text-tint" data-testid="heart-saved-line"><T s={B.savedRecord} /></div>
            : <div className="font-semibold text-ink" data-testid="heart-offline"><T s={o.saved === "later" ? B.offlineQueued : H.notSaved} variant="block" /></div>}
        </div>
        <div className="flex flex-col gap-2">
          {ask && <ButtonLink href={`/sage?q=${encodeURIComponent(ask[langs[0]] || ask.en)}`} variant="tinted" className="py-2 text-start" icon={<MessageCircleHeart size={18} className="shrink-0" aria-hidden="true" />} data-testid="heart-ask-sage"><T s={B.askSage} /></ButtonLink>}
          {concern && concern !== "recheck" && <ButtonLink href={`/child/${child.id}/heart/doctor`} variant="tinted" className="py-2 text-start" icon={<FileText size={18} className="shrink-0" aria-hidden="true" />} data-testid="heart-doctor-page"><T s={H.doctorPage} /></ButtonLink>}
          {concern && clip && (
            <ButtonLink href={clip.url} variant="ghost" className="py-2 text-start" icon={<Download size={18} className="shrink-0" aria-hidden="true" />} download={`breathing-${new Date().toISOString().slice(0, 10)}.${clip.blob.type.includes("mp4") ? "mp4" : "webm"}`}><T s={B.saveVideo} /></ButtonLink>
          )}
          <ButtonLink href={`/child/${child.id}?tab=breathing`} variant={concern ? "ghost" : "primary"} className="py-2 text-start" icon={<HeartPulse size={18} className="shrink-0" aria-hidden="true" />} data-testid="heart-back"><T s={H.backTo} /></ButtonLink>
        </div>
      </div>
    );
  };
  return <div ref={top} className="scroll-mt-20">{body()}</div>;
}
