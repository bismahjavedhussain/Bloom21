"use client";
import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Flag, LoaderCircle } from "lucide-react";
import type { Lang, Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/TextField";
import { cx } from "@/components/ui/cx";

const G = S.sage;
const REASONS: { id: "wrong" | "unsafe" | "offensive" | "other"; label: Msg }[] = [
  { id: "wrong", label: G.reportWrong },
  { id: "unsafe", label: G.reportUnsafe },
  { id: "offensive", label: G.reportOffensive },
  { id: "other", label: G.reportOther },
];

/**
 * "Report" under a Sage answer (Google Play's AI-generated content policy: a family can flag an AI answer without
 * leaving the app). A sheet asks why, then /api/answer-report saves it for registry admins (/admin).
 */
export function ReportAnswer({ answer, question, lang, conversationId }: { answer: string; question?: string; lang: Lang; conversationId?: string | null }) {
  const tx = useTx();
  const noteId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Msg | null>(null);
  const [sent, setSent] = useState(false);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!reason || busy) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/answer-report", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, note, question, answer, lang, conversationId }),
      });
      if (!res.ok) return setError(res.status === 429 ? G.reportTooMany : G.reportFailed);
      setSent(true); setOpen(false);
    } catch {
      setError(G.reportFailed);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <span className="inline-flex min-h-11 items-center gap-1.5 px-2 text-footnote font-semibold text-ink-2" role="status" data-testid="answer-reported">
        <Check size={15} aria-hidden="true" /><T s={G.reportSent} />
      </span>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-testid="answer-report" aria-label={tx(G.reportAnswerLabel)} title={tx(G.reportAnswerLabel)}
        className="press inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-subhead font-semibold text-ink-2 hover:bg-grouped hover:text-alert-ink">
        <Flag size={16} aria-hidden="true" /><T s={G.reportAnswer} />
      </button>
      {/* In a portal: the answer card's entrance animation (a transform) would pin a fixed sheet to the card, off screen */}
      {open && createPortal(<Sheet open={open} onClose={() => setOpen(false)} title={<T s={G.reportTitle} />} closeLabel={tx(S.common.close)}>
        <form onSubmit={send} className="space-y-4" data-testid="answer-report-sheet">
          <p className="text-subhead text-ink-2"><T s={G.reportIntro} /></p>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-subhead font-semibold"><T s={G.reportWhy} /></legend>
            {REASONS.map((r) => (
              <label key={r.id} className={cx("press flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] px-4 py-2.5", reason === r.id ? "bg-sky-tint ring-2 ring-tint" : "bg-grouped")}>
                <input type="radio" name="reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} className="h-5 w-5 shrink-0 accent-[var(--tint)]" data-testid={`report-reason-${r.id}`} />
                <span className="min-w-0 flex-1"><T s={r.label} /></span>
              </label>
            ))}
          </fieldset>
          <div className="space-y-1.5">
            <label htmlFor={noteId} className="block text-subhead font-semibold"><T s={G.reportNote} /></label>
            <textarea id={noteId} value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} dir="auto" data-testid="report-note"
              className={cx(inputClass(), "resize-none leading-snug")} />
          </div>
          {error && <p role="alert" className="rounded-xl bg-alert-tint p-2.5 text-subhead text-alert-ink"><T s={error} /></p>}
          <Button type="submit" full variant="primary" disabled={!reason || busy} data-testid="report-send"
            icon={busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <Flag size={18} aria-hidden="true" />}>
            <T s={G.reportSend} />
          </Button>
        </form>
      </Sheet>, document.body)}
    </>
  );
}
