"use client";
import { useEffect, useState } from "react";
import { Check, MessageCircle, Shapes, Sprout, type LucideIcon } from "lucide-react";
import { dayKey, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { cx } from "@/components/ui/cx";
import { KEYS } from "@/components/storage";

const C = S.child;
type Step = { id: string; title: Msg; sub: Msg; Icon: LucideIcon; badge: string };
const k = (id: "st0a" | "st0b" | "st0c" | "st1a" | "st1b" | "st1c" | "st2a" | "st2b" | "st2c" | "st3a" | "st3b" | "st3c") => ({ title: C[id], sub: C[`${id}Sub`] });
const ICONS: [LucideIcon, string][] = [[Sprout, "bg-sage-tint text-sage-ink"], [Shapes, "bg-terra-tint text-terra-ink"], [MessageCircle, "bg-lilac-tint text-lilac-ink"]];
/** Everyday play by age (months): general, well-known home activities; nothing medical, nothing scored. */
const BANDS: { under: number; ids: ("st0a" | "st0b" | "st0c" | "st1a" | "st1b" | "st1c" | "st2a" | "st2b" | "st2c" | "st3a" | "st3b" | "st3c")[] }[] = [
  { under: 3, ids: ["st0a", "st0b", "st0c"] },
  { under: 12, ids: ["st1a", "st1b", "st1c"] },
  { under: 36, ids: ["st2a", "st2b", "st2c"] },
  { under: Infinity, ids: ["st3a", "st3b", "st3c"] },
];

/**
 * Little steps at home (the growth garden's sprouts): three everyday play ideas for the child's age. "Try today"
 * ticks are kept on this phone only (they are not health data the plan depends on) and start fresh each day.
 */
export function HomeSteps({ childId, ageMonths }: { childId: string; ageMonths: number }) {
  const band = BANDS.find((b) => ageMonths < b.under) ?? BANDS[BANDS.length - 1];
  const steps: Step[] = band.ids.map((id, i) => ({ id, ...k(id), Icon: ICONS[i][0], badge: ICONS[i][1] }));
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(KEYS.homeSteps(childId)) || "null");
      if (v && v.day === dayKey(Date.now()) && Array.isArray(v.done)) setDone(v.done);
    } catch { /* storage blocked */ }
  }, [childId]);
  const toggle = (id: string) => setDone((d) => {
    const next = d.includes(id) ? d.filter((x) => x !== id) : [...d, id];
    try { localStorage.setItem(KEYS.homeSteps(childId), JSON.stringify({ day: dayKey(Date.now()), done: next })); } catch { /* storage blocked */ }
    return next;
  });
  return (
    <section className="space-y-2.5" data-testid="home-steps" aria-labelledby="home-steps-h">
      <h2 id="home-steps-h" className="flex items-center gap-2.5 px-1 text-headline">
        <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-xl bg-sage-tint text-sage-ink"><Sprout size={17} /></span><T s={C.stepsTitle} />
      </h2>
      {steps.map(({ id, title, sub, Icon, badge }) => {
        const on = done.includes(id);
        return (
          // Wraps: with large text or two languages the button moves under the words instead of off the screen.
          <div key={id} className="card flex flex-wrap items-center gap-3 p-3.5" data-step={id}>
            <span aria-hidden="true" className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-[14px]", badge)}><Icon size={20} /></span>
            <span className="read min-w-0 flex-[1_1_9rem]">
              <span className="block font-extrabold leading-snug"><T s={title} variant="stack" /></span>
              <span className="mt-0.5 block text-footnote text-ink-2 text-pretty"><T s={sub} variant="stack" /></span>
            </span>
            <button type="button" aria-pressed={on} onClick={() => toggle(id)} data-testid={`step-${id}`}
              className={cx("press ms-auto inline-flex min-h-10 max-w-full items-center gap-1 rounded-full px-3 text-start text-footnote font-extrabold", on ? "btn-grad" : "bg-sage-tint text-sage-ink")}>
              {on && <Check size={14} strokeWidth={3} aria-hidden="true" />}<T s={on ? C.doneToday : C.tryToday} />
            </button>
          </div>
        );
      })}
      <p className="px-1 text-footnote text-ink-2"><T s={C.stepsNote} /></p>
    </section>
  );
}
