"use client";
import { useState } from "react";
import type { Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { Field, inputClass } from "@/components/ui/TextField";
import { cx } from "@/components/ui/cx";

const O = S.onboarding;
const monthName = (i: number, locale: string) => new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, i, 1)));
const MONTHS: Msg[] = Array.from({ length: 12 }, (_, i) => ({ en: monthName(i, "en-GB"), roman: monthName(i, "en-GB"), ur: monthName(i, "ur-PK") }));

/**
 * The child, for the community tag (lib/community-tag.ts): boy or girl, and the birth month and year. Used at sign-up
 * (JoinForm, required for families) and in Settings. `born` is "YYYY-MM", or "" until both month and year are chosen.
 */
export function ChildTagFields({ sex, born, onSex, onBorn, sexError, bornError, idPrefix = "join" }: {
  sex: string; born: string; onSex: (v: "male" | "female") => void; onBorn: (v: string) => void;
  sexError?: Msg | null; bornError?: Msg | null; idPrefix?: string;
}) {
  const tx = useTx();
  const [year, setYear] = useState(born.slice(0, 4));
  const [month, setMonth] = useState(born.slice(5, 7));
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 1950 + 1 }, (_, i) => String(thisYear - i));
  const pick = (y: string, m: string) => { setYear(y); setMonth(m); onBorn(y && m ? `${y}-${m}` : ""); };
  return (
    <>
      <Field label={<T s={O.childTitle} />} hint={<T s={O.childTagHint} />} error={sexError && <T s={sexError} />}>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tx(O.childTitle)}>
          {([["male", S.child.boy], ["female", S.child.girl]] as const).map(([v, label]) => (
            <button key={v} type="button" role="radio" aria-checked={sex === v} onClick={() => onSex(v)} data-testid={`${idPrefix}-child-${v}`}
              className={cx("press min-h-11 rounded-full px-5 font-medium", sex === v ? "chip-on" : "bg-grouped text-ink")}>
              <T s={label} />
            </button>
          ))}
        </div>
      </Field>
      <Field label={<T s={O.childBorn} />} error={bornError && <T s={bornError} />} htmlFor={`${idPrefix}-child-month`}>
        <div className="flex gap-2">
          <select id={`${idPrefix}-child-month`} value={month} onChange={(e) => pick(year, e.target.value)} aria-label={tx(O.childMonth)}
            className={cx(inputClass(!!bornError), "min-w-0 flex-[3]")} data-testid={`${idPrefix}-child-month`}>
            <option value="">{tx(O.childMonth)}</option>
            {MONTHS.map((m, i) => <option key={i} value={String(i + 1).padStart(2, "0")}>{tx(m, " / ")}</option>)}
          </select>
          <select value={year} onChange={(e) => pick(e.target.value, month)} aria-label={tx(O.childYear)} dir="ltr"
            className={cx(inputClass(!!bornError), "min-w-0 flex-[2]")} data-testid={`${idPrefix}-child-year`}>
            <option value="">{tx(O.childYear)}</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </Field>
    </>
  );
}
