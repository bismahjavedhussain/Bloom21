"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, CircleAlert, MailCheck } from "lucide-react";
import { fmt, same, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { BloomMark } from "@/components/ui/Brand";
import { Button, ButtonLink } from "@/components/ui/Button";

const A = S.account;

/**
 * /verify-email (lib/recovery.ts). "ready": the address and one Confirm email button. Once confirmed (or when the
 * link was already used for this address: "done"), a success note, and the button turns into Open Bloom 21 (owner,
 * 2026-12-17): straight into the app when this browser is signed in, else sign-in with "I have an account" chosen.
 */
export function VerifyEmailForm({ token, email, state: initial, signedIn }: { token: string | null; email: string | null; state: "ready" | "done" | "bad"; signedIn: boolean }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Msg | null>(null);
  const actions = useRef<HTMLDivElement>(null);

  // The secret stays in this screen's memory only: not in the address bar, the history or a screenshot of the URL.
  useEffect(() => { if (token) window.history.replaceState(null, "", "/verify-email"); }, [token]);
  // When the button turns into Open Bloom 21, keyboard and screen-reader focus moves with it.
  useEffect(() => { if (state !== initial) actions.current?.querySelector("a")?.focus(); }, [state, initial]);

  async function confirm() {
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/auth/verify-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok) setState("done");
      else if (j.code === "bad_link") setState("bad");
      else setErr(j.code === "too_many" ? A.errTooMany : S.common.serverDown);
    } catch {
      setErr(S.common.serverDown);
    } finally {
      setBusy(false);
    }
  }

  const address = same(email ?? ""); // a long address breaks inside its line (min-w-0 below), never past the card
  const title = state === "ready" ? A.verifyAskTitle : state === "done" ? A.verifyOkTitle : A.verifyBadTitle;
  const openHref = !signedIn ? "/join?have=1" : state === "done" ? "/sage" : "/settings"; // a bad link: add the email again there
  return (
    <div className="flex flex-1 flex-col">
      <div className="rise text-center">
        <BloomMark size={56} className="mx-auto lg:hidden" />
        <h1 className="text-title-1 mt-4"><T s={title} variant="stack" /></h1>
      </div>
      <div className="mt-6 space-y-4" data-testid={state === "ready" ? "verify-ask" : state === "done" ? "verify-ok" : "verify-bad"}>
        {state === "ready" ? (
          <div className="flex items-start gap-3 rounded-2xl bg-grouped p-4 text-ink">
            <MailCheck size={22} className="mt-0.5 shrink-0 text-tint" aria-hidden="true" />
            <T s={fmt(A.verifyAskBody, { email: address })} variant="block" className="min-w-0" />
          </div>
        ) : state === "done" ? (
          <div role="status" className="flex items-start gap-3 rounded-2xl bg-sage-tint p-4 text-ink">
            <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-sage-ink" aria-hidden="true" />
            <T s={fmt(A.verifyOkBody, { email: address })} variant="block" className="min-w-0" />
          </div>
        ) : (
          <div role="alert" className="flex items-start gap-3 rounded-2xl bg-alert-tint p-4 text-alert-ink">
            <CircleAlert size={22} className="mt-0.5 shrink-0" aria-hidden="true" />
            <T s={A.verifyBadBody} variant="block" className="min-w-0" />
          </div>
        )}
        {err && <p role="alert" className="text-subhead font-medium text-alert-ink" data-testid="verify-error"><T s={err} /></p>}
        <div ref={actions}>
          {state === "ready"
            ? <Button size="lg" full onClick={confirm} disabled={busy} data-testid="verify-confirm"><T s={A.verifyConfirm} variant="stack" /></Button>
            : <ButtonLink href={openHref} size="lg" full data-testid="verify-open"><T s={A.openApp} variant="stack" /></ButtonLink>}
        </div>
      </div>
    </div>
  );
}
