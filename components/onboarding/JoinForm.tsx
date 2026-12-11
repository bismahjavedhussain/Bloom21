"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Globe, Siren } from "lucide-react";
import { fmt, isolateNumbers, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { BloomMark } from "@/components/ui/Brand";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { Field, TextField, inputClass } from "@/components/ui/TextField";
import { cx } from "@/components/ui/cx";
import { parseBornMonth } from "@/lib/community-tag";
import { ChildTagFields } from "./ChildTagFields";

const O = S.onboarding;
const RELS: { value: string; label: Msg }[] = [
  { value: "mother", label: O.relMother }, { value: "father", label: O.relFather }, { value: "grandparent", label: O.relGrandparent },
  { value: "other", label: O.relOther }, { value: "health_worker", label: O.relWorker },
];
const API_ERRORS: Record<string, Msg> = {
  bad_phone: O.errPhone, wrong_code: O.errWrongCode, expired: O.errExpired, burned: O.errTooMany, too_many: O.errTooMany,
  staff_not_set_up: O.errStaffNotSetUp, bad_pin: O.errPinFormat, child_info: O.errChildBorn,
};
/** An error from the server, with its numbers filled in (tries left, minutes locked). */
const apiError = (j: { code?: string; left?: number; minutes?: number }): Msg =>
  j.code === "wrong_pin" ? fmt(O.errWrongPin, { left: j.left ?? 0 })
    : j.code === "pin_locked" ? fmt(O.errPinLocked, { minutes: j.minutes ?? 30 })
      : API_ERRORS[j.code || ""] || S.common.serverDown;
const PIN_RE = /^\d{4,6}$/;
const validPhone = (p: string) => /^03\d{9}$/.test(p.replace(/[^\d+]/g, "").replace(/^\+?92/, "0").replace(/^(?=3)/, "0"));
const masked = (p: string) => { const d = p.replace(/\D/g, ""); return d.length >= 7 ? `${d.slice(0, 4)} •••• ${d.slice(-3)}` : p; };

export function JoinForm({ next, cities, devMode }: { next: string | null; cities: string[]; devMode: boolean }) {
  const tx = useTx();
  const langs = useLangs();
  const [mode, setMode] = useState<"new" | "back">("new");
  const [step, setStep] = useState<"details" | "code" | "pin">("details");
  // After a correct code: enter the family's PIN, create one, or (staff) give the staff password (lib/pin.ts).
  const [pinMode, setPinMode] = useState<"enter" | "create" | "staff">("enter");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const pinRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [rel, setRel] = useState("mother");
  // The child (community tag, lib/community-tag.ts): asked of every family, not of health workers.
  const [childSex, setChildSex] = useState("");
  const [childBorn, setChildBorn] = useState("");
  const asksChild = rel !== "health_worker";
  const [city, setCity] = useState("");
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, Msg | null>>({});
  const [formErr, setFormErr] = useState<Msg | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (step === "code") codeRef.current?.focus(); if (step === "pin") pinRef.current?.focus(); }, [step]);
  useEffect(() => { if (cooldown <= 0) return; const t = setTimeout(() => setCooldown((c) => c - 1), 1000); return () => clearTimeout(t); }, [cooldown]);

  const post = async (body: Record<string, unknown>) => {
    const r = await fetch("/api/auth/otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, j };
  };

  function check(): boolean {
    const e: Record<string, Msg | null> = {
      phone: validPhone(phone) ? null : O.errPhone,
      name: mode === "new" && !name.trim() ? O.errName : null,
      childSex: mode === "new" && asksChild && !childSex ? O.errChildSex : null,
      childBorn: mode === "new" && asksChild && !parseBornMonth(childBorn) ? O.errChildBorn : null,
      consent: mode === "new" && !consent ? O.errConsent : null,
    };
    setErrs(e);
    return !Object.values(e).some(Boolean);
  }

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    if (!check()) return;
    setBusy(true); setFormErr(null);
    try {
      const { ok, j } = await post({ phone });
      if (!ok) { setFormErr(API_ERRORS[j.code] || S.common.serverDown); return; }
      setDevCode(j.devCode || null);
      setStep("code"); setCooldown(30);
    } catch { setFormErr(S.common.serverDown); } finally { setBusy(false); }
  }

  async function verify(e?: React.FormEvent) {
    e?.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) { setErrs({ code: O.errCode }); return; }
    if (needsProfile && !check()) return;
    setBusy(true); setFormErr(null); setErrs({});
    try {
      const { ok, j } = await post({ phone, code: code.trim(), langs, ...profile() });
      if (ok && j.needsProfile) { setNeedsProfile(true); setMode("new"); setStep("details"); return; }
      if (ok && (j.needsPin || j.needsNewPin)) { askPin(j.needsNewPin ? "create" : j.staff ? "staff" : "enter"); return; }
      if (!ok) { setErrs({ code: apiError(j) }); return; }
      window.location.assign(next || (j.role && j.role !== "parent" ? "/admin" : "/sage"));
    } catch { setFormErr(S.common.serverDown); } finally { setBusy(false); }
  }

  const profile = () => (mode === "new" || needsProfile ? { name, relationship: rel, city, ...(asksChild ? { childSex, childBorn } : {}) } : {});
  function askPin(m: "enter" | "create" | "staff") {
    setPinMode(m); setPin(""); setPin2(""); setErrs({}); setStep("pin");
  }

  /** The PIN step: the same code again, with the PIN (or the new PIN, or the staff password). */
  async function sendPin(e?: React.FormEvent) {
    e?.preventDefault();
    if (pinMode !== "staff" && !PIN_RE.test(pin)) { setErrs({ pin: O.errPinFormat }); return; }
    if (pinMode === "create" && pin !== pin2) { setErrs({ pin2: O.errPinMismatch }); return; }
    if (pinMode === "staff" && !pin) { setErrs({ pin: O.staffHint }); return; }
    setBusy(true); setFormErr(null); setErrs({});
    try {
      const { ok, j } = await post({ phone, code: code.trim(), langs, ...profile(), ...(pinMode === "create" ? { newPin: pin } : { pin }) });
      if (ok && j.needsNewPin) { setErrs({ pin: j.code === "bad_pin" ? O.errPinFormat : O.pinCreateHint }); setPinMode("create"); return; }
      if (ok && j.needsPin) { setErrs({ pin: O.pinEnterHint }); return; }
      if (!ok) {
        // The code itself expired or ran out: back to the code step. Otherwise the PIN was wrong or is locked.
        if (["expired", "burned", "wrong_code"].includes(j.code)) { setStep("code"); setErrs({ code: apiError(j) }); return; }
        setErrs({ pin: apiError(j) }); setPin(""); setPin2(""); return;
      }
      window.location.assign(next || (j.role && j.role !== "parent" ? "/admin" : "/sage"));
    } catch { setFormErr(S.common.serverDown); } finally { setBusy(false); }
  }

  const title = needsProfile || mode === "new" ? O.joinTitleNew : O.joinTitleBack;
  return (
    <div className="flex flex-1 flex-col">
      <div className="rise text-center">
        <BloomMark size={56} className="mx-auto" />
        <h1 className="text-title-1 mt-4"><T s={title} variant="stack" /></h1>
        <p className="mt-2 text-subhead text-ink-2"><T s={O.joinSubtitle} variant="stack" /></p>
      </div>

      {step === "details" ? (
        <form onSubmit={needsProfile ? verify : sendCode} className="mt-6 space-y-4" noValidate>
          {needsProfile ? (
            <p className="rounded-2xl bg-sky-tint p-3 text-subhead" role="status"><T s={O.needsProfile} variant="stack" /></p>
          ) : (
            <Segmented label={tx(title)} value={mode} onChange={(v) => { setMode(v); setErrs({}); }}
              options={[{ value: "new", label: <T s={O.newAccount} />, testId: "mode-new" }, { value: "back", label: <T s={O.haveAccount} />, testId: "mode-back" }]} />
          )}
          {(mode === "new" || needsProfile) && (
            <TextField label={<T s={O.yourName} />} hint={<T s={O.yourNameHint} />} error={errs.name && <T s={errs.name} />}
              value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} data-testid="join-name" />
          )}
          {!needsProfile && (
            <TextField label={<T s={O.mobile} />} hint={<T s={O.mobileHint} />} error={errs.phone && <T s={errs.phone} />}
              value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="0300 1234567" dir="ltr" data-testid="join-phone" />
          )}
          {(mode === "new" || needsProfile) && (
            <>
              <Field label={<T s={O.relationship} />}>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tx(O.relationship)}>
                  {RELS.map((r) => (
                    <button key={r.value} type="button" role="radio" aria-checked={rel === r.value} onClick={() => setRel(r.value)}
                      className={cx("press min-h-11 rounded-full px-4 font-medium", rel === r.value ? "chip-on" : "bg-grouped text-ink")}>
                      <T s={r.label} />
                    </button>
                  ))}
                </div>
                {rel === "health_worker" && <p className="text-footnote text-ink-2"><T s={O.workerNote} /></p>}
              </Field>
              {asksChild && (
                <ChildTagFields sex={childSex} born={childBorn} sexError={errs.childSex} bornError={errs.childBorn}
                  onSex={(v) => { setChildSex(v); setErrs((e) => ({ ...e, childSex: null })); }}
                  onBorn={(v) => { setChildBorn(v); setErrs((e) => ({ ...e, childBorn: null })); }} />
              )}
              <Field label={<span><T s={O.city} /> <span className="font-normal text-ink-2">(<T s={S.common.optional} />)</span></span>} hint={<T s={O.cityHint} />} htmlFor="join-city">
                <input id="join-city" list="b21-cities" value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" className={inputClass()} />
                <datalist id="b21-cities">{cities.map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-surface p-3 shadow-[var(--shadow-card)]">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-5 w-5 accent-[var(--tint)]" data-testid="join-consent" />
                <span className="text-subhead"><T s={O.consent} variant="stack" /></span>
              </label>
              <a href="/privacy" target="_blank" rel="noopener" className="-mt-1 inline-block px-1 text-subhead font-semibold text-tint underline" data-testid="join-privacy"><T s={S.legal.readPrivacy} /></a>
              {errs.consent && <p role="alert" className="text-subhead font-medium text-alert-ink"><T s={errs.consent} /></p>}
            </>
          )}
          {formErr && <p role="alert" className="text-subhead font-medium text-alert-ink"><T s={formErr} /></p>}
          <Button type="submit" size="lg" full disabled={busy} data-testid="join-submit">
            <T s={needsProfile ? O.verify : O.sendCode} />
          </Button>
        </form>
      ) : step === "pin" ? (
        <form onSubmit={sendPin} className="mt-6 space-y-4" noValidate data-testid="join-pin-step" data-mode={pinMode}>
          <div className="space-y-1 text-center">
            <h2 className="text-title-3 font-bold"><T s={pinMode === "staff" ? O.staffTitle : pinMode === "create" ? O.pinCreateTitle : O.pinEnterTitle} variant="stack" /></h2>
            <p className="text-subhead text-ink-2"><T s={pinMode === "staff" ? O.staffHint : pinMode === "create" ? O.pinCreateHint : O.pinEnterHint} variant="stack" /></p>
          </div>
          <TextField label={<T s={pinMode === "staff" ? O.staffTitle : O.pinLabel} />} error={errs.pin && <T s={errs.pin} />} ref={pinRef} value={pin}
            onChange={(e) => setPin(pinMode === "staff" ? e.target.value : e.target.value.replace(/\D/g, "").slice(0, 6))}
            type="password" inputMode={pinMode === "staff" ? "text" : "numeric"} autoComplete={pinMode === "create" ? "new-password" : "current-password"}
            maxLength={pinMode === "staff" ? 100 : 6} dir="ltr" data-testid="join-pin" className={pinMode === "staff" ? undefined : "text-center tracking-[0.4em]"} />
          {pinMode === "create" && (
            <TextField label={<T s={O.pinConfirm} />} error={errs.pin2 && <T s={errs.pin2} />} value={pin2}
              onChange={(e) => setPin2(e.target.value.replace(/\D/g, "").slice(0, 6))}
              type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} dir="ltr" data-testid="join-pin2" className="text-center tracking-[0.4em]" />
          )}
          {formErr && <p role="alert" className="text-subhead font-medium text-alert-ink"><T s={formErr} /></p>}
          <Button type="submit" size="lg" full disabled={busy} data-testid="join-pin-submit"><T s={O.verify} /></Button>
          {pinMode === "enter" && <p className="text-center text-footnote text-ink-2"><T s={O.pinForgot} variant="stack" /></p>}
        </form>
      ) : (
        <form onSubmit={verify} className="mt-6 space-y-4" noValidate>
          <p className="text-center text-subhead"><T s={fmt(O.codeSent, { phone: isolateNumbers(masked(phone)) })} variant="stack" /></p>
          {devMode && devCode && (
            <p className="rounded-2xl bg-sun-tint p-3 text-center text-subhead" data-testid="dev-code"><T s={fmt(O.devCode, { code: devCode })} /></p>
          )}
          <TextField label={<T s={O.code} />} error={errs.code && <T s={errs.code} />} ref={codeRef} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} data-testid="join-code"
            className="text-center" />
          {formErr && <p role="alert" className="text-subhead font-medium text-alert-ink"><T s={formErr} /></p>}
          <Button type="submit" size="lg" full disabled={busy} data-testid="join-verify"><T s={O.verify} /></Button>
          <div className="flex justify-between gap-2 text-subhead">
            <button type="button" className="press min-h-11 rounded-xl px-2 font-semibold text-tint" onClick={() => { setStep("details"); setCode(""); setErrs({}); }}>
              <T s={O.changeNumber} />
            </button>
            <button type="button" className="press min-h-11 rounded-xl px-2 font-semibold text-tint disabled:opacity-40" disabled={cooldown > 0 || busy} onClick={() => sendCode()}>
              <T s={O.resend} />{cooldown > 0 ? ` (${cooldown})` : ""}
            </button>
          </div>
          <p className="text-center text-footnote text-ink-2"><T s={O.rememberNote} variant="stack" /></p>
        </form>
      )}

      <div className="mt-auto flex flex-col items-center gap-1 pt-6 text-center">
        <Link href={`/welcome?next=${encodeURIComponent(next ? `/join?next=${next}` : "/join")}`} className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 font-semibold text-tint">
          <Globe size={18} aria-hidden="true" /><T s={O.changeLanguage} />
        </Link>
        <Link href="/emergency" className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 font-semibold text-alert-ink">
          <Siren size={18} aria-hidden="true" /><T s={O.emergencyHelp} />
        </Link>
      </div>
    </div>
  );
}
