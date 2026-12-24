"use client";
import Link from "next/link";
import { useState } from "react";
import { ChevronLeft, Mail, PhoneCall } from "lucide-react";
import type { Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { BloomMark } from "@/components/ui/Brand";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";

const A = S.account;
const validPhone = (p: string) => /^03\d{9}$/.test(p.replace(/[^\d+]/g, "").replace(/^\+?92/, "0").replace(/^(?=3)/, "0"));

/**
 * /forgot-pin (lib/recovery.ts): the family's number, then "email me a link" (when email is set up on the server)
 * or "ask the team to call me". The answer is the same whether or not the number has an account.
 */
export function ForgotPinForm({ emailOn }: { emailOn: boolean }) {
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState<"email" | "callback" | null>(null);
  const [done, setDone] = useState<"email" | "callback" | null>(null);
  const [err, setErr] = useState<Msg | null>(null);

  async function ask(method: "email" | "callback") {
    if (!validPhone(phone)) { setErr(S.onboarding.errPhone); return; }
    setBusy(method); setErr(null); setDone(null);
    try {
      const res = await fetch("/api/auth/forgot-pin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, method }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(j.code === "too_many" ? A.errTooMany : j.code === "bad_phone" ? S.onboarding.errPhone : S.common.serverDown); return; }
      setDone(method);
    } catch {
      setErr(S.common.serverDown);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="rise text-center">
        <BloomMark size={56} className="mx-auto lg:hidden" />
        <h1 className="text-title-1 mt-4"><T s={A.forgotTitle} variant="stack" /></h1>
        <p className="mt-2 text-subhead text-ink-2"><T s={A.forgotIntro} variant="stack" /></p>
      </div>
      <div className="mt-6 space-y-4" data-testid="forgot-pin">
        <TextField label={<T s={A.phoneLabel} />} error={err && <T s={err} />} value={phone}
          onChange={(e) => { setPhone(e.target.value); setErr(null); }} inputMode="tel" autoComplete="tel" placeholder="0300 1234567" dir="ltr" data-testid="forgot-phone" />
        {done && (
          <div role="status" className="rounded-2xl bg-sage-tint p-4 text-subhead text-ink" data-testid="forgot-done" data-method={done}>
            <T s={done === "email" ? A.emailSent : A.callRequested} variant="block" />
          </div>
        )}
        {emailOn ? (
          <div className="space-y-1.5">
            <Button type="button" size="lg" full disabled={!!busy} onClick={() => ask("email")} data-testid="forgot-email" icon={<Mail size={18} aria-hidden="true" />}>
              <T s={A.emailMe} variant="stack" />
            </Button>
            <p className="px-1 text-footnote text-ink-2"><T s={A.emailMeHint} variant="stack" /></p>
          </div>
        ) : (
          <p className="rounded-2xl bg-grouped p-3 text-subhead text-ink-2" data-testid="forgot-email-off"><T s={A.emailOff} variant="stack" /></p>
        )}
        <div className="space-y-1.5">
          <Button type="button" size="lg" full variant={emailOn ? "tinted" : "primary"} disabled={!!busy} onClick={() => ask("callback")} data-testid="forgot-call"
            icon={<PhoneCall size={18} aria-hidden="true" />}>
            <T s={A.callMe} variant="stack" />
          </Button>
          <p className="px-1 text-footnote text-ink-2"><T s={A.callMeHint} variant="stack" /></p>
        </div>
        <div className="flex flex-col items-center gap-1 pt-2">
          <Link href="/reset-pin" className="press inline-flex min-h-11 items-center rounded-xl px-2 text-center font-semibold text-tint" data-testid="forgot-have-code">
            <T s={A.haveCode} />
          </Link>
          <Link href="/join" className="press inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-semibold text-tint" data-testid="forgot-back">
            <ChevronLeft size={18} className="rtl:rotate-180" aria-hidden="true" /><T s={A.backToSignIn} />
          </Link>
        </div>
      </div>
    </div>
  );
}
