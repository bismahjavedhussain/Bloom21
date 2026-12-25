"use client";
import { Info, LoaderCircle, Mic, MicOff, Square, X } from "lucide-react";
import type { Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { cx } from "@/components/ui/cx";
import { formMicMessage, micHint, micMessage, noVoiceTyping } from "@/components/voiceMessages";
import type { useVoiceInput } from "@/components/useVoiceInput";

type Voice = ReturnType<typeof useVoiceInput>;
const G = S.sage;

/**
 * The round mic button: soft sage when idle (solid sage green with `solid`, as in Sage's composer, where it is the
 * only voice control), dark sage with a stop square (and a loudness ring when recording) while listening, a spinner
 * while the server writes it down. `label` and `idle` (colours) are for a mic outside Sage.
 */
export function MicButton({ v, disabled, idPrefix = "", size = 44, solid = false, label: idleLabel = G.speak, idle }: { v: Voice; disabled?: boolean; idPrefix?: string; size?: number; solid?: boolean; label?: Msg; idle?: string }) {
  const tx = useTx();
  const on = v.phase === "listening" || v.phase === "recording" || v.phase === "starting";
  const label = v.phase === "listening" ? G.listening : v.phase === "starting" ? G.micStarting : v.phase === "recording" ? G.micRecording : v.phase === "transcribing" ? G.micTranscribing : idleLabel;
  return (
    <button type="button" onClick={v.start} disabled={!v.available || v.phase === "transcribing" || (!!disabled && !on)}
      aria-label={tx(label)} aria-pressed={on} data-testid={`${idPrefix}sage-mic`} data-phase={v.phase}
      className={cx("press relative grid shrink-0 place-items-center rounded-full disabled:opacity-40", on ? "listening bg-sage-ink text-on-sage" : idle ? idle : solid ? "btn-grad" : "bg-sage-tint text-sage-ink")}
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

/** The lines under a composer: what the mic is doing, why it can't, or why it stopped. `form`: the words fit a form, not Sage. */
export function MicStatus({ v, micLang, idPrefix = "", form = false }: { v: Voice; micLang: "ur" | "en"; idPrefix?: string; form?: boolean }) {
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
      {!v.available && <span className="w-full text-warn" data-testid={`${idPrefix}no-mic`}><T s={form ? S.child.noVoice : noVoiceTyping(v.kind)} /></span>}
      {hint && <span className="w-full text-ink-2" data-testid={`${idPrefix}mic-hint`}><T s={form ? S.child.noVoice : hint} /></span>}
      {v.problem && (
        <div role="alert" data-testid={`${idPrefix}mic-problem`} data-problem={v.problem.problem}
          className={cx("flex w-full items-start gap-2 rounded-2xl px-3 py-2 text-subhead text-ink", info ? "bg-sky-tint" : "bg-warn-tint")}>
          {info ? <Info size={16} className="mt-1 shrink-0 text-tint" aria-hidden="true" /> : <MicOff size={16} className="mt-1 shrink-0 text-warn" aria-hidden="true" />}
          <div className="min-w-0 flex-1"><T s={form ? formMicMessage(v.problem.problem) : micMessage(v.problem.problem, v.problem.code, v.kind, v.problem.lang)} variant="stack" /></div>
          <button type="button" onClick={v.clearProblem} aria-label={tx(S.common.close)} data-testid={`${idPrefix}mic-problem-close`}
            className="press -me-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-2"><X size={16} aria-hidden="true" /></button>
        </div>
      )}
    </>
  );
}
