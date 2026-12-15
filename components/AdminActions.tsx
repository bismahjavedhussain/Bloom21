"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Compass, EyeOff, LoaderCircle, ShieldCheck, X } from "lucide-react";
import { fmt, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { Button } from "@/components/ui/Button";

const A = S.admin;

/** Runs the Care Navigator now: it scans every child and queues calls for high-risk ones. */
export function AdminActions() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="tinted" size="sm" disabled={busy} data-testid="run-navigator" className="py-1.5"
        icon={busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <Compass size={16} aria-hidden="true" />}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await fetch("/api/admin/care-scan", { method: "POST" }).then((x) => x.json());
            setMsg(r.error ? A.scanFailed : fmt(A.scanResult, { reminders: r.reminders, high: r.highRisk }));
            router.refresh();
          } catch {
            setMsg(A.scanFailed);
          } finally {
            setBusy(false);
          }
        }}>
        <T s={busy ? A.scanning : A.runNavigator} variant="stack" />
      </Button>
      {msg && <span className="text-footnote text-ink-2" role="status"><T s={msg} /></span>}
    </div>
  );
}

/** Moderator decision on a flagged or reported community message. */
export function ModerationActions({ id }: { id: string }) {
  const router = useRouter();
  const tx = useTx();
  const [busy, setBusy] = useState(false);
  const act = async (action: "hide" | "keep") => {
    setBusy(true);
    try { await fetch(`/api/admin/post/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }); } catch { /* retry on next click */ }
    setBusy(false);
    router.refresh();
  };
  return (
    <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
      <button type="button" disabled={busy} onClick={() => act("hide")} aria-label={tx(A.hideThis)}
        className="press inline-flex min-h-9 items-center gap-1 rounded-xl bg-alert px-3 text-footnote font-semibold text-on-alert disabled:opacity-50">
        <EyeOff size={14} aria-hidden="true" /><T s={A.hide} />
      </button>
      <button type="button" disabled={busy} onClick={() => act("keep")} aria-label={tx(A.keepThis)}
        className="press inline-flex min-h-9 items-center gap-1 rounded-xl bg-grouped px-3 text-footnote font-semibold text-ink disabled:opacity-50">
        <ShieldCheck size={14} aria-hidden="true" /><T s={A.keep} />
      </button>
    </div>
  );
}

/** A registry admin's decision on a family's payment (lib/membership.ts): confirm (one more month) or reject. */
export function PaymentActions({ id }: { id: string }) {
  const router = useRouter();
  const tx = useTx();
  const [busy, setBusy] = useState(false);
  const act = async (action: "confirm" | "reject") => {
    setBusy(true);
    try { await fetch(`/api/admin/payment/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }); } catch { /* retry on next click */ }
    setBusy(false);
    router.refresh();
  };
  return (
    <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
      <button type="button" disabled={busy} onClick={() => act("confirm")} aria-label={tx(A.payConfirmThis)} data-testid="payment-confirm"
        className="press inline-flex min-h-9 items-center gap-1 rounded-xl bg-sage-tint px-3 text-footnote font-semibold text-sage-ink disabled:opacity-50">
        <Check size={14} aria-hidden="true" /><T s={A.payConfirm} />
      </button>
      <button type="button" disabled={busy} onClick={() => act("reject")} aria-label={tx(A.payRejectThis)} data-testid="payment-reject"
        className="press inline-flex min-h-9 items-center gap-1 rounded-xl bg-grouped px-3 text-footnote font-semibold text-ink disabled:opacity-50">
        <X size={14} aria-hidden="true" /><T s={A.payReject} />
      </button>
    </div>
  );
}

/** A registry admin marks a reported Sage answer as dealt with. */
export function AnswerReportDone({ id }: { id: string }) {
  const router = useRouter();
  const tx = useTx();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" disabled={busy} aria-label={tx(A.answerDone)} title={tx(A.answerDone)} data-testid="answer-report-done"
      className="press inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-grouped px-3 text-footnote font-semibold text-ink disabled:opacity-50"
      onClick={async () => {
        setBusy(true);
        try { await fetch(`/api/admin/answer-report/${id}`, { method: "POST" }); } catch { /* retry on next click */ }
        setBusy(false);
        router.refresh();
      }}>
      <Check size={14} aria-hidden="true" /><T s={S.common.done} />
    </button>
  );
}

export function CallbackDone({ id }: { id: string }) {
  const router = useRouter();
  const tx = useTx();
  return (
    <button type="button" aria-label={tx(A.callDone)} title={tx(A.callDone)}
      className="press inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-grouped px-3 text-footnote font-semibold text-ink"
      onClick={async () => {
        try { await fetch(`/api/admin/callback/${id}`, { method: "POST" }); } catch { /* retry on next click */ }
        router.refresh();
      }}>
      <Check size={14} aria-hidden="true" /><T s={S.common.done} />
    </button>
  );
}
