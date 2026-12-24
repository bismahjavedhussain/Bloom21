"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, Globe, Siren, UserX } from "lucide-react";
import { fmt, type Msg } from "@/lib/i18n";
import type { PaymentConfig } from "@/lib/membership";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { BloomMark } from "@/components/ui/Brand";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { Field, TextField, inputClass } from "@/components/ui/TextField";
import { cx } from "@/components/ui/cx";
import { parseBornMonth } from "@/lib/community-tag";
import { PaymentForm, type PaymentChoice } from "@/components/membership/PaymentForm";
import { CityField } from "@/components/ui/CityField";
import { Sheet } from "@/components/ui/Sheet";
import { PrivacyPolicy } from "@/components/legal/PrivacyPolicy";
import type { PrivacyInfo } from "@/lib/privacy";
import { ChildTagFields } from "./ChildTagFields";

const O = S.onboarding;
const M = S.membership;
const RELS: { value: string; label: Msg }[] = [
  { value: "mother", label: O.relMother }, { value: "father", label: O.relFather }, { value: "grandparent", label: O.relGrandparent },
  { value: "other", label: O.relOther }, { value: "health_worker", label: O.relWorker },
];
const API_ERRORS: Record<string, Msg> = {
  bad_phone: O.errPhone, too_many: O.errTooMany, staff_not_set_up: O.errStaffNotSetUp, bad_pin: O.errPinFormat,
  child_info: O.errChildBorn, bad_name: O.errName, phone_taken: O.errPhoneTaken, wrong_login: O.errWrongLogin, not_health_worker: O.notWorker,
  bad_collab: M.errCodeWrong, bad_reference: M.errReference, method_unavailable: M.errUnavailable, payment_required: M.errUnavailable,
};
/** An error from the server, with its numbers filled in (minutes locked). */
const apiError = (j: { code?: string; minutes?: number }): Msg =>
  j.code === "pin_locked" ? fmt(O.errPinLocked, { minutes: j.minutes ?? 30 }) : API_ERRORS[j.code || ""] || S.common.serverDown;
