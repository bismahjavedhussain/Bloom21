"use client";
import { CheckCircle2, Trash2 } from "lucide-react";
import { useState } from "react";
import { S } from "@/lib/i18n/strings";
import { fmt, type Msg } from "@/lib/i18n";

import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { T, useTx } from "@/components/i18n/T";
import { KEYS } from "@/components/storage";

const L = S.legal;

/** Everything personal this phone keeps for the account (components/storage.ts), removed after deleting it. */
function clearThisPhone() {
  try {
    const drop: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      if (k === KEYS.pendingQuestions || k === KEYS.outbox || k.startsWith("b21_steps_") || k.startsWith("b21_seen_")) drop.push(k);
    }
    drop.forEach((k) => localStorage.removeItem(k));
    sessionStorage.removeItem(KEYS.sageOpen);
    sessionStorage.removeItem(KEYS.breathLast);
  } catch { /* storage blocked: nothing kept there either */ }
}

/** What is deleted and what stays, the confirmation, and the button. Used in the Settings sheet and on /delete-account.
 *  heartOn: the heart watch is switched on, so the list names it. */
export function DeleteAccountForm({ heartOn, onCancel }: { heartOn: boolean; onCancel?: () => void }) {
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Msg | null>(null);
  const [done, setDone] = useState(false);

  async function remove() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/me", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "delete" }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.ok) {
        clearThisPhone();
        setDone(true);
        setTimeout(() => window.location.assign("/welcome"), 2500);
        return;
      }
      setErr(j.code === "demo_account" ? L.deleteDemo : L.deleteFailed);
    } catch {
      setErr(L.deleteFailed);
    }
    setBusy(false);
  }

  if (done) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-2xl bg-sage-tint p-4 font-semibold" data-testid="delete-done">
        <CheckCircle2 size={20} aria-hidden="true" className="shrink-0" /><T s={L.deleteDone} />
      </p>
    );
  }
  return (
    <div className="space-y-4" data-testid="delete-account-form">
      <T s={L.deleteIntro} variant="block" className="font-semibold" />
      <div className="card-2 space-y-1 p-3">
        <p className="text-subhead font-bold text-alert-ink"><T s={L.deleteGone} /></p>
        <T s={fmt(L.deleteGoneList, { heart: heartOn ? L.deleteToo : "" })} variant="block" className="text-subhead" />
      </div>
      <div className="card-2 space-y-1 p-3">
        <p className="text-subhead font-bold"><T s={L.deleteKept} /></p>
        <T s={L.deleteKeptList} variant="block" className="text-subhead" />
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-surface p-3 shadow-[var(--shadow-card)]">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--alert)]" data-testid="delete-confirm" />
        <span className="text-subhead"><T s={L.deleteConfirmLabel} variant="stack" /></span>
      </label>
      {err && <p role="alert" className="text-subhead font-medium text-alert-ink" data-testid="delete-error"><T s={err} /></p>}
      <Button variant="danger" size="lg" full disabled={!agreed || busy} onClick={remove} icon={<Trash2 size={18} aria-hidden="true" />} data-testid="delete-submit">
        <T s={L.deleteButton} />
      </Button>
      {onCancel && (
        <Button variant="plain" full onClick={onCancel} data-testid="delete-cancel"><T s={L.deleteCancel} /></Button>
      )}
    </div>
  );
}

/** Settings → Delete account: a row that opens the sheet. */
export function DeleteAccountRow({ heartOn }: { heartOn: boolean }) {
  const [open, setOpen] = useState(false);
  const tx = useTx();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="card press flex min-h-13 w-full items-center justify-center gap-2 p-3 font-semibold text-alert-ink" data-testid="delete-account">
        <Trash2 size={18} aria-hidden="true" /><T s={L.deleteTitle} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={<T s={L.deleteTitle} />} closeLabel={tx(L.deleteCancel)}>
        <DeleteAccountForm heartOn={heartOn} onCancel={() => setOpen(false)} />
      </Sheet>
    </>
  );
}
