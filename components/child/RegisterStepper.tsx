"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, CircleCheck, LoaderCircle, Sparkles, TriangleAlert } from "lucide-react";
import { fmt, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { CONDITIONS, PROVINCES } from "@/lib/i18n/strings/child";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { Field, inputClass } from "@/components/ui/TextField";
import { Button, ButtonLink } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { HueChip } from "@/components/ui/Card";
import { useBottomBar } from "@/components/ui/useBottomBar";
import { speak } from "@/components/voice";
import { useVoiceInput } from "@/components/useVoiceInput";
import { spokenDigits } from "@/lib/spoken-digits";
import { MicButton, MicStatus } from "@/components/sage/MicControls";

const C = S.child;
const O = S.onboarding;

export type Form = {
  childName: string; dateOfBirth: string; sex: string; birthFacility: string; city: string; district: string; province: string;
  diagnosisStatus: string; knownConditions: string[]; motherName: string; guardianName: string; guardianPhone: string;
  relationship: string; literacy: string; consent: boolean;
};
type Key = keyof Form;
const MIN_DESC = 5; // the same minimum as /api/register/extract
const EMPTY: Form = {
  childName: "", dateOfBirth: "", sex: "", birthFacility: "", city: "", district: "", province: "",
  diagnosisStatus: "suspected", knownConditions: [], motherName: "", guardianName: "", guardianPhone: "", relationship: "mother", literacy: "unknown", consent: false,
};

const STEPS: { title: Msg; fields: Key[] }[] = [
  { title: C.stepBaby, fields: ["childName", "dateOfBirth", "sex"] },
  { title: C.stepPlace, fields: ["birthFacility", "city", "district", "province"] },
  { title: C.stepHealth, fields: ["diagnosisStatus", "knownConditions"] },
  { title: C.stepFamily, fields: ["motherName", "guardianName", "guardianPhone", "relationship", "literacy"] },
  { title: C.stepConfirm, fields: ["consent"] },
];
const LABEL: Partial<Record<Key, Msg>> = {
  childName: C.fChildName, dateOfBirth: C.fDob, sex: C.fSex, birthFacility: C.fBirthPlace, city: C.fCity, district: C.fDistrict, province: C.fProvince,
  diagnosisStatus: C.fDiagnosis, knownConditions: C.known, motherName: C.fMother, guardianName: C.fGuardian, guardianPhone: C.fPhone,
  relationship: C.fRelationship, literacy: C.fLiteracy,
};
const SEX = [{ v: "male", l: C.boy }, { v: "female", l: C.girl }, { v: "unknown", l: C.sexUnknown }];
const DIAG = [{ v: "suspected", l: C.diagSuspected }, { v: "confirmed_karyotype", l: C.diagConfirmed }];
const REL = [{ v: "mother", l: O.relMother }, { v: "father", l: O.relFather }, { v: "other", l: O.relOther }];
const LIT = [{ v: "reads", l: C.litReads }, { v: "voice_only", l: C.litVoice }, { v: "unknown", l: C.litUnknown }];

const todayISO = () => new Date().toISOString().slice(0, 10);
/** The same rule as the server (lib/auth normalizePhone): a Pakistani mobile, 03XXXXXXXXX, +92 or 92 allowed. */
const phoneOk = (raw: string) => {
  const d = raw.replace(/[^\d+]/g, "").replace(/^\+?92/, "0").replace(/^0092/, "0");
  return /^03\d{9}$/.test(d.startsWith("3") ? "0" + d : d);
};

function check(f: Form, k: Key): Msg | null {
  switch (k) {
    case "dateOfBirth": return !f.dateOfBirth || isNaN(Date.parse(f.dateOfBirth)) || f.dateOfBirth > todayISO() ? C.errDob : null;
    case "sex": return f.sex ? null : C.errSex;
    case "district": return f.district.trim().length >= 2 ? null : C.errDistrict;
    case "province": return f.province ? null : C.errProvince;
    case "motherName": return f.motherName.trim().length >= 2 ? null : C.errMother;
    case "guardianName": return f.guardianName.trim().length >= 2 ? null : C.errGuardian;
    case "guardianPhone": return phoneOk(f.guardianPhone) ? null : C.errPhone;
    case "consent": return f.consent ? null : C.errConsent;
    default: return null;
  }
}
const stepErrors = (f: Form, i: number) => Object.fromEntries(STEPS[i].fields.map((k) => [k, check(f, k)]).filter(([, e]) => e)) as Partial<Record<Key, Msg>>;

/** A row of choice pills that behaves as a radio group (arrow keys come from the browser's button focus order). */
function Choice<V extends string>({ value, options, onChange, name, testId, invalid }: { value: string; options: { v: V; l: Msg }[]; onChange: (v: V) => void; name: string; testId: string; invalid?: boolean }) {
  return (
    <div role="radiogroup" aria-label={name} aria-invalid={invalid || undefined} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value === o.v;
        return (
          <button key={o.v} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.v)} data-testid={`${testId}-${o.v}`}
            className={cx("press inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-subhead font-semibold transition-colors",
              on ? "chip-on" : invalid ? "chip border-alert" : "chip")}>
            {on && <Check size={16} strokeWidth={2.6} aria-hidden="true" />}<T s={o.l} />
          </button>
        );
      })}
    </div>
  );
}

