"use client";
import { useEffect, useState } from "react";
import { CalendarCheck, CalendarDays, CalendarPlus, Check, Download, LoaderCircle, Trash2 } from "lucide-react";
import { dayKey, fmtDate, fmtTime, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { SPECIALTY_LABEL } from "@/lib/doctors/specialties";
import { NEEDS } from "@/lib/doctors/needs";
import type { PublicAppointment } from "@/lib/appointments";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { Button } from "@/components/ui/Button";
import { HueChip } from "@/components/ui/Card";
import { Field, inputClass } from "@/components/ui/TextField";
import { Sheet } from "@/components/ui/Sheet";
import { cx } from "@/components/ui/cx";

const D = S.doctors;
export type Appt = PublicAppointment;
export interface Prefill { placeName?: string; facilityId?: string | null; specialty?: string; childId?: string | null }

const specialtyLabel = (s: string): Msg => {
  const l = SPECIALTY_LABEL[s];
  return l ? { en: l.en.split(" (")[0], roman: l.roman.split(" (")[0], ur: l.ur.split(" (")[0] } : NEEDS.find((n) => n.id === s)?.label ?? D.otherDoctor;
};
/** Pakistan has no daylight saving: a date and time typed on the form are always UTC+5. */
const toISO = (date: string, time: string) => new Date(`${date}T${time || "09:00"}:00+05:00`).toISOString();

/** The form to save an appointment the family booked by phone or at the OPD. */
export function AppointmentSheet({ open, onClose, prefill, kids, onSaved }: {
  open: boolean; onClose: () => void; prefill: Prefill; kids: { id: string; name: string }[]; onSaved: (a: Appt) => void;
}) {
  const tx = useTx();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [place, setPlace] = useState("");
  const [specialty, setSpecialty] = useState("pediatrics");
  const [childId, setChildId] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ date?: Msg; place?: Msg }>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDate(dayKey(Date.now() + 86_400_000)); setTime("09:00");
    setPlace(prefill.placeName || ""); setSpecialty(prefill.specialty || "pediatrics");
    setChildId(prefill.childId || (kids.length === 1 ? kids[0].id : "")); setNote(""); setErrors({}); setFailed(false);
  }, [open, prefill, kids]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const errs: { date?: Msg; place?: Msg } = {};
    if (!date) errs.date = D.errDate;
    if (place.trim().length < 2) errs.place = D.errPlace;
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setFailed(false);
    try {
      const res = await fetch("/api/appointments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeName: place.trim(), specialty, startsAt: toISO(date, time), childId: childId || null, facilityId: prefill.facilityId || null, note: note.trim() || null }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.appointment) { if (j?.fields?.includes("startsAt")) setErrors({ date: D.errDate }); else setFailed(true); return; }
      onSaved(j.appointment);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={<T s={D.saveAppt} />} closeLabel={tx(S.common.close)}>
      <form onSubmit={save} className="space-y-4" data-testid="appt-form">
        <div className="grid grid-cols-2 gap-3">
          <Field label={<T s={D.apptDate} />} htmlFor="appt-date" error={errors.date ? <T s={errors.date} /> : undefined}>
            <input id="appt-date" data-testid="appt-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass(!!errors.date)} aria-invalid={!!errors.date || undefined} />
          </Field>
          <Field label={<T s={D.apptTime} />} htmlFor="appt-time">
            <input id="appt-time" data-testid="appt-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputClass(false)} />
          </Field>
        </div>
        <Field label={<T s={D.apptPlace} />} htmlFor="appt-place" error={errors.place ? <T s={errors.place} /> : undefined}>
          <input id="appt-place" data-testid="appt-place" value={place} onChange={(e) => setPlace(e.target.value)} dir="auto" className={inputClass(!!errors.place)} aria-invalid={!!errors.place || undefined} />
        </Field>
        <Field label={<T s={D.apptSpecialty} />} htmlFor="appt-specialty">
          <select id="appt-specialty" data-testid="appt-specialty" value={specialty} onChange={(e) => setSpecialty(e.target.value)} className={inputClass(false)}>
            {NEEDS.map((n) => <option key={n.id} value={n.id}>{tx(n.label)}</option>)}
            <option value="other">{tx(D.otherDoctor)}</option>
          </select>
        </Field>
        {kids.length > 0 && (
          <Field label={<T s={D.apptChild} />} htmlFor="appt-child">
            <select id="appt-child" data-testid="appt-child" value={childId} onChange={(e) => setChildId(e.target.value)} className={inputClass(false)}>
              {kids.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
              <option value="">{tx(D.noChildLink)}</option>
            </select>
          </Field>
        )}
        <Field label={<T s={D.apptNote} />} htmlFor="appt-note">
          <textarea id="appt-note" data-testid="appt-note" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} dir="auto" className={cx(inputClass(false), "resize-y")} />
        </Field>
        {failed && <p role="alert" className="rounded-xl bg-warn-tint p-3 text-subhead"><T s={D.errSave} /></p>}
        <Button type="submit" full size="lg" disabled={busy} data-testid="appt-save"
          icon={busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}>
          <T s={S.common.save} />
        </Button>
      </form>
    </Sheet>
  );
}

