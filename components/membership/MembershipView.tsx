"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, CircleAlert, Clock, Gift, LogOut, Siren, Trash2, type LucideIcon } from "lucide-react";
import { fmt, fmtDate, same, type Msg } from "@/lib/i18n";
import type { MembershipState, PaymentConfig } from "@/lib/membership";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { BloomMark } from "@/components/ui/Brand";
import { ButtonLink } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { PaymentForm, pkr, type PaymentChoice, type PaymentErrors } from "./PaymentForm";

const M = S.membership;
type Latest = { method: "card" | "bank"; amountPkr: number; reference: string; status: string; createdAt: string };
const ERRORS: Record<string, Msg> = {
  bad_reference: M.errReference, method_unavailable: M.errUnavailable, payment_required: M.errUnavailable,
  too_many: S.onboarding.errTooMany,
};

/** /membership: the account's standing, the payment waiting (if any), and the payment form when one is needed. */
export function MembershipView({ state, paidUntil, accessEnds, latest, config, home }: {
  state: MembershipState; paidUntil: string | null; accessEnds: string | null; latest: Latest | null; config: PaymentConfig; home: string;
}) {
  const langs = useLangs();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<PaymentErrors>({});
  const [sent, setSent] = useState(false);
  const [resend, setResend] = useState(false);
  const date = (iso: string | null) => (iso ? fmtDate(iso, langs, { day: "numeric", month: "long", year: "numeric" }) : same("—"));

  const canUse = ["staff", "free", "collab", "active", "grace"].includes(state);
  const paid = state !== "staff" && state !== "free" && state !== "collab";
  const waiting = latest?.status === "pending" && (state === "pending" || state === "active" || state === "grace");
  const status: { icon: LucideIcon; title: Msg; body: Msg; warn?: boolean } = (() => {
    switch (state) {
      case "staff": return { icon: BadgeCheck, title: M.activeTitle, body: M.staffBody };
      case "free": return { icon: Gift, title: M.freeTitle, body: M.freeBody };
      case "collab": return { icon: Gift, title: M.collabTitle, body: M.collabBody };
      case "active": return { icon: BadgeCheck, title: M.activeTitle, body: fmt(M.paidUntil, { date: date(paidUntil) }) };
      case "grace": return { icon: Clock, title: M.activeTitle, body: fmt(M.graceNote, { date: date(paidUntil), end: date(accessEnds) }), warn: true };
      case "pending": return { icon: Clock, title: M.pendingTitle, body: M.pendingBody };
      case "rejected": return { icon: CircleAlert, title: M.rejectedTitle, body: M.rejectedBody, warn: true };
      case "expired": return { icon: CircleAlert, title: M.expiredTitle, body: fmt(M.expiredBody, { date: date(paidUntil) }), warn: true };
      default: return { icon: CircleAlert, title: M.unpaidTitle, body: M.unpaidBody };
    }
  })();
  // The form: always when the account can't be used and nothing is waiting; to renew; or to send a payment again.
  const showForm = paid && (waiting ? resend : true);

  async function pay(choice: PaymentChoice) {
    setBusy(true); setErrors({}); setSent(false);
    try {
      const r = await fetch("/api/membership", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(choice) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (j.code === "bad_collab") setErrors({ code: M.errCodeWrong });
        else if (j.code === "bad_reference") setErrors({ reference: M.errReference });
        else setErrors({ form: ERRORS[j.code] || S.common.serverDown });
        return;
      }
      if (j.plan === "collab") { window.location.assign(home); return; }
      setSent(true); setResend(false);
      router.refresh();
    } catch { setErrors({ form: S.common.serverDown }); } finally { setBusy(false); }
  }

  const Icon = status.icon;
  return (
    <div className="flex flex-1 flex-col" data-testid="membership-page" data-state={state}>
      <div className="rise text-center">
        <BloomMark size={48} className="mx-auto lg:hidden" />
        <h1 className="text-title-1 mt-3"><T s={M.title} /></h1>
      </div>

      <section className={cx("mt-5 rounded-2xl p-4", status.warn ? "bg-sun-tint" : "bg-sage-tint")} data-testid="membership-status">
        <h2 className="flex items-center gap-2 text-headline font-extrabold"><Icon size={20} aria-hidden="true" /><T s={status.title} /></h2>
        <p className="mt-1 text-subhead"><T s={status.body} variant="stack" /></p>
        {(state === "active" || state === "grace") && waiting && <p className="mt-2 text-subhead font-semibold"><T s={M.renewPending} /></p>}
      </section>

      {sent && <p className="mt-3 rounded-2xl bg-sky-tint p-3 text-subhead" role="status" data-testid="membership-sent"><T s={M.sentThanks} variant="stack" /></p>}

      {waiting && latest && (
        <dl className="mt-3 divide-y divide-line rounded-2xl bg-surface px-3 shadow-[var(--shadow-card)]" data-testid="membership-waiting">
          <div className="flex items-baseline justify-between gap-3 py-2.5"><dt className="text-footnote text-ink-2"><T s={M.paidBy} /></dt><dd className="font-semibold"><T s={latest.method === "card" ? M.card : M.bank} /></dd></div>
          <div className="flex items-baseline justify-between gap-3 py-2.5"><dt className="text-footnote text-ink-2"><T s={M.amount} /></dt><dd className="font-semibold"><T s={fmt(M.amountValue, { amount: pkr(latest.amountPkr) })} /></dd></div>
          <div className="flex items-baseline justify-between gap-3 py-2.5"><dt className="text-footnote text-ink-2"><T s={M.reference} /></dt><dd className="break-all font-mono font-semibold" dir="ltr" data-testid="membership-reference">{latest.reference}</dd></div>
          <div className="flex items-baseline justify-between gap-3 py-2.5"><dt className="text-footnote text-ink-2"><T s={M.sentOn} /></dt><dd className="font-semibold" suppressHydrationWarning><T s={date(latest.createdAt)} /></dd></div>
        </dl>
      )}
      {waiting && !resend && (
        <button type="button" onClick={() => setResend(true)} data-testid="membership-resend"
          className="press mt-1 inline-flex min-h-11 items-center self-start rounded-xl px-1 text-subhead font-semibold text-tint">
          <T s={M.fixReference} />
        </button>
      )}

      {canUse && (
        <ButtonLink href={home} size="lg" full className="mt-4" data-testid="membership-open"><T s={M.openApp} /></ButtonLink>
      )}

      {showForm && (
        <div className="mt-6 space-y-3">
          {(state === "active" || state === "grace") && !waiting && (
            <div className="text-center">
              <h2 className="text-title-3 font-bold"><T s={M.renewTitle} /></h2>
              <p className="text-footnote text-ink-2"><T s={M.renewHint} variant="stack" /></p>
            </div>
          )}
          <PaymentForm config={config} busy={busy} mode="pay" onSubmit={pay} errors={errors} />
        </div>
      )}

      <div className="mt-auto flex flex-col items-center gap-1 pt-8 text-center">
        <Link href="/emergency" className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 font-semibold text-alert-ink">
          <Siren size={18} aria-hidden="true" /><T s={S.onboarding.emergencyHelp} />
        </Link>
        <form action="/api/auth/logout" method="post">
          <button className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 font-semibold text-tint" data-testid="membership-sign-out">
            <LogOut size={18} aria-hidden="true" /><T s={S.common.signOut} />
          </button>
        </form>
        {state !== "staff" && (
          <Link href="/delete-account" className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-subhead font-semibold text-ink-2">
            <Trash2 size={16} aria-hidden="true" /><T s={S.legal.deleteTitle} />
          </Link>
        )}
      </div>
    </div>
  );
}