export function RegisterStepper({ defaults }: { defaults: Partial<Form> }) {
  const langs = useLangs();
  const bottomBar = useRef<HTMLDivElement>(null);
  useBottomBar(bottomBar); // the Sage helper sits above this bar
  const tx = useTx();
  const start = { ...EMPTY, ...defaults };
  const [f, setF] = useState<Form>(start);
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState(0); // furthest step reached, for the progress buttons
  const [errors, setErrors] = useState<Partial<Record<Key, Msg>>>({});
  const [desc, setDesc] = useState("");
  const [quickEmpty, setQuickEmpty] = useState(false); // "Fill the form" was tapped with nothing to read
  const [agent, setAgent] = useState<{ filled: Key[]; missing: Key[]; followUp: Msg | null } | null>(null);
  const [busy, setBusy] = useState<false | "extract" | "submit">(false);
  const [notice, setNotice] = useState<Msg | null>(null);
  const [done, setDone] = useState<{ id: string; registryNo: string } | null>(null);
  const [dup, setDup] = useState<{ id?: string; registryNo?: string; hidden?: boolean } | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const set = <K extends Key>(k: K, v: Form[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  // A new step starts at its top (not on first load, which would scroll the page title away).
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    topRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [step]);
  /** Focus the first field with an error, scrolled to the middle so the sticky buttons never cover it or its message. */
  const focusFirstError = () => requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>("[aria-invalid=true]");
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "center", behavior: "smooth" });
  });

  function go(to: number) {
    setNotice(null);
    fillAfter.current = false;
    if (voice.phase !== "idle") voice.start(); // leaving the quick fill: the microphone never stays on out of sight
    setStep(to);
    setSeen((s) => Math.max(s, to));
  }
  function next() {
    const errs = stepErrors(f, step);
    if (Object.keys(errs).length) {
      setErrors(errs);
      setNotice(C.errFix);
      focusFirstError();
      return;
    }
    setErrors({});
    go(step + 1);
  }

  // Speaking adds to what is already in the box (`base`: the text when the mic started).
  const micLang = langs[0] === "en" ? "en" : "ur";
  const base = useRef("");
  const heard = (t: string) => { setQuickEmpty(false); setDesc(spokenDigits(base.current ? `${base.current} ${t}` : t)); }; // a phone number shows in digits
  const voice = useVoiceInput({ lang: micLang, onText: heard, onFinal: heard });
  const mic = { ...voice, start: () => { if (voice.phase === "idle") { base.current = desc.trim(); setQuickEmpty(false); fillAfter.current = "spoken"; } voice.start(); } };
  /**
   * The form fills by itself once the parent stops speaking ("spoken": only if new words arrived). Before 2026-12-28
   * the words only landed in the box and the form stayed empty until "Fill the form" was tapped, which read as broken.
   * "asked" = "Fill the form" was tapped with the mic still on: it stops the mic and always answers.
   */
  const fillAfter = useRef<false | "spoken" | "asked">(false);
  function fill() {
    if (voice.phase === "idle") { if (desc.trim().length < MIN_DESC) setQuickEmpty(true); else void extract(); return; }
    fillAfter.current = "asked";
    voice.start();
  }
  useEffect(() => {
    const why = fillAfter.current;
    if (voice.phase !== "idle" || !why) return;
    fillAfter.current = false;
    if (why === "spoken" && (voice.problem || desc.trim() === base.current)) return;
    if (desc.trim().length >= MIN_DESC) void extract();
    else if (!voice.problem) setQuickEmpty(true); // a mic problem already explains itself
  }, [voice.phase]); // eslint-disable-line react-hooks/exhaustive-deps -- only when the mic stops; the words arrive in the same render
  // A message that opens under the Back/Next bar would never be seen: bring it above the bar (the scroll margin below).
  const quickStatus = useRef<HTMLDivElement>(null);
  useEffect(() => { if (quickEmpty || voice.problem) quickStatus.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [quickEmpty, voice.problem]);
  const quickResult = useRef<HTMLDivElement>(null);
  useEffect(() => { if (agent) quickResult.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [agent]);

  /** POST JSON and always return { ok, status, data }: never throws, so the screen can't get stuck "busy". */
  async function postJSON(url: string, body: unknown) {
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, data };
    } catch {
      return { ok: false, status: 0, data: {} };
    }
  }

  // What the quick fill last wrote. A later fill (more words spoken) may replace its own values, never the parent's corrections.
  const wrote = useRef<Partial<Form>>({});
  async function extract() {
    setBusy("extract"); setNotice(null); setQuickEmpty(false);
    const text = spokenDigits(desc); // number words that were typed
    if (text !== desc) setDesc(text);
    try {
      const { ok, status, data: j } = await postJSON("/api/register/extract", { text });
      if (!ok) return setNotice(status === 401 ? S.community.signInAgain : status === 0 ? S.community.errServer : C.quickFailed);
      const found: Partial<Form> = {};
      for (const [k, v] of Object.entries((j.fields || {}) as Record<string, unknown>)) {
        if (v == null || v === "" || !(k in EMPTY) || (Array.isArray(v) && !v.length)) continue;
        (found as Record<string, unknown>)[k] = Array.isArray(v) ? v.map(String) : String(v);
      }
      const before = wrote.current;
      wrote.current = { ...before, ...found };
      setF((x) => {
        const n = { ...x };
        for (const [k, v] of Object.entries(found) as [Key, string | string[]][]) {
          if (Array.isArray(v)) n.knownConditions = [...new Set([...x.knownConditions, ...v.filter((c) => !before.knownConditions?.includes(c))])];
          else if (!x[k] || x[k] === start[k] || x[k] === before[k]) (n as Record<string, unknown>)[k] = v;
        }
        return n;
      });
      const followUp: Msg | null = j.followUp || null;
      // District and province come with the city: naming the city is enough.
      const filled = (Object.keys(found) as Key[]).filter((k) => LABEL[k] && k !== "relationship" && !(found.city && (k === "district" || k === "province")));
      setAgent({ filled, missing: (j.missing || []) as Key[], followUp });
      if (followUp) speak(langs[0] === "en" ? followUp.en : followUp.ur, langs[0] === "en" ? "en" : "ur");
    } finally {
      setBusy(false);
    }
  }

  async function submit(force = false) {
    // Check every step first and open the first one with a problem.
    for (let i = 0; i < STEPS.length; i++) {
      const errs = stepErrors(f, i);
      if (Object.keys(errs).length) { setErrors(errs); setNotice(C.errFix); go(i); setTimeout(focusFirstError, 60); return; }
    }
    setBusy("submit"); setNotice(null); setDup(null);
    try {
      const { ok, status, data: j } = await postJSON("/api/register", { ...f, force });
      if (status === 409) return setDup(j.duplicate || { hidden: true });
      if (!ok) {
        if (status === 401) return setNotice(S.community.signInAgain);
        if (status === 0) return setNotice(S.community.errServer);
        const fields: Key[] = Array.isArray(j.fields) ? j.fields : [];
        const errs = Object.fromEntries(fields.map((k) => [k, check(f, k) || (k === "guardianPhone" ? C.errPhone : k === "dateOfBirth" ? C.errDob : C.errFix)])) as Partial<Record<Key, Msg>>;
        const at = STEPS.findIndex((s) => s.fields.some((k) => errs[k]));
        if (at >= 0) { setErrors(errs); go(at); setTimeout(focusFirstError, 60); }
        return setNotice(at >= 0 ? C.errFix : C.couldNotSave);
      }
      setDone(j);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section className="card rise mx-auto max-w-lg p-6 text-center sm:p-8" data-testid="reg-done">
        <HueChip hue="mint" className="mx-auto h-16 w-16 rounded-full"><CircleCheck size={36} /></HueChip>
        <h2 className="mt-3 text-title-2"><T s={C.doneTitle} variant="stack" /></h2>
        <p className="mt-3 text-footnote font-semibold text-ink-2"><T s={C.registryNo} /></p>
        <p className="font-mono text-title-3 tracking-wide text-tint" dir="ltr" data-testid="reg-number">{done.registryNo}</p>
        <div className="mt-4 space-y-2 text-start text-subhead"><T s={C.doneBody} variant="block" /><T s={C.doneFamily} variant="block" className="text-ink-2" /></div>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <ButtonLink href={`/child/${done.id}`} data-testid="reg-view"><T s={C.viewPlan} /></ButtonLink>
          <Button variant="ghost" onClick={() => { setDone(null); setF(start); setDesc(""); setAgent(null); wrote.current = {}; setErrors({}); setStep(0); setSeen(0); }}><T s={C.addAnother} /></Button>
        </div>
      </section>
    );
  }

  const missing = (k: Key) => !!agent?.missing.includes(k) && !f[k];
  const field = (k: Key, control: (id: string, invalid: boolean) => ReactNode, opts: { optional?: boolean } = {}) => {
    const id = `reg-${k}`;
    const err = errors[k];
    return (
      <Field key={k} htmlFor={id} label={<><T s={LABEL[k]!} />{opts.optional && <span className="ms-1 font-normal text-ink-2">(<T s={S.common.optional} />)</span>}</>}
        error={err ? <T s={err} /> : undefined} hint={!err && missing(k) ? <span className="font-semibold text-ink"><T s={C.quickMissing} /></span> : undefined}>
        {control(id, !!err)}
      </Field>
    );
  };
  const text = (k: "childName" | "birthFacility" | "city" | "district" | "motherName" | "guardianName" | "guardianPhone", extra: Record<string, unknown> = {}) =>
    function textInput(id: string, invalid: boolean) {
      return (
        <input id={id} data-testid={id} value={f[k]} onChange={(e) => set(k, e.target.value)} aria-invalid={invalid || undefined} dir="auto"
          className={cx(inputClass(invalid), missing(k) && !invalid && "ring-2 ring-warn")} {...extra} />
      );
    };

  const total = STEPS.length;
  return (
    <div className="space-y-5" ref={topRef}>
      {/* Quick fill: describe the baby in a sentence (spoken or typed); the intake agent fills the form for review */}
      {step === 0 && (
        <section className="card space-y-3 p-4" data-testid="reg-quick">
          <div className="flex items-center gap-3"><HueChip hue="violet"><Sparkles size={18} /></HueChip><span className="text-headline"><T s={C.quickTitle} /></span></div>
          <div className="text-subhead text-ink-body"><T s={C.quickBody} variant="block" /></div>
          <div className="flex items-end gap-2">
            <MicButton v={mic} disabled={!!busy} idPrefix="reg-" size={48} label={C.speak} idle="bg-sky text-on-sky" />
            <textarea rows={3} dir="auto" value={desc} onChange={(e) => { setDesc(e.target.value); setQuickEmpty(false); if (voice.problem) voice.clearProblem(); }} data-testid="reg-quick-text" aria-label={tx(C.quickTitle)} placeholder={tx(C.quickPlaceholder, " / ")}
              className={cx(inputClass(false), "min-h-12 flex-1 resize-y", quickEmpty && "ring-2 ring-warn", /[؀-ۿ]/.test(desc) && "font-urdu")} />
          </div>
          <div ref={quickStatus} className="flex flex-col gap-1 text-footnote empty:hidden" style={{ scrollMarginBottom: "calc(var(--tabbar-h, 0px) + 5.5rem)" }}>
            <MicStatus v={mic} micLang={micLang} idPrefix="reg-" form />
            {quickEmpty && <p role="alert" className="rounded-2xl bg-warn-tint px-3 py-2 text-subhead text-ink" data-testid="reg-quick-empty"><T s={C.quickEmpty} /></p>}
          </div>
          <div className="flex justify-end">
            <Button variant="tinted" onClick={fill} disabled={!!busy || voice.phase === "transcribing"} data-testid="reg-quick-fill"
              icon={busy === "extract" ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <Sparkles size={18} aria-hidden="true" />}>
              <T s={busy === "extract" ? C.quickFilling : C.quickFill} />
            </Button>
          </div>
          {agent && (
            <div className="rounded-2xl bg-sun-tint p-3 text-subhead" role="status" data-testid="reg-quick-result" ref={quickResult} style={{ scrollMarginBottom: "calc(var(--tabbar-h, 0px) + 5.5rem)" }}>
              {agent.filled.length > 0 && (
                <div className="mb-1" data-testid="reg-quick-filled">
                  <span className="font-semibold"><T s={C.quickFilled} /></span>{" "}
                  {agent.filled.map((k, i) => <span key={k}>{i > 0 && ", "}<T s={LABEL[k] as Msg} /></span>)}
                </div>
              )}
              {agent.missing.length ? (
                <>
                  <span className="font-semibold"><T s={C.quickMissing} /></span>{" "}
                  {agent.missing.map((k, i) => <span key={k}>{i > 0 && ", "}<T s={LABEL[k] ?? { en: k, roman: k, ur: k }} /></span>)}
                  {agent.followUp && <div className="mt-1"><T s={agent.followUp} variant="block" /></div>}
                </>
              ) : <T s={C.quickFound} />}
            </div>
          )}
        </section>
      )}

      {/* Progress: five segments; finished steps can be reopened */}
      <div className="space-y-2">
        <ol className="flex gap-1.5" aria-label={tx(fmt(C.stepOf, { n: step + 1, total }))}>
          {STEPS.map((s, i) => (
            <li key={i} className="flex-1">
              <button type="button" disabled={i > seen} onClick={() => go(i)} aria-current={i === step ? "step" : undefined} aria-label={tx(s.title)} data-testid={`reg-step-${i + 1}`}
                className={cx("block h-1.5 w-full rounded-full transition-colors disabled:cursor-default", i < step ? "step-num" : i === step ? "bg-sky" : "bg-grouped")} />
            </li>
          ))}
        </ol>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-title-3"><T s={STEPS[step].title} variant="stack" /></h2>
          <span className="shrink-0 text-footnote text-ink-2"><T s={fmt(C.stepOf, { n: step + 1, total })} /></span>
        </div>
      </div>

      <section className="card space-y-5 p-4 sm:p-5" data-testid={`reg-panel-${step + 1}`}>
        {step === 0 && (
          <>
            {field("childName", text("childName", { autoComplete: "off" }), { optional: true })}
            {field("dateOfBirth", (id, invalid) => (
              <input id={id} data-testid={id} type="date" value={f.dateOfBirth} max={todayISO()} onChange={(e) => set("dateOfBirth", e.target.value)} aria-invalid={invalid || undefined}
                className={cx(inputClass(invalid), missing("dateOfBirth") && !invalid && "ring-2 ring-warn")} />
            ))}
            {field("sex", (_id, invalid) => <Choice value={f.sex} options={SEX} onChange={(v) => set("sex", v)} name={tx(C.fSex)} testId="reg-sex" invalid={invalid} />)}
          </>
        )}
        {step === 1 && (
          <>
            {field("birthFacility", text("birthFacility"), { optional: true })}
            {field("city", text("city", { autoComplete: "address-level2" }), { optional: true })}
            {field("district", text("district"))}
            {field("province", (id, invalid) => (
              <select id={id} data-testid={id} value={f.province} onChange={(e) => set("province", e.target.value)} aria-invalid={invalid || undefined}
                className={cx(inputClass(invalid), missing("province") && !invalid && "ring-2 ring-warn")}>
                <option value="">{tx(C.choose)}</option>
                {PROVINCES.map((p) => <option key={p.value} value={p.value}>{tx(p.label)}</option>)}
              </select>
            ))}
          </>
        )}
        {step === 2 && (
          <>
            {field("diagnosisStatus", () => <Choice value={f.diagnosisStatus} options={DIAG} onChange={(v) => set("diagnosisStatus", v)} name={tx(C.fDiagnosis)} testId="reg-diagnosis" />)}
            <fieldset className="space-y-1.5">
              <legend className="text-subhead font-semibold"><T s={C.known} /> <span className="font-normal text-ink-2">(<T s={S.common.optional} />)</span></legend>
              <div className="flex flex-wrap gap-2 pt-1">
                {CONDITIONS.map((c) => {
                  const on = f.knownConditions.includes(c.id);
                  return (
                    <button key={c.id} type="button" aria-pressed={on} data-testid={`reg-condition-${c.id}`}
                      onClick={() => set("knownConditions", on ? f.knownConditions.filter((x) => x !== c.id) : [...f.knownConditions, c.id])}
                      className={cx("press inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-subhead font-semibold", on ? "chip-on" : "chip")}>
                      {on && <Check size={16} strokeWidth={2.6} aria-hidden="true" />}<T s={c.label} />
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </>
        )}
        {step === 3 && (
          <>
            {field("motherName", text("motherName", { autoComplete: "off" }))}
            {field("guardianName", text("guardianName", { autoComplete: "name" }))}
            {field("guardianPhone", text("guardianPhone", { inputMode: "tel", autoComplete: "tel", placeholder: "03XXXXXXXXX", dir: "ltr" }))}
            {field("relationship", () => <Choice value={f.relationship} options={REL} onChange={(v) => set("relationship", v)} name={tx(C.fRelationship)} testId="reg-relationship" />)}
            {field("literacy", () => <Choice value={f.literacy} options={LIT} onChange={(v) => set("literacy", v)} name={tx(C.fLiteracy)} testId="reg-literacy" />)}
          </>
        )}
        {step === 4 && (
          <>
            <p className="text-subhead text-ink-2"><T s={C.reviewHint} /></p>
            <dl className="card-2 divide-y divide-line overflow-hidden">
              {STEPS.slice(0, 4).map((s, i) => (
                <div key={i} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-footnote font-semibold text-ink-2"><T s={s.title} /></dt>
                    <button type="button" onClick={() => go(i)} className="press min-h-9 rounded-full px-3 text-footnote font-semibold text-tint" data-testid={`reg-edit-${i + 1}`}><T s={C.edit} /></button>
                  </div>
                  <dd className="mt-1 space-y-0.5 text-subhead">
                    {s.fields.map((k) => <ReviewLine key={k} k={k} f={f} />)}
                  </dd>
                </div>
              ))}
            </dl>
            <label className={cx("flex cursor-pointer items-start gap-3 rounded-2xl p-3 text-subhead", errors.consent ? "bg-alert-tint" : "bg-sky-tint/60")}>
              <input type="checkbox" checked={f.consent} onChange={(e) => set("consent", e.target.checked)} data-testid="reg-consent" aria-invalid={!!errors.consent || undefined}
                className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--tint)]" />
              <div className="min-w-0"><T s={C.consentText} variant="block" /></div>
            </label>
            {errors.consent && <p role="alert" className="text-subhead font-medium text-alert-ink"><T s={errors.consent} /></p>}
            {dup && (
              <div className="space-y-2 rounded-2xl bg-warn-tint p-4 text-subhead" role="alert" data-testid="reg-dup">
                <div className="flex items-center gap-2 font-semibold"><TriangleAlert size={18} aria-hidden="true" /><T s={C.dupTitle} /></div>
                {dup.hidden ? <T s={C.dupHidden} variant="block" /> : <p className="font-mono" dir="ltr">{dup.registryNo}</p>}
                <div className="flex flex-wrap gap-2 pt-1">
                  {dup.id && <ButtonLink href={`/child/${dup.id}`} variant="ghost" size="sm"><T s={C.dupOpen} /></ButtonLink>}
                  <Button variant="ghost" size="sm" onClick={() => submit(true)} data-testid="reg-dup-anyway"><T s={C.dupAnyway} /></Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {notice && <p role="status" className="rounded-2xl bg-warn-tint p-3 text-subhead" data-testid="reg-notice"><T s={notice} variant="stack" /></p>}

      {/* Back / Next stay within reach above the tab bar */}
      <div ref={bottomBar} className="sticky z-20 -mx-4 flex gap-3 bg-gradient-to-t from-bg from-70% to-transparent px-4 pb-2 pt-5" style={{ bottom: "var(--tabbar-h, 0px)" }}>
        {/* Labels stack (one line per language) so two languages never wrap mid-label */}
        {step > 0 ? (
          <Button variant="ghost" onClick={() => go(step - 1)} data-testid="reg-back" className="py-1.5" icon={<ArrowLeft size={18} className="shrink-0 rtl:rotate-180" aria-hidden="true" />}><T s={S.common.back} variant="stack" /></Button>
        ) : (
          <Link href="/child" className="press inline-flex min-h-11 items-center rounded-[14px] px-4 py-1.5 font-semibold text-tint"><T s={S.common.cancel} variant="stack" /></Link>
        )}
        <div className="flex-1" />
        {step < total - 1 ? (
          <Button onClick={next} data-testid="reg-next" className="py-1.5"><T s={C.next} variant="stack" /><ArrowRight size={18} className="shrink-0 rtl:rotate-180" aria-hidden="true" /></Button>
        ) : (
          <Button onClick={() => submit(false)} disabled={!!busy} data-testid="reg-save" className="py-1.5" icon={busy === "submit" ? <LoaderCircle size={18} className="shrink-0 animate-spin" aria-hidden="true" /> : <Check size={18} className="shrink-0" aria-hidden="true" />}>
            <T s={busy === "submit" ? C.saving : C.save} variant="stack" />
          </Button>
        )}
      </div>
    </div>
  );
}

/** One line of the review: label and value, in the family's languages. */
function ReviewLine({ k, f }: { k: Key; f: Form }) {
  const label = LABEL[k];
  if (!label) return null;
  const choice = (opts: { v: string; l: Msg }[], v: string) => opts.find((o) => o.v === v)?.l;
  let value: ReactNode;
  if (k === "sex") value = choice(SEX, f.sex) ? <T s={choice(SEX, f.sex)!} /> : null;
  else if (k === "diagnosisStatus") value = <T s={choice(DIAG, f.diagnosisStatus)!} />;
  else if (k === "relationship") value = <T s={choice(REL, f.relationship)!} />;
  else if (k === "literacy") value = <T s={choice(LIT, f.literacy)!} />;
  else if (k === "province") value = f.province ? <T s={PROVINCES.find((p) => p.value === f.province)?.label ?? { en: f.province, roman: f.province, ur: f.province }} /> : null;
  else if (k === "knownConditions") value = f.knownConditions.length ? f.knownConditions.map((c, i) => <span key={c}>{i > 0 && ", "}<T s={CONDITIONS.find((x) => x.id === c)?.label ?? { en: c, roman: c, ur: c }} /></span>) : null;
  else if (k === "dateOfBirth") value = f.dateOfBirth ? <span dir="ltr">{f.dateOfBirth}</span> : null;
  else value = (f[k] as string) ? <span dir="auto">{f[k] as string}</span> : null;
  return (
    <div className="flex flex-wrap gap-x-2">
      <span className="text-ink-2"><T s={label} />:</span>
      <span className="font-medium">{value ?? <span className="text-ink-2"><T s={C.notGiven} /></span>}</span>
    </div>
  );
}