/** The family's saved appointments: upcoming first, then earlier ones; add to calendar, mark done, delete. */
export function AppointmentList({ appointments, onChange, onAdd, notice }: { appointments: Appt[]; onChange: (list: Appt[]) => void; onAdd: () => void; notice?: Msg | null }) {
  const langs = useLangs();
  const tx = useTx();
  const [now] = useState(() => Date.now());
  const upcoming = appointments.filter((a) => a.status === "booked" && new Date(a.startsAt).getTime() >= now - 2 * 3600_000);
  const earlier = appointments.filter((a) => !upcoming.includes(a)).reverse();

  async function patch(a: Appt, status: "done" | "cancelled") {
    const res = await fetch(`/api/appointments/${a.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }).catch(() => null);
    const j = res?.ok ? await res.json().catch(() => null) : null;
    if (j?.appointment) onChange(appointments.map((x) => (x.id === a.id ? j.appointment : x)));
  }
  async function remove(a: Appt) {
    if (!window.confirm(tx(D.confirmDelete))) return;
    const res = await fetch(`/api/appointments/${a.id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) onChange(appointments.filter((x) => x.id !== a.id));
  }

  const Row = ({ a }: { a: Appt }) => (
    <li className="space-y-2 px-4 py-3" data-testid="appt-row" data-appt-id={a.id}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={cx("icon-chip mt-0.5 h-10 w-10 rounded-xl", a.status === "booked" ? "bg-sky-tint text-tint" : "bg-grouped text-ink-2")}>
          {a.status === "done" ? <CalendarCheck size={20} /> : <CalendarDays size={20} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold" suppressHydrationWarning>
            <T s={fmtDate(a.startsAt, langs, { weekday: "short", day: "numeric", month: "short" })} /> · <span dir="ltr">{fmtTime(a.startsAt, langs)}</span>
          </div>
          <div className="text-subhead" dir="auto">{a.placeName}</div>
          <div className="text-footnote text-ink-2"><T s={specialtyLabel(a.specialty)} />{a.childName && <> · {a.childName}</>}</div>
          {a.note && <div className="mt-1 text-footnote text-ink-2" dir="auto">{a.note}</div>}
        </div>
        {a.status !== "booked" && (
          <span className="shrink-0 rounded-full bg-grouped px-2.5 py-0.5 text-footnote font-semibold text-ink-2"><T s={a.status === "done" ? D.statusDone : D.statusCancelled} /></span>
        )}
      </div>
      <div className="flex flex-wrap gap-2 ps-[3.25rem]">
        <a href={`/api/appointments/${a.id}/ics`} download className="press inline-flex min-h-9 items-center gap-1.5 rounded-full bg-sky-tint px-3 text-footnote font-semibold text-tint" data-testid="appt-ics">
          <Download size={14} aria-hidden="true" /><T s={D.addToCalendar} />
        </a>
        {a.status === "booked" && (
          <button type="button" onClick={() => patch(a, "done")} className="press inline-flex min-h-9 items-center gap-1.5 rounded-full bg-grouped px-3 text-footnote font-semibold" data-testid="appt-done">
            <Check size={14} aria-hidden="true" /><T s={D.markDone} />
          </button>
        )}
        <button type="button" onClick={() => remove(a)} aria-label={tx(S.common.delete)} className="press inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-footnote font-semibold text-alert-ink hover:bg-alert-tint" data-testid="appt-delete">
          <Trash2 size={14} aria-hidden="true" /><T s={S.common.delete} />
        </button>
      </div>
    </li>
  );

  return (
    <section className="card overflow-hidden" id="appointments" data-testid="appt-list" aria-labelledby="appts-title">
      <header className="flex flex-wrap items-center gap-3 px-4 pb-2 pt-4 sm:px-5">
        <HueChip hue="amber"><CalendarDays size={18} /></HueChip>
        <h2 id="appts-title" className="min-w-0 flex-[1_1_7rem] text-headline"><T s={D.yourAppts} /></h2>
        <Button variant="tinted" size="sm" onClick={onAdd} data-testid="appt-add" icon={<CalendarPlus size={16} aria-hidden="true" />} className="py-1.5"><T s={D.addAppt} variant="stack" /></Button>
      </header>
      <div className="space-y-2 px-4 pb-4 sm:px-5">
        {notice && <p role="status" className="rounded-2xl bg-sky-tint p-3 text-subhead text-ink" data-testid="appt-notice"><T s={notice} /></p>}
        {appointments.length === 0 ? (
          <div className="card-2 flex items-start gap-3 p-3.5 text-subhead text-ink-body">
            <HueChip hue="amber" className="h-10 w-10"><CalendarPlus size={18} /></HueChip>
            <div className="min-w-0 flex-1"><T s={D.noAppts} variant="block" /></div>
          </div>
        ) : (
          <>
            {upcoming.length > 0 && <ul className="card-2 divide-y divide-line overflow-hidden p-0" aria-label={tx(D.upcoming)}>{upcoming.map((a) => <Row key={a.id} a={a} />)}</ul>}
            {earlier.length > 0 && (
              <details className="group">
                <summary className="press flex min-h-11 cursor-pointer list-none items-center px-2 text-footnote font-semibold text-ink-2"><T s={D.past} /> ({earlier.length})</summary>
                <ul className="card-2 divide-y divide-line overflow-hidden p-0">{earlier.map((a) => <Row key={a.id} a={a} />)}</ul>
              </details>
            )}
          </>
        )}
      </div>
    </section>
  );
}
