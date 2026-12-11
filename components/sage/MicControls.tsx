"use client";
import { Info, LoaderCircle, Mic, MicOff, Square, X } from "lucide-react";
import { LANG_META } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { cx } from "@/components/ui/cx";
import { micHint, micMessage, noVoiceTyping } from "@/components/voiceMessages";
import type { useVoiceInput } from "@/components/useVoiceInput";

type Voice = ReturnType<typeof useVoiceInput>;
const G = S.sage;

/** The round mic button: sky when idle, coral (pulsing, with a loudness ring when recording) while listening, a spinner while the server writes it down. */
export function MicButton({ v, disabled, idPrefix = "", size = 44 }: { v: Voice; disabled?: boolean; idPrefix?: string; size?: number }) {
  const tx = useTx();
  const on = v.phase === "listening" || v.phase === "recording" || v.phase === "starting";
  const label = v.phase === "listening" ? G.listening : v.phase === "starting" ? G.micStarting : v.phase === "recording" ? G.micRecording : v.phase === "transcribing" ? G.micTranscribing : G.speak;
  return (
    <button type="button" onClick={v.start} disabled={!v.available || v.phase === "transcribing" || (!!disabled && !on)}
      aria-label={tx(label)} aria-pressed={on} data-testid={`${idPrefix}sage-mic`} data-phase={v.phase}
      className={cx("press relative grid shrink-0 place-items-center rounded-full disabled:opacity-40", on ? "listening bg-sage-ink text-on-sage" : "bg-sage-tint text-sage-ink")}
      style={{ width: size, height: size }}>
      {v.phase === "recording" && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full ring-4 ring-sage/40 transition-transform duration-100"
          style={{ transform: `scale(${1 + v.level * 0.45})` }} />
      )}
      {v.phase === "transcribing" || v.phase === "starting" ? <LoaderCircle size={20} className="animate-spin" aria-hidden="true" />
        : on ? <Square size={18} aria-hidden="true" /> : <Mic size={22} aria-hidden="true" />}
    </button>
  );
}

/**
 * Sage's main voice control (MASTER.md v3): a big labelled pill at the start of the composer, far from Send, so a
 * tired parent holding a baby can find it and can't hit Send by mistake. Sage green when ready; soft rings and
 * "Stop" while listening; a spinner while the server writes the words down. The label is in the main language.
 */
export function SpeakButton({ v, disabled, idPrefix = "" }: { v: Voice; disabled?: boolean; idPrefix?: string }) {
  const tx = useTx();
  const main = useLangs()[0] ?? "en";
  const on = v.phase === "listening" || v.phase === "recording" || v.phase === "starting";
  const label = v.phase === "listening" ? G.listening : v.phase === "starting" ? G.micStarting : v.phase === "recording" ? G.micRecording : v.phase === "transcribing" ? G.micTranscribing : G.speak;
  const shown = on ? G.stop : G.speakBig;
  return (
    <button type="button" onClick={v.start} disabled={!v.available || v.phase === "transcribing" || (!!disabled && !on)}
      aria-label={tx(label)} aria-pressed={on} data-testid={`${idPrefix}sage-mic`} data-phase={v.phase}
      className={cx("press relative inline-flex h-14 shrink-0 items-center justify-center gap-2 rounded-full pe-5 ps-4 text-[1.02rem] font-extrabold transition-[background-color,box-shadow] duration-300 disabled:opacity-40",
        on ? "speak-on bg-sage-ink text-on-sage" : "btn-grad")}>
      {v.phase === "recording" && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full ring-4 ring-sage/40 transition-transform duration-100"
          style={{ transform: `scale(${1 + v.level * 0.25})` }} />
      )}
      {v.phase === "transcribing" || v.phase === "starting" ? <LoaderCircle size={22} className="animate-spin" aria-hidden="true" />
        : on ? <Square size={18} fill="currentColor" aria-hidden="true" /> : <Mic size={23} strokeWidth={2.1} aria-hidden="true" />}
      <span lang={LANG_META[main].htmlLang} aria-hidden="true" style={main === "ur" ? { fontFamily: "var(--font-urdu)" } : undefined}>{shown[main]}</span>
    </button>
  );
}

/** The lines under a composer: what the mic is doing, why it can't, or why it stopped. */
export function MicStatus({ v, micLang, idPrefix = "" }: { v: Voice; micLang: "ur" | "en"; idPrefix?: string }) {
  const tx = useTx();
  const hint = v.available && !v.problem && v.phase === "idle" ? micHint(v.kind, micLang, v.recorder) : null;
  const info = v.problem?.problem === "useRecorder";
  return (
    <>
      {v.phase === "listening" && <span className="w-full font-semibold text-sage-ink"><T s={G.listening} /></span>}
      {v.phase === "starting" && <span className="w-full font-semibold text-ink-2" role="status"><T s={G.micStarting} /></span>}
      {v.phase === "recording" && (
        <span className="w-full">
          <span className="block font-semibold text-sage-ink"><T s={G.micRecording} /></span>
          <span className="block text-ink-2" data-testid={`${idPrefix}mic-privacy`}><T s={G.micPrivacy} /></span>
        </span>
      )}
      {v.phase === "transcribing" && <span className="w-full font-semibold text-tint" role="status"><T s={G.micTranscribing} /></span>}
      {!v.available && <span className="w-full text-warn" data-testid={`${idPrefix}no-mic`}><T s={noVoiceTyping(v.kind)} /></span>}
      {hint && <span className="w-full text-ink-2" data-testid={`${idPrefix}mic-hint`}><T s={hint} /></span>}
      {v.problem && (
        <div role="alert" data-testid={`${idPrefix}mic-problem`} data-problem={v.problem.problem}
          className={cx("flex w-full items-start gap-2 rounded-2xl px-3 py-2 text-subhead text-ink", info ? "bg-sky-tint" : "bg-warn-tint")}>
          {info ? <Info size={16} className="mt-1 shrink-0 text-tint" aria-hidden="true" /> : <MicOff size={16} className="mt-1 shrink-0 text-warn" aria-hidden="true" />}
          <div className="min-w-0 flex-1"><T s={micMessage(v.problem.problem, v.problem.code, v.kind, v.problem.lang)} variant="stack" /></div>
          <button type="button" onClick={v.clearProblem} aria-label={tx(S.common.close)} data-testid={`${idPrefix}mic-problem-close`}
            className="press -me-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-2"><X size={16} aria-hidden="true" /></button>
        </div>
      )}
    </>
  );
}
