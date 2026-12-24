"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, ChevronLeft } from "lucide-react";
import type { Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { BloomMark } from "@/components/ui/Brand";
import { Button, ButtonLink } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";

const A = S.account;
const O = S.onboarding;
const PIN_RE = /^\d{4,6}$/;
const validPhone = (p: string) => /^03\d{9}$/.test(p.replace(/[^\d+]/g, "").replace(/^\+?92/, "0").replace(/^(?=3)/, "0"));
const ERRORS: Record<string, Msg> = { bad_link: A.linkBad, bad_code: A.codeBad, bad_pin: O.errPinFormat, bad_phone: O.errPhone, too_many: A.errTooMany };

/**
 * /reset-pin (lib/recovery.ts). With the email link (token): a new PIN, typed twice. Without: the family's number,
 * the 6-digit code the team read to them, and a new PIN. Success signs this phone in (every other phone is signed out).
 */
export function ResetPinForm({ token, linkOk }: { token: string | null; linkOk: boolean }) {
  const withLink = !!token;
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [errs, setErrs] = useState<Record<string, Msg | null>>({});
  const [formErr, setFormErr] = useState<Msg | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [linkDead, setLinkDead] = useState(withLink && !linkOk);

  // The secret stays in this screen's memory only: not in the address bar, the history or a screenshot of the URL.
  useEffect(() => { if (token) window.history.replaceState(null, "", "/reset-pin"); }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const bad: Record<string, Msg | null> = {
      phone: !withLink && !validPhone(phone) ? O.errPhone : null,
      code: !withLink && !/^\d{6}$/.test(code) ? A.codeBad : null,
      pin: !PIN_RE.test(pin) ? O.errPinFormat : null,
      pin2: PIN_RE.test(pin) && pin !== pin2 ? O.errPinMismatch : null,
    };
    setErrs(bad); setFormErr(null);
    if (Object.values(bad).some(Boolean)) return;
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-pin", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(withLink ? { token, newPin: pin } : { phone, code, newPin: pin }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (j.code === "bad_link") setLinkDead(true);
        setFormErr(ERRORS[j.code] || S.common.serverDown);
        return;
      }
      setDone(true);
      setTimeout(() => window.location.assign(j.member ? "/sage" : "/membership"), 1500);
    } catch {
      setFormErr(S.common.serverDown);
    } finally {
      setBusy(false);
    }
  }

  const header = (
    <div className="rise text-center">
      <BloomMark size={56} className="mx-auto lg:hidden" />
      <h1 className="text-title-1 mt-4"><T s={A.resetTitle} variant="stack" /></h1>
      {!linkDead && !done && <p className="mt-2 text-subhead text-ink-2"><T s={withLink ? A.resetIntroLink : A.resetIntroCode} variant="stack" /></p>}
    </div>
  );

  if (done) {
    return (
      <div className="flex flex-1 flex-col">
        {header}
        <div role="status" className="mt-6 flex items-start gap-3 rounded-2xl bg-sage-tint p-4 text-ink" data-testid="reset-done">
          <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-sage-ink" aria-hidden="true" /><T s={A.pinSaved} variant="block" />
        </div>
      </div>
    );
  }
  if (linkDead) {
    return (
      <div className="flex flex-1 flex-col">
        {header}
        <div className="mt-6 space-y-4" data-testid="reset-link-bad">
          <div role="alert" className="rounded-2xl bg-alert-tint p-4 text-subhead text-alert-ink"><T s={A.linkBad} variant="block" /></div>
          <ButtonLink href="/forgot-pin" size="lg" full data-testid="reset-ask-new"><T s={A.askNew} variant="stack" /></ButtonLink>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-1 flex-col">
      {header}
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate data-testid="reset-pin">
        {!withLink && (
          <>
            <TextField label={<T s={A.phoneLabel} />} error={errs.phone && <T s={errs.phone} />} value={phone}
              onChange={(e) => { setPhone(e.target.value); setErrs((x) => ({ ...x, phone: null })); }}
              inputMode="tel" autoComplete="tel" placeholder="0300 1234567" dir="ltr" data-testid="reset-phone" />
            <TextField label={<T s={A.codeLabel} />} error={errs.code && <T s={errs.code} />} value={code}
              onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, 6)); setErrs((x) => ({ ...x, code: null })); }}
              inputMode="numeric" autoComplete="one-time-code" maxLength={6} dir="ltr" data-testid="reset-code" inputClassName="text-center tracking-[0.4em]" />
          </>
        )}
        <TextField label={<T s={A.newPin} />} error={errs.pin && <T s={errs.pin} />} value={pin}
          onChange={(e) => { setPin(e.target.value.replace(/\D/g, "").slice(0, 6)); setErrs((x) => ({ ...x, pin: null })); }}
          type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} dir="ltr" data-testid="reset-new-pin" inputClassName="text-center tracking-[0.4em]" />
        <TextField label={<T s={A.newPin2} />} error={errs.pin2 && <T s={errs.pin2} />} value={pin2}
          onChange={(e) => { setPin2(e.target.value.replace(/\D/g, "").slice(0, 6)); setErrs((x) => ({ ...x, pin2: null })); }}
          type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} dir="ltr" data-testid="reset-new-pin2" inputClassName="text-center tracking-[0.4em]" />
        <div className="rounded-2xl bg-grouped p-3 text-subhead text-ink-2" data-testid="reset-chats-note"><T s={A.resetClearsChats} variant="block" /></div>
        {formErr && <p role="alert" className="text-subhead font-medium text-alert-ink" data-testid="reset-error"><T s={formErr} /></p>}
        <Button type="submit" size="lg" full disabled={busy} data-testid="reset-submit"><T s={A.savePin} variant="stack" /></Button>
        <div className="flex flex-col items-center gap-1 pt-1">
          <Link href="/forgot-pin" className="press inline-flex min-h-11 items-center rounded-xl px-2 font-semibold text-tint"><T s={A.askNew} /></Link>
          <Link href="/join" className="press inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-semibold text-tint">
            <ChevronLeft size={18} className="rtl:rotate-180" aria-hidden="true" /><T s={A.backToSignIn} />
          </Link>
        </div>
      </form>
    </div>
  );
}
