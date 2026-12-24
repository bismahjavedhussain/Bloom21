"use client";
import { fmt } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { BloomMark } from "@/components/ui/Brand";
import { HueChip, type Hue } from "@/components/ui/Card";
import { TABS } from "./nav";
import { Sprig } from "./Sprig";

const ABOUT: Record<string, { sub: typeof S.child.subtitle; hue: Hue }> = {
  sage: { sub: fmt(S.sage.heroSub, { name: S.sage.yourChild }), hue: "mint" },
  community: { sub: S.community.subtitle, hue: "amber" },
  child: { sub: S.child.subtitle, hue: "rose" },
  doctors: { sub: S.doctors.subtitle, hue: "sky" },
};

/**
 * The sign-in pages on a PC: who Bloom 21 is and what is inside, beside the form (owner, 2026-12-25: a website on a PC,
 * not a phone column). Hidden on phones and tablets, where the form has the screen to itself and its own logo.
 */
export function BrandSide() {
  // Before a language is chosen both are shown: the names alone then, or the list would be longer than the window.
  const one = useLangs().length === 1;
  return (
    <aside className="brand-side relative hidden overflow-hidden lg:block" data-testid="brand-side">
      <Sprig className="pointer-events-none absolute -bottom-24 -start-20 h-[30rem] w-[30rem] text-leaf opacity-[0.2]" />
      <Sprig className="pointer-events-none absolute -end-16 -top-24 h-[22rem] w-[22rem] rotate-180 text-leaf opacity-[0.14]" />
      <div className="sticky top-0 flex min-h-dvh flex-col justify-center px-12 py-10">
        <div className="mx-auto w-full max-w-[27rem]">
          <div className="flex items-center gap-4">
            <BloomMark size={76} className="shrink-0" />
            <p className="text-[2.5rem] font-extrabold leading-none tracking-tight" lang="en">Bloom 21</p>
          </div>
          <div className="read mt-5 text-title-3 text-ink-body text-pretty"><T s={S.common.tagline} variant="stack" className="gap-1" /></div>
          <ul className="mt-8 space-y-5">
            {TABS.map(({ id, label, icon: Icon }) => (
              <li key={id} className="flex items-start gap-3.5">
                <HueChip hue={ABOUT[id].hue} className="h-11 w-11 rounded-[15px]"><Icon size={22} /></HueChip>
                <span className={one ? "min-w-0 flex-1" : "min-w-0 flex-1 self-center"}>
                  <span className="block text-headline"><T s={label} /></span>
                  {one && <span className="mt-0.5 block text-subhead text-ink-2 text-pretty"><T s={ABOUT[id].sub} /></span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}
