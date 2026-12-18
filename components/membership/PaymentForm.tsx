"use client";
import { useState } from "react";
import { Check, Copy, CreditCard, ExternalLink, Gift, Landmark } from "lucide-react";
import { fmt, type Msg } from "@/lib/i18n";
import type { PaymentConfig } from "@/lib/membership";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { Button, buttonClass } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { TextField } from "@/components/ui/TextField";

const M = S.membership;
export type PaymentChoice = { collabCode: string } | { method: "card" | "bank"; reference: string };
export type PaymentErrors = { code?: Msg | null; reference?: Msg | null; form?: Msg | null };

/** 2000 → "2,000" (digits stay Western, as everywhere in Bloom 21). */
export const pkr = (n: number) => n.toLocaleString("en-US");
const REF_RE = /^[\p{L}\p{N}][\p{L}\p{N} \-/#.:_]{3,59}$/u; // as lib/membership.ts cleanReference

function Soon({ s }: { s: Msg }) {
  return <p className="rounded-2xl bg-sun-tint p-3 text-subhead" role="status" data-testid="pay-soon"><T s={s} variant="stack" /></p>;
}

/**
 * The payment step (lib/membership.ts): the monthly fee; during the pilot, "Free during the pilot: use code …"
 * (PILOT_CODE); "Do you have a collaboration code for free access?" (ticked,
 * only the code is asked and payment is skipped); otherwise card (the partner's own page, then the receipt number)
 * or bank transfer (the account details, then the transaction ID). A method the server hasn't set up says "opens soon".
 * `mode`: "join" (sign-up: the button creates the account) or "pay" (/membership: renew, or pay for the first month).
 */
export function PaymentForm({ config, busy, errors, onSubmit, mode }: {
  config: PaymentConfig; busy: boolean; errors?: PaymentErrors; onSubmit: (c: PaymentChoice) => void; mode: "join" | "pay";
}) {
  const tx = useTx();
  const [hasCode, setHasCode] = useState(false);
  const [code, setCode] = useState("");
  const [method, setMethod] = useState<"card" | "bank">(config.bank || !config.card ? "bank" : "card");
  const [reference, setReference] = useState("");
  const [local, setLocal] = useState<PaymentErrors>({});
  const [copied, setCopied] = useState(false);
  const amount = pkr(config.feePkr);
  const anyMethod = !!(config.card || config.bank);
  const open = method === "card" ? !!config.card : !!config.bank;
  // the server's answer shows until the family changes the field
  const err = (k: keyof PaymentErrors) => local[k] ?? errors?.[k] ?? null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (hasCode) {
      if (!code.trim()) { setLocal({ code: M.errCodeEmpty }); return; }
      setLocal({});
      onSubmit({ collabCode: code.trim() });
      return;
    }
    if (!open) { setLocal({ form: anyMethod ? M.errUnavailable : M.noMethods }); return; }
    if (!REF_RE.test(reference.replace(/\s+/g, " ").trim())) { setLocal({ reference: M.errReference }); return; }
    setLocal({});
    onSubmit({ method, reference: reference.trim() });
  }

  async function copyIban(iban: string) {
    try { await navigator.clipboard.writeText(iban.replace(/\s+/g, "")); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the family can select it by hand */ }
  }

  const label = hasCode ? (mode === "join" ? M.submitJoin : M.submitCode) : M.submitPay;
  return (
    <form onSubmit={submit} noValidate className="space-y-4" data-testid="payment-form">
      <div className="rounded-2xl bg-sage-tint p-4 text-center">
        <div className="text-footnote font-semibold text-ink-2"><T s={M.title} /></div>
        <div className="mt-0.5 text-title-2 font-extrabold" data-testid="pay-fee"><T s={fmt(M.fee, { amount })} /></div>
        <p className="mt-1 text-footnote text-ink-2"><T s={M.feeHint} variant="stack" /></p>
      </div>

      {config.pilotCode && (
        <div className="rounded-2xl bg-sky-tint p-3" data-testid="pay-pilot">
          <p className="flex items-center gap-2 text-subhead font-extrabold"><Gift size={18} aria-hidden="true" className="shrink-0" /><T s={M.pilotTitle} /></p>
          <p className="mt-1 text-subhead"><T s={fmt(M.pilotBody, { code: config.pilotCode })} variant="stack" /></p>
        </div>
      )}

      <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-surface p-3 shadow-[var(--shadow-card)]">
        <input type="checkbox" checked={hasCode} onChange={(e) => { setHasCode(e.target.checked); setLocal({}); }}
          className="mt-1 h-5 w-5 shrink-0 accent-[var(--tint)]" data-testid="pay-has-code" />
        <span className="text-subhead font-semibold"><T s={M.hasCode} variant="stack" /></span>
      </label>

      {hasCode ? (
        <TextField label={<T s={M.codeLabel} />} hint={<T s={M.codeHint} />} error={err("code") && <T s={err("code")!} />}
          value={code} onChange={(e) => { setCode(e.target.value.slice(0, 20)); setLocal((l) => ({ ...l, code: null })); }}
          inputMode="numeric" autoComplete="off" maxLength={20} dir="ltr" data-testid="pay-code" inputClassName="text-center tracking-[0.3em]" />
      ) : anyMethod ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-subhead font-semibold"><T s={M.payHow} /></p>
            <Segmented label={tx(M.payHow)} value={method} onChange={(v) => { setMethod(v); setLocal({}); }}
              options={[
                { value: "card", label: <span className="inline-flex items-center gap-1.5"><CreditCard size={16} aria-hidden="true" /><T s={M.card} /></span>, testId: "pay-card" },
                { value: "bank", label: <span className="inline-flex items-center gap-1.5"><Landmark size={16} aria-hidden="true" /><T s={M.bank} /></span>, testId: "pay-bank" },
              ]} />
          </div>

          {method === "card" && (config.card ? (
            <div className="space-y-3">
              <p className="text-subhead"><T s={fmt(M.cardIntro, { amount })} variant="stack" /></p>
              <a href={config.card.url} target="_blank" rel="noopener noreferrer" data-testid="pay-card-link"
                className={buttonClass({ variant: "tinted", full: true })}>
                <ExternalLink size={18} aria-hidden="true" /><T s={M.cardButton} />
              </a>
            </div>
          ) : <Soon s={M.cardSoon} />)}

          {method === "bank" && (config.bank ? (
            <div className="space-y-3">
              <p className="text-subhead"><T s={fmt(M.bankIntro, { amount })} variant="stack" /></p>
              <dl className="divide-y divide-line rounded-2xl bg-surface px-3 shadow-[var(--shadow-card)]" data-testid="pay-bank-details">
                {config.bank.name && (
                  <div className="flex items-baseline justify-between gap-3 py-2.5">
                    <dt className="text-footnote text-ink-2"><T s={M.bankName} /></dt><dd className="text-end font-semibold" dir="auto">{config.bank.name}</dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-footnote text-ink-2"><T s={M.bankTitle} /></dt><dd className="text-end font-semibold" dir="auto">{config.bank.title}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-footnote text-ink-2"><T s={M.bankIban} /></dt>
                  <dd className="flex min-w-0 items-center gap-2">
                    <span className="break-all font-mono font-semibold" dir="ltr" data-testid="pay-iban">{config.bank.iban}</span>
                    <button type="button" onClick={() => copyIban(config.bank!.iban)} data-testid="pay-copy"
                      className="press inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-grouped px-2.5 text-footnote font-semibold text-ink">
                      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}<T s={copied ? M.copied : M.copy} />
                    </button>
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-footnote text-ink-2"><T s={M.amount} /></dt><dd className="font-semibold"><T s={fmt(M.amountValue, { amount })} /></dd>
                </div>
              </dl>
            </div>
          ) : <Soon s={M.bankSoon} />)}

          {open && (
            <TextField label={<T s={method === "card" ? M.cardRef : M.bankRef} />} hint={<T s={method === "card" ? M.cardRefHint : M.bankRefHint} />}
              error={err("reference") && <T s={err("reference")!} />} value={reference}
              onChange={(e) => { setReference(e.target.value.slice(0, 60)); setLocal((l) => ({ ...l, reference: null })); }}
              autoComplete="off" autoCapitalize="characters" maxLength={60} dir="ltr" data-testid="pay-reference" />
          )}
          {open && <p className="text-footnote text-ink-2"><T s={M.checkNote} variant="stack" /></p>}
        </div>
      ) : <Soon s={M.noMethods} />}

      {err("form") && <p role="alert" className="text-subhead font-medium text-alert-ink" data-testid="pay-error"><T s={err("form")!} /></p>}
      <Button type="submit" size="lg" full disabled={busy || (!hasCode && !open)} data-testid="pay-submit"><T s={label} /></Button>
    </form>
  );
}
