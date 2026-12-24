"use client";
import type { ReactNode } from "react";
import { CircleAlert, Phone, Siren, Stethoscope } from "lucide-react";
import { LIMITS, recheckWith, type HeartInput, type HeartLevel, type HeartReason } from "@/lib/heart";
import { fmt, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { reasonMsg } from "@/lib/i18n/strings/heart";
import { T } from "@/components/i18n/T";
import { ButtonLink } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";

const H = S.heart;

/** The levels that ask the family to do something. */
export type ConcernLevel = "emergency" | "today" | "soon" | "recheck";
export const isConcern = (l: HeartLevel): l is ConcernLevel => l !== "learning" && l !== "none";

export interface HeartChild { id: string; name: string | null; ageMonths: number }

/** What the box says for each level. Fixed words, never AI. */
function words(level: ConcernLevel, p: { by: HeartInput["by"]; reasons: HeartReason[] }, name: Msg, heart: boolean, ageMonths: number): { title: Msg; body?: Msg; last?: Msg } {
  if (level === "emergency") return { title: S.breathing.rEmergency };
  if (level === "today") return { title: fmt(heart ? H.rTodayHeart : H.rToday, { name }), body: heart ? H.rTodayHeartBody : H.rTodayBody, last: fmt(H.rIfWorse, { name }) };
  if (level === "soon") return { title: H.rSoon, body: H.rSoonBody };
  const r = p.reasons.find((x) => x.code === "fast_once" || x.code === "faster_once");
  if (recheckWith(p) === "count") {
    const body = r?.code === "faster_once" ? fmt(H.rCountHigh, { bpm: r.bpm, usual: Math.round(r.usual) }) : r?.code === "fast_once" ? fmt(H.rCountFast, { bpm: r.bpm }) : undefined;
    return { title: H.rCount, body, last: ageMonths < 2 ? H.rCantCountYoung : H.rCantCount };
  }
  return { title: H.rFilm, body: r?.code === "faster_once" ? fmt(H.rFilmBody, { bpm: r.bpm, usual: Math.round(r.usual) }) : undefined, last: H.rFilmCant };
}

/**
 * A concern: what to do, why, and the buttons. On the result screen and on the child's page. An emergency is solid coral with
 * the 1122 button, a doctor today soft coral, the others amber. `children`: the caller's own buttons.
 */
export function ConcernBox({ level, by, reasons, child, ageMonths, name, heart, when, later = false, children, testId }: {
  level: ConcernLevel; by: HeartInput["by"]; reasons: HeartReason[]; child: HeartChild;
  /** The age at that check: it decides the words for the signs. */ ageMonths: number;
  name: Msg; heart: boolean;
  /** On the child's page: the day of the check, and whether the half hour before the second film is over. */ when?: Msg; later?: boolean;
  children?: ReactNode; testId: string;
}) {
  const w = words(level, { by, reasons }, name, heart, ageMonths);
  const title = level === "recheck" && later ? H.filmAgain : w.title;
  const Icon = level === "emergency" ? Siren : level === "recheck" ? CircleAlert : Stethoscope;
  // A recheck's text already says what stood out.
  const why = level === "recheck" ? [] : reasons.filter((r) => r.code !== "bit_faster" && r.code !== "slower_once" && r.code !== "two_signs");
  return (
    <section className={cx("space-y-3 rounded-[22px] p-4", level === "emergency" ? "bg-alert text-on-alert" : level === "today" ? "alert-panel" : "bg-warn-tint text-ink")}
      role={level === "emergency" || level === "today" ? "alert" : "status"} data-testid={testId} data-level={level}>
      <div className="flex items-start gap-3">
        <Icon size={24} className={cx("mt-0.5 shrink-0", level === "soon" || level === "recheck" ? "text-warn" : "")} aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <h2 className="text-headline"><T s={title} /></h2>
          {when && <div className="text-footnote font-semibold" suppressHydrationWarning><T s={when} /></div>}
          {w.body && <div className="text-subhead"><T s={w.body} variant="block" /></div>}
        </div>
      </div>
      {level === "emergency" && (
        <ButtonLink href="tel:1122" variant="onAlert" size="lg" className="py-2 text-start" icon={<Phone size={18} className="shrink-0" aria-hidden="true" />}><T s={S.common.call1122} variant="stack" /></ButtonLink>
      )}
      {why.length > 0 && (
        <div className="text-subhead" data-testid={`${testId}-why`}>
          <div className="font-bold"><T s={H.whyTitle} /></div>
          <ul className="mt-1 list-disc space-y-1 ps-5">
            {why.map((r, i) => <li key={i}><T s={reasonMsg(r, ageMonths)} /></li>)}
          </ul>
        </div>
      )}
      {(level === "today" || level === "soon") && (
        <ButtonLink href={`/doctors?child=${child.id}&need=${heart ? "pediatric_cardiology" : "pediatrics"}`} variant={level === "today" ? "danger" : "primary"} className="py-2 text-start"
          icon={<Stethoscope size={18} className="shrink-0" aria-hidden="true" />} data-testid={`${testId}-doctor`}><T s={heart ? H.findHeart : H.findChild} /></ButtonLink>
      )}
      {children}
      {w.last && <div className="text-subhead"><T s={w.last} variant="block" /></div>}
    </section>
  );
}

/** The usual rate in words: "about 28 / minute", or how far the learning is. */
export const usualMsg = (usual: number | null, learned: number): Msg =>
  usual != null ? fmt(H.usualIs, { n: Math.round(usual) }) : fmt(H.usualLearning, { n: Math.min(learned, LIMITS.learnFrom), of: LIMITS.learnFrom });

export const SEVERITY: Record<HeartLevel, string> = {
  emergency: "bg-alert text-on-alert", today: "bg-alert-tint text-alert-ink", soon: "bg-warn-tint text-warn", recheck: "bg-warn-tint text-warn",
  // never green: a check that raised no concern still isn't "fine" (safety rule)
  learning: "bg-grouped text-ink", none: "bg-grouped text-ink",
};
