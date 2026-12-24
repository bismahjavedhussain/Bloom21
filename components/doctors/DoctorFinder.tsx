"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Building2, CalendarPlus, Check, ChevronRight, LoaderCircle, LocateFixed, Lock, MapPin, Search, Siren, Stethoscope } from "lucide-react";
import { fmt, tx as txOf, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { nearestCity } from "@/lib/geo";
import { NEEDS } from "@/lib/doctors/needs";
import { SPECIALTY_LABEL } from "@/lib/doctors/specialties";
import { countOffering, rankFacilities, type Facility } from "@/lib/doctors/rank";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { cx } from "@/components/ui/cx";
import { Badge, HueChip, Panel } from "@/components/ui/Card";
import { FacilityCard } from "./FacilityCard";
import { AppointmentList, AppointmentSheet, type Appt, type Prefill } from "./Appointments";

const D = S.doctors;

/**
 * The self-service finder. All 26 verified hospitals come with the page and are ranked here on the phone,
 * so a GPS position never leaves the device and the finder keeps working with a weak connection.
 */
export function DoctorFinder({ facilities, cities, initialNeed, initialCity, kids, initialChildId, appointments, children }: {
  facilities: Facility[]; cities: { name: string; urdu: string }[]; initialNeed: string; initialCity: string | null;
  kids: { id: string; name: string }[]; initialChildId: string | null; appointments: Appt[]; children?: ReactNode;
}) {
  const langs = useLangs();
  const tx = useTx();
  const [need, setNeed] = useState(initialNeed);
  const [city, setCity] = useState<string | null>(initialCity);
  const [from, setFrom] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locErr, setLocErr] = useState(false);
  const [list, setList] = useState<Appt[]>(appointments);
  const [sheet, setSheet] = useState<Prefill | null>(null);
  const [notice, setNotice] = useState<Msg | null>(null);
  const chipRow = useRef<HTMLDivElement>(null);
  // A preset need (from a checkup or from Sage) may sit off-screen in the swipeable row: bring it into view.
  useEffect(() => {
    const row = chipRow.current;
    const el = row?.querySelector<HTMLElement>("[aria-checked=true]");
    if (!row || !el || row.scrollWidth <= row.clientWidth) return;
    // Scroll the row only (never the page): centre the chip, measured physically so right-to-left works too.
    const r = row.getBoundingClientRect(), c = el.getBoundingClientRect();
    row.scrollBy({ left: c.left + c.width / 2 - (r.left + r.width / 2) });
  }, []);

  // A need without its own chip (Sage may link to "heart surgery") is shown as an extra chip at the front.
  const chips = useMemo(() => {
    if (NEEDS.some((n) => n.id === initialNeed) || !SPECIALTY_LABEL[initialNeed]) return NEEDS;
    const l = SPECIALTY_LABEL[initialNeed];
    const short: Msg = { en: l.en.split(" (")[0], roman: l.roman.split(" (")[0], ur: l.ur.split(" (")[0] };
    return [{ id: initialNeed, label: short, icon: Stethoscope, hue: "sky" as const }, ...NEEDS];
  }, [initialNeed]);
  const offering = countOffering(facilities, need);
  const results = useMemo(() => rankFacilities(facilities, { specialty: need, city, from, limit: 5 }), [facilities, need, city, from]);
  const needMsg = chips.find((n) => n.id === need)?.label ?? SPECIALTY_LABEL[need] ?? D.otherDoctor;

  function locate() {
    if (!navigator.geolocation) { setLocErr(true); return; }
    setLocating(true); setLocErr(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setFrom(here);
        setCity(nearestCity(here.lat, here.lon).name);
        setLocating(false);
      },
      () => { setLocErr(true); setLocating(false); },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60_000 },
    );
  }

  const cityLabel = (name: string) => {
    const c = cities.find((x) => x.name === name);
    return txOf({ en: name, roman: name, ur: c?.urdu || name }, langs);
  };

  return (
    <>
      {/* A PC: the search and its results, with the appointments and the guide beside them (.split).
          min-w-0: columns otherwise grow to fit the unwrapped chip row and the page scrolls sideways */}
      <div className="split gap-6">
        <div className="split-main min-w-0 space-y-5">
          {/* Urgent only: the coral panel (MASTER.md "Dark mode v2") */}
          <Link href="/emergency" className="alert-panel press flex items-center gap-3 rounded-[20px] px-3.5 py-3 text-subhead font-semibold" data-testid="doctors-emergency">
            <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-alert text-on-alert"><Siren size={19} /></span>
            <span className="min-w-0 flex-1"><T s={D.emergencyNote} variant="stack" /></span>
            <ChevronRight size={18} className="shrink-0 rtl:rotate-180" aria-hidden="true" />
          </Link>

          <Panel id="need-title" icon={<Search size={18} />} hue="sky" title={<T s={D.needTitle} />}>
            {/* Phones: one swipeable row (labels stacked per language); a PC, with no swiping: wrapped. Each need has its own colour and icon. */}
            {/* chip-row: the chosen chip's ring and shadow fit inside the padding (a scroller clips what's outside it) */}
            <div ref={chipRow} className="chip-row -mx-4 -mb-2 -mt-1 flex gap-2 overflow-x-auto px-4 pb-3 pt-2 [scrollbar-width:none] lg:flex-wrap" role="radiogroup" aria-label={tx(D.needTitle)}>
              {chips.map(({ id, label, icon: Icon, hue }) => {
                const on = need === id;
                return (
                  <button key={id} type="button" role="radio" aria-checked={on} onClick={() => setNeed(id)} data-testid={`need-${id}`}
                    className={cx("chip press inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full py-1 pe-3.5 ps-1 text-start text-subhead font-semibold leading-tight", on && "chip-on")}>
                    <span aria-hidden="true" className={cx("hue-dot", `hue-${on ? "sky" : hue}`)}>
                      {on ? <Check size={15} strokeWidth={2.6} /> : <Icon size={15} />}
                    </span>
                    <T s={label} variant="stack" className="whitespace-nowrap" />
                  </button>
                );
              })}
            </div>
          </Panel>

          <Panel id="where-title" icon={<MapPin size={18} />} hue="teal" title={<T s={D.whereTitle} />}>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={locate} disabled={locating} data-testid="use-location"
                className="press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-sky-tint px-4 py-1.5 text-start text-subhead font-semibold leading-tight text-tint disabled:opacity-60">
                {locating ? <LoaderCircle size={16} className="shrink-0 animate-spin" aria-hidden="true" /> : <LocateFixed size={16} className="shrink-0" aria-hidden="true" />}
                <T s={locating ? D.locating : D.useLocation} variant="stack" />
              </button>
              <select value={city || ""} onChange={(e) => { setCity(e.target.value || null); setFrom(null); }} aria-label={tx(D.chooseCity)} data-testid="city-select"
                className="chip min-h-11 min-w-0 flex-[1_1_9rem] rounded-full px-4 font-semibold">
                <option value="">{tx(D.chooseCity)}</option>
                {cities.map((c) => <option key={c.name} value={c.name}>{cityLabel(c.name)}</option>)}
              </select>
            </div>
            <p className="mt-2 flex items-center gap-1.5 px-1 text-footnote text-ink-2" data-testid="where-status">
              {!locErr && !(from && city) && <Lock size={12} className="shrink-0" aria-hidden="true" />}
              {locErr ? <T s={D.locationDenied} /> : from && city ? <T s={fmt(D.nearYou, { city: { en: city, roman: city, ur: cities.find((c) => c.name === city)?.urdu || city } })} /> : <T s={D.locationPrivate} />}
            </p>
          </Panel>

          <section className="space-y-3" aria-labelledby="results-title" data-testid="doctor-results">
            <h2 id="results-title" className="flex items-center gap-3 px-1 text-headline">
              <HueChip hue="indigo"><Building2 size={18} /></HueChip>
              <span className="min-w-0 flex-1"><T s={D.results} /></span>
              {city && results.length > 0 && <Badge tone="sky">{results.length}</Badge>}
            </h2>
            {!city && <p className="px-1 text-subhead text-ink-2"><T s={D.pickCity} /></p>}
            {offering === 0 && (
              <p className="rounded-2xl bg-warn-tint p-3 text-subhead text-ink" data-testid="none-offer"><T s={fmt(D.noneOffer, { need: needMsg })} variant="stack" /></p>
            )}
            {results.map((f) => (
              <FacilityCard key={f.id} f={f} details label={SPECIALTY_LABEL[f.matchedSpecialty] ?? null}
                action={
                  <button type="button" onClick={() => setSheet({ placeName: f.name, facilityId: f.id, specialty: need, childId: initialChildId })} data-testid="facility-save"
                    className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-sun px-3.5 text-subhead font-semibold text-on-sun">
                    <CalendarPlus size={16} aria-hidden="true" /><T s={D.saveAppt} />
                  </button>
                } />
            ))}
            <p className="px-1 text-footnote text-ink-2"><T s={D.listNote} variant="stack" /></p>
          </section>
        </div>

        <aside className="split-side min-w-0 space-y-6">
          <AppointmentList appointments={list} onChange={setList} notice={notice}
            onAdd={() => setSheet({ specialty: need, childId: initialChildId })} />
          {children}
        </aside>
      </div>

      <AppointmentSheet open={!!sheet} onClose={() => setSheet(null)} prefill={sheet || {}} kids={kids}
        onSaved={(a) => {
          setList((xs) => [...xs, a].sort((x, y) => x.startsAt.localeCompare(y.startsAt)));
          setSheet(null);
          setNotice(D.apptSaved);
          requestAnimationFrame(() => document.getElementById("appointments")?.scrollIntoView({ behavior: "smooth", block: "start" }));
        }} />
    </>
  );
}
