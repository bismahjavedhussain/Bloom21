"use client";
import { useMemo, useState } from "react";
import { Printer, Share2, Siren, Stethoscope } from "lucide-react";
import { CREDITS, day, doctorSummary, heartFacts, shortSigns } from "@/lib/heart-facts";
import type { HeartRow } from "@/lib/heart-log";
import { same, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { HEART_LEVEL } from "@/lib/i18n/strings/heart";
import { T } from "@/components/i18n/T";
import { LangProvider, useLangs } from "@/components/i18n/LangProvider";
import { ShareSheet, type ShareSection } from "@/components/share/ShareSheet";
import { BloomMark } from "@/components/ui/Brand";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { HeartChart } from "./HeartChart";
import { isConcern } from "./parts";

const H = S.heart;
const QUESTIONS = [H.qRate, H.qEcho, H.qChange];
/** How many checks fit on the printed page. */
const ROWS = 12;

export interface DoctorChild {
  name: string | null; ageMonths: number;
  /** In English, for the sheet: "7 months", "14 May 2026", "boy", "Down syndrome (no karyotype on record)". */
  age: string; born: string; sex: string; diagnosis: string; conditions: string[];
}

/**
 * The page for the heart doctor: the family shows it, prints it on one A4 page (the print rules are in app/globals.css), saves
 * it as a PDF or sends it as text. The screen around it is in the family's language; the sheet itself is in English, for the
 * doctor. All of it comes from the saved checks and fixed words (lib/heart-facts.ts), never from AI.
 */
export function DoctorPage({ child, heart, history, trial, now }: { child: DoctorChild; heart: boolean; history: HeartRow[]; trial: boolean; now: Date }) {
  const langs = useLangs();
  const [share, setShare] = useState(false);
  const facts = useMemo(() => heartFacts(history, child.ageMonths, now), [history, child.ageMonths, now]);
  const d = useMemo(() => doctorSummary(facts, child.ageMonths, trial), [facts, child.ageMonths, trial]);
  const about = `${child.age} old (born ${child.born}), ${child.sex}. ${child.diagnosis}.`;
  const record = child.conditions.length ? `On record: ${child.conditions.join(", ")}${heart ? "" : "; no heart condition"}.` : "No heart condition or other illness on record.";

  function print() {
    setShare(false);
    setTimeout(() => window.print(), 60); // the sheet above the page has to be gone first
  }

  const sections: ShareSection[] = [
    { id: "child", label: S.common.incNameAge, lines: () => [child.name ? `${child.name}, ${about}` : about, record] },
    { id: "concern", label: H.incConcern, lines: () => [d.concern, ...d.why.map((w) => `• ${w}`), ...(d.seen ? [d.seen] : [])] },
    { id: "numbers", label: H.incNumbers, title: same("Breathing and weight"), lines: () => d.numbers.map(([k, v]) => `• ${k}: ${v}`) },
    { id: "ticked", label: H.incTicked, title: same("Reported by the parent, last 90 days"), lines: () => d.ticked.map((x) => `• ${x}`) },
    { id: "counts", label: H.incCounts, title: same("Breaths a minute asleep, newest first"), lines: () => [[...facts.points].reverse().slice(0, 8).map((p) => `${p.bpm} (${day(p.at)}${p.stood ? ", stood out" : ""})`).join(", ")] },
    { id: "questions", label: H.incQuestions, title: same("The family would like to ask"), lines: () => QUESTIONS.map((q) => `• ${q.en}`) },
    { id: "note", label: H.incNote, title: same("How it works"), lines: () => [...d.method, CREDITS], on: false },
  ];

  return (
    <div className="space-y-4">
      <div className="space-y-3 print:hidden">
        <div className="text-subhead text-ink-body"><T s={H.doctorIntro} variant="block" /></div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={print} className="flex-[1_1_12rem] py-2" icon={<Printer size={18} className="shrink-0" aria-hidden="true" />} data-testid="doctor-print"><T s={H.doctorPrint} /></Button>
          <Button variant="tinted" onClick={() => setShare(true)} className="flex-[1_1_8rem] py-2" icon={<Share2 size={18} className="shrink-0" aria-hidden="true" />} data-testid="doctor-share"><T s={S.common.share} /></Button>
        </div>
        {/* In English they are on the sheet itself. */}
        {langs[0] !== "en" && (
          <section className="card-2 p-4 text-subhead" data-testid="doctor-ask">
            <h2 className="font-bold"><T s={H.doctorAsk} /></h2>
            <ul className="mt-1.5 list-disc space-y-1.5 ps-5 text-ink-body">{QUESTIONS.map((q: Msg, i) => <li key={i}><T s={q} /></li>)}</ul>
          </section>
        )}
      </div>
      <LangProvider langs={["en"]}>
        <Sheet child={child} about={about} record={record} heart={heart} history={history} now={now} facts={facts} d={d} />
      </LangProvider>
      {share && <ShareSheet open onClose={() => setShare(false)} sections={sections} doctorLang="en" onPrint={print} footer={H.doctorFooter} />}
    </div>
  );
}

/** The sheet the doctor reads, in English. */
function Sheet({ child, about, record, heart, history, now, facts, d }: {
  child: DoctorChild; about: string; record: string; heart: boolean; history: HeartRow[]; now: Date;
  facts: ReturnType<typeof heartFacts>; d: ReturnType<typeof doctorSummary>;
}) {
  const rows = history.slice(0, ROWS);
  const level = facts.open?.level;
  const urgent = level === "emergency" || level === "today";
  return (
    <article lang="en" dir="ltr" className="doctor-sheet card space-y-4 p-4 text-subhead print:space-y-3" data-testid="doctor-sheet">
      <header className="flex items-start gap-3 border-b border-line-strong pb-3">
        <BloomMark size={34} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 className="text-headline">Heart watch: summary for the doctor</h2>
          <p className="text-footnote text-ink-2">{day(now, true)}. Made by the family with Bloom 21, an app for families of children with Down syndrome.</p>
        </div>
      </header>

      <section data-testid="doctor-child">
        {child.name && <h3 className="text-title-3">{child.name}</h3>}
        <p>{about}</p>
        <p className={cx(heart && "font-semibold")}>{record}</p>
      </section>

      <section className={cx("flex items-start gap-3 rounded-2xl p-3.5", urgent ? "alert-panel" : "border border-line bg-surface-2")} data-testid="doctor-concern" data-level={level ?? "none"}>
        {level === "emergency" ? <Siren size={20} className="mt-0.5 shrink-0" aria-hidden="true" /> : <Stethoscope size={20} className={cx("mt-0.5 shrink-0", !urgent && "text-ink-2")} aria-hidden="true" />}
        <div className="min-w-0 flex-1">
          <p className={cx(d.why.length > 0 && "font-bold")}>{d.concern}</p>
          {d.why.length > 0 && <ul className="mt-1 list-disc space-y-0.5 ps-5">{d.why.map((w, i) => <li key={i}>{w}</li>)}</ul>}
          {d.seen && <p className="mt-1">{d.seen}</p>}
        </div>
      </section>

      <div className={cx("space-y-4", facts.points.length > 1 && "print:grid print:grid-cols-[1.15fr_1fr] print:gap-6 print:space-y-0")}>
        {[false, true].map((paper) => <HeartChart key={String(paper)} points={facts.points} usual={facts.usual} ageMonths={child.ageMonths} now={now} paper={paper} className={paper ? "hidden print:block" : "print:hidden"} />)}
        <div className="space-y-4 print:space-y-3">
          <dl className="divide-y divide-line border-y border-line" data-testid="doctor-numbers">
            {d.numbers.map(([k, v]) => (
              <div key={k} className="flex flex-wrap gap-x-3 py-1.5"><dt className="min-w-0 flex-[1_1_8rem] text-ink-2">{k}</dt><dd className="min-w-0 flex-[1.4_1_11rem] font-semibold">{v}</dd></div>
            ))}
          </dl>
          <section data-testid="doctor-ticked">
            <h3 className="font-bold">Reported by the parent, last 90 days</h3>
            {d.ticked.length ? <ul className="mt-1 list-disc space-y-0.5 ps-5">{d.ticked.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="text-ink-2">Nothing was ticked as new or worse.</p>}
          </section>
        </div>
      </div>

      <table className="w-full border-collapse text-footnote" data-testid="doctor-checks">
        <caption className="pb-1 text-start text-subhead font-bold">Checks{history.length > ROWS && `, the newest ${ROWS} of ${history.length}`}</caption>
        <thead>
          <tr className="border-b border-line-strong text-ink-2">{["Date", "Breaths a minute", "Reported by the parent, app's advice"].map((t) => <th key={t} scope="col" className="py-1 pe-3 text-start align-bottom font-semibold print:py-0.5">{t}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const said = [...shortSigns(p), ...(p.weightKg != null ? [`${p.weightKg} kg`] : [])].join(", ");
            return (
              <tr key={p.id} className="border-b border-line align-top">
                <td className="whitespace-nowrap py-1 pe-3 print:py-0.5">{day(p.at)}</td>
                <td className="py-1 pe-3 print:py-0.5">{p.bpm == null ? "not counted" : <><strong className="text-subhead leading-none">{p.bpm}</strong> {p.asleep ? "" : "awake, "}by {p.by === "parent" ? "the parent" : "video"}</>}</td>
                <td className="py-1 print:py-0.5">{said}{isConcern(p.level) && <>{said && ". "}<strong>{HEART_LEVEL[p.level].en}</strong></>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <section data-testid="doctor-questions">
        <h3 className="font-bold">The family would like to ask</h3>
        <ol className="mt-1 list-decimal space-y-1 ps-5">
          {/* On paper: room for the doctor's answer. */}
          {QUESTIONS.map((q, i) => <li key={i}><span className="print:flex print:items-end print:gap-3"><span>{q.en}</span><span aria-hidden="true" className="hidden h-[1.5em] flex-1 border-b border-dotted border-line-strong print:block" /></span></li>)}
        </ol>
      </section>

      <section className="space-y-1.5 border-t border-line pt-3 text-footnote text-ink-2 print:space-y-1 print:pt-2" data-testid="doctor-method">
        <h3 className="font-bold">How it works</h3>
        {d.method.map((m, i) => <p key={i}>{m}</p>)}
        <p>{CREDITS}</p>
      </section>
    </article>
  );
}