const PIN_RE = /^\d{4,6}$/;
const EMAIL_OK = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[^\s@<>"'.]{2,}$/; // the server checks it again (lib/recovery.ts)
const validPhone = (p: string) => /^03\d{9}$/.test(p.replace(/[^\d+]/g, "").replace(/^\+?92/, "0").replace(/^(?=3)/, "0"));

/**
 * /join. No sign-in codes (user, 2026-12-12: nothing is sent by text message or WhatsApp).
 *   I have an account: mobile number + PIN (staff: the staff password; lib/pin.ts) → /api/auth/signin.
 *   New here: 1. details → 2. create a PIN, and an email for a forgotten PIN (optional; asked when the server can send
 *   email) → 3. payment (2000 PKR a month, card or bank transfer) or a collaboration code for free access
 *   (lib/membership.ts) → /api/auth/signup. With a code the family lands in Sage; with a payment they land on
 *   /membership until the team confirms it. The email is saved once the family confirms the link sent to it
 *   (/verify-email). startWith "back" (/join?have=1) opens on "I have an account".
 *   Health workers never sign up (owner, 2026-12-21): the team adds their numbers (lib/staff.ts) and they sign in with
 *   the staff password. Choosing "Health worker" here with any other number gets not_health_worker at step 1: a short
 *   card says so and offers "Create a family account", which brings back step 1 with no relationship chosen.
 * "Read the privacy policy" opens it in a sheet on this page (owner, 2026-12-18: on an iPhone the link's new tab came
 * back as a fresh sign-up page, and everything typed seemed lost).
 */
export function JoinForm({ next, cities, payment, emailOn = false, startWith = "new", privacy }: { next: string | null; cities: string[]; payment: PaymentConfig; emailOn?: boolean; startWith?: "new" | "back"; privacy: PrivacyInfo }) {
  const tx = useTx();
  const langs = useLangs();
  const [mode, setMode] = useState<"new" | "back">(startWith);
  const [step, setStep] = useState<"details" | "pin" | "payment">("details");
  const [staff, setStaff] = useState(false); // signing in with the staff password instead of a PIN
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [rel, setRel] = useState("mother");
  // The child (community tag, lib/community-tag.ts): asked of every family, not of health workers.
  const [childSex, setChildSex] = useState("");
  const [childBorn, setChildBorn] = useState("");
  const asksChild = rel !== "health_worker";
  const [city, setCity] = useState("");
  const [consent, setConsent] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [email, setEmail] = useState("");
  const [errs, setErrs] = useState<Record<string, Msg | null>>({});
  const [formErr, setFormErr] = useState<Msg | null>(null);
  const [busy, setBusy] = useState(false);
  // "Health worker" chosen for a number the team hasn't added: the card instead of the form, then the family form
  const [notWorker, setNotWorker] = useState(false);
  const [focusRel, setFocusRel] = useState(false);
  const pinRef = useRef<HTMLInputElement>(null);
  const relRef = useRef<HTMLDivElement>(null);
  const familyRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (step === "pin") pinRef.current?.focus();
    if (step !== "details") window.scrollTo({ top: 0 });
  }, [step]);
  useEffect(() => {
    if (notWorker) { window.scrollTo({ top: 0 }); familyRef.current?.focus(); }
  }, [notWorker]);
  useEffect(() => {
    if (!focusRel || !relRef.current) return;
    relRef.current.scrollIntoView({ block: "center" });
    relRef.current.focus({ preventScroll: true });
    setFocusRel(false);
  }, [focusRel]);

  /** From the "not a registered health worker" card back to step 1, as a family: the relationship is chosen again. */
  function toFamily() {
    setNotWorker(false); setRel(""); setErrs({}); setFormErr(null); setFocusRel(true);
  }

  const post = async (url: string, body: Record<string, unknown>) => {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, j };
  };
  const go = (to: string) => window.location.assign(to);

  function checkDetails(): boolean {
    const isNew = mode === "new";
    const e: Record<string, Msg | null> = {
      phone: validPhone(phone) ? null : O.errPhone,
      name: isNew && !name.trim() ? O.errName : null,
      rel: isNew && !rel ? O.errRel : null,
      childSex: isNew && asksChild && !childSex ? O.errChildSex : null,
      childBorn: isNew && asksChild && !parseBornMonth(childBorn) ? O.errChildBorn : null,
      consent: isNew && !consent ? O.errConsent : null,
      pin: !isNew && (staff ? !pin : !PIN_RE.test(pin)) ? (staff ? O.staffHint : O.errPinFormat) : null,
    };
    setErrs(e);
    return !Object.values(e).some(Boolean);
  }

  /** I have an account: number + PIN. Without a membership the family is signed in but goes to /membership. */
  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    if (!checkDetails()) return;
    setBusy(true); setFormErr(null);
    try {
      const { ok, j } = await post("/api/auth/signin", { phone, pin, langs });
      if (!ok) {
        if (j.code === "bad_phone") setErrs({ phone: O.errPhone });
        else if (j.code === "too_many") setFormErr(O.errTooMany);
        else { setErrs({ pin: apiError(j) }); setPin(""); }
        return;
      }
      go(j.member === false ? "/membership" : next || (j.role && j.role !== "parent" ? "/admin" : "/sage"));
    } catch { setFormErr(S.common.serverDown); } finally { setBusy(false); }
  }

  /** Step 1 → 2: the details are complete and the number is free. */
  async function toPin(e: React.FormEvent) {
    e.preventDefault();
    if (!checkDetails()) return;
    setBusy(true); setFormErr(null);
    try {
      const { ok, j } = await post("/api/auth/signup", { step: "check", phone, relationship: rel });
      if (!ok) {
        if (j.code === "not_health_worker") setNotWorker(true);
        else if (j.code === "phone_taken" || j.code === "bad_phone") setErrs({ phone: apiError(j) });
        else setFormErr(apiError(j));
        return;
      }
      setPin(""); setPin2(""); setErrs({}); setStep("pin");
    } catch { setFormErr(S.common.serverDown); } finally { setBusy(false); }
  }

  /** Step 2 → 3: a PIN, typed twice, and the optional email. */
  function toPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!PIN_RE.test(pin)) { setErrs({ pin: O.errPinFormat }); return; }
    if (pin !== pin2) { setErrs({ pin2: O.errPinMismatch }); return; }
    if (email.trim() && !EMAIL_OK.test(email.trim())) { setErrs({ email: O.errEmail }); return; }
    setErrs({}); setFormErr(null); setStep("payment");
  }

  /** Step 3: create the account with a collaboration code or a payment. */
  async function createAccount(choice: PaymentChoice) {
    setBusy(true); setFormErr(null); setErrs({});
    try {
      const { ok, j } = await post("/api/auth/signup", {
        phone, name, relationship: rel, city, ...(asksChild ? { childSex, childBorn } : {}), langs, newPin: pin,
        ...(emailOn && email.trim() ? { email: email.trim() } : {}), ...choice,
      });
      if (!ok) {
        // send the family back to the step the problem is on
        if (j.code === "not_health_worker") { setStep("details"); setNotWorker(true); }
        else if (["phone_taken", "bad_phone", "bad_name", "child_info"].includes(j.code)) {
          setStep("details");
          setErrs({ [j.code === "bad_name" ? "name" : j.code === "child_info" ? "childBorn" : "phone"]: apiError(j) });
        } else if (j.code === "bad_pin") { setStep("pin"); setErrs({ pin: O.errPinFormat }); }
        else if (j.code === "bad_email") { setStep("pin"); setErrs({ email: O.errEmail }); }
        else if (j.code === "bad_collab") setErrs({ code: M.errCodeWrong });
        else if (j.code === "bad_reference") setErrs({ reference: M.errReference });
        else setFormErr(apiError(j));
        return;
      }
      go(j.next === "/sage" ? next || "/sage" : j.next || "/membership");
    } catch { setFormErr(S.common.serverDown); } finally { setBusy(false); }
  }

  const isNew = mode === "new";
  const stepN = step === "details" ? 1 : step === "pin" ? 2 : 3;
  const backButton = (to: "details" | "pin") => (
    <button type="button" onClick={() => { setStep(to); setErrs({}); setFormErr(null); }} data-testid="join-back"
      className="press inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-semibold text-tint">
      <ChevronLeft size={18} className="rtl:rotate-180" aria-hidden="true" /><T s={O.back} />
    </button>
  );

  return (
    <div className="flex flex-1 flex-col">
      <div className="rise text-center">
        <BloomMark size={56} className="mx-auto lg:hidden" />
        <h1 className="text-title-1 mt-4"><T s={isNew ? O.joinTitleNew : O.joinTitleBack} variant="stack" /></h1>
        <p className="mt-2 text-subhead text-ink-2"><T s={O.joinSubtitle} variant="stack" /></p>
        {isNew && <p className="mt-2 text-footnote font-semibold text-ink-2" data-testid="join-step"><T s={fmt(O.stepOf, { n: stepN })} /></p>}
      </div>

      {step === "details" && isNew && notWorker ? (
        <div className="mt-6 space-y-4" data-testid="join-not-worker">
          <div role="alert" className="rounded-2xl bg-surface p-5 text-center shadow-[var(--shadow-card)]">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sky-tint" aria-hidden="true"><UserX size={24} /></span>
            <p className="mt-3 text-headline font-bold"><T s={O.notWorker} variant="stack" /></p>
            <p className="mt-1 text-subhead text-ink-2"><T s={O.notWorkerAsk} variant="stack" /></p>
          </div>
          <Button ref={familyRef} type="button" size="lg" full onClick={toFamily} data-testid="join-family-account"><T s={O.familyAccount} /></Button>
        </div>
      ) : step === "details" ? (
        <form onSubmit={isNew ? toPin : signIn} className="mt-6 space-y-4" noValidate data-testid="join-details">
          <Segmented label={tx(isNew ? O.joinTitleNew : O.joinTitleBack)} value={mode} onChange={(v) => { setMode(v); setErrs({}); setFormErr(null); setPin(""); }}
            options={[{ value: "new", label: <T s={O.newAccount} />, testId: "mode-new" }, { value: "back", label: <T s={O.haveAccount} />, testId: "mode-back" }]} />
          {isNew && (
            <TextField label={<T s={O.yourName} />} hint={<T s={O.yourNameHint} />} error={errs.name && <T s={errs.name} />}
              value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} data-testid="join-name" />
          )}
          <TextField label={<T s={O.mobile} />} hint={<T s={isNew ? O.mobileHint : O.mobileBackHint} />} error={errs.phone && <T s={errs.phone} />}
            value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="0300 1234567" dir="ltr" data-testid="join-phone" />
          {isNew ? (
            <>
              <Field label={<T s={O.relationship} />} error={errs.rel && <T s={errs.rel} />}>
                <div ref={relRef} tabIndex={-1} className="flex flex-wrap gap-2 rounded-xl outline-offset-4" role="radiogroup" aria-label={tx(O.relationship)} data-testid="join-rel">
                  {RELS.map((r) => (
                    <button key={r.value} type="button" role="radio" aria-checked={rel === r.value} onClick={() => { setRel(r.value); setErrs((e) => ({ ...e, rel: null })); }}
                      data-testid={`join-rel-${r.value}`}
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
                <CityField id="join-city" value={city} onChange={setCity} cities={cities} className={inputClass()} testId="join-city" />
              </Field>
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-surface p-3 shadow-[var(--shadow-card)]">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-5 w-5 accent-[var(--tint)]" data-testid="join-consent" />
                <span className="text-subhead"><T s={O.consent} variant="stack" /></span>
              </label>
              <button type="button" onClick={() => setPolicyOpen(true)} className="-mt-1 inline-block px-1 text-start text-subhead font-semibold text-tint underline" data-testid="join-privacy"><T s={S.legal.readPrivacy} /></button>
              {policyOpen && createPortal(
                <Sheet open onClose={() => setPolicyOpen(false)} title={<T s={S.legal.privacyTitle} />} closeLabel={tx(S.common.close)}
                  focusFirst={false} closeTone="alert" closeTestId="join-privacy-close">
                  <PrivacyPolicy {...privacy} inSheet />
                </Sheet>, document.body)}
              {errs.consent && <p role="alert" className="text-subhead font-medium text-alert-ink"><T s={errs.consent} /></p>}
            </>
          ) : (
            <>
              <TextField label={<T s={staff ? O.staffTitle : O.pinLabel} />} hint={<T s={staff ? O.staffHint : O.pinEnterHint} />}
                error={errs.pin && <T s={errs.pin} />} value={pin}
                onChange={(e) => { setPin(staff ? e.target.value : e.target.value.replace(/\D/g, "").slice(0, 6)); setErrs((x) => ({ ...x, pin: null })); }}
                type="password" inputMode={staff ? "text" : "numeric"} autoComplete="current-password" maxLength={staff ? 100 : 6} dir="ltr"
                data-testid="join-signin-pin" inputClassName={staff ? undefined : "text-center tracking-[0.4em]"} />
              <button type="button" onClick={() => { setStaff((s) => !s); setPin(""); setErrs({}); }} data-testid="join-staff-toggle"
                className="press -mt-1 inline-flex min-h-11 items-center rounded-xl px-1 text-subhead font-semibold text-tint">
                <T s={staff ? O.familySwitch : O.staffSwitch} />
              </button>
            </>
          )}
          {formErr && <p role="alert" className="text-subhead font-medium text-alert-ink"><T s={formErr} /></p>}
          <Button type="submit" size="lg" full disabled={busy} data-testid="join-submit"><T s={isNew ? O.next : O.signIn} /></Button>
          {!isNew && (
            <div className="space-y-1 text-center text-footnote text-ink-2">
              {!staff && (
                <Link href="/forgot-pin" className="press inline-flex min-h-11 items-center rounded-xl px-2 text-subhead font-semibold text-tint" data-testid="join-forgot-pin">
                  <T s={O.pinForgot} />
                </Link>
              )}
              <p><T s={O.rememberNote} variant="stack" /></p>
            </div>
          )}
        </form>
      ) : step === "pin" ? (
        <form onSubmit={toPayment} className="mt-6 space-y-4" noValidate data-testid="join-pin-step">
          <div className="space-y-1 text-center">
            <h2 className="text-title-3 font-bold"><T s={O.pinCreateTitle} variant="stack" /></h2>
            <p className="text-subhead text-ink-2"><T s={O.pinCreateHint} variant="stack" /></p>
          </div>
          <TextField label={<T s={O.pinLabel} />} error={errs.pin && <T s={errs.pin} />} ref={pinRef} value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} dir="ltr" data-testid="join-pin" inputClassName="text-center tracking-[0.4em]" />
          <TextField label={<T s={O.pinConfirm} />} error={errs.pin2 && <T s={errs.pin2} />} value={pin2}
            onChange={(e) => setPin2(e.target.value.replace(/\D/g, "").slice(0, 6))}
            type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} dir="ltr" data-testid="join-pin2" inputClassName="text-center tracking-[0.4em]" />
          {emailOn && (
            <TextField label={<span><T s={O.email} /> <span className="font-normal text-ink-2">(<T s={S.common.optional} />)</span></span>}
              hint={<T s={O.emailHint} />} error={errs.email && <T s={errs.email} />} value={email}
              onChange={(e) => { setEmail(e.target.value.slice(0, 254)); setErrs((x) => ({ ...x, email: null })); }}
              type="email" inputMode="email" autoComplete="email" maxLength={254} dir="ltr" data-testid="join-email" />
          )}
          <Button type="submit" size="lg" full data-testid="join-pin-submit"><T s={O.next} /></Button>
          <div className="flex justify-start">{backButton("details")}</div>
        </form>
      ) : (
        <div className="mt-6 space-y-3" data-testid="join-payment-step">
          <h2 className="text-center text-title-3 font-bold"><T s={M.payTitle} variant="stack" /></h2>
          <PaymentForm config={payment} busy={busy} mode="join" onSubmit={createAccount}
            errors={{ code: errs.code, reference: errs.reference, form: formErr }} />
          <div className="flex justify-start">{backButton("pin")}</div>
        </div>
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
