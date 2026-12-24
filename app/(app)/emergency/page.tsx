import Link from "next/link";
import { BatteryWarning, Brain, ChevronRight, CircleAlert, Droplet, Flame, HeartPulse, Moon, PersonStanding, Phone, Siren, Stethoscope, Sun, Thermometer, Waves, Wind, Zap, type LucideIcon } from "lucide-react";
import { sessionUserIfReachable } from "@/lib/auth";
import { S } from "@/lib/i18n/strings";
import type { Msg } from "@/lib/i18n";
import { T } from "@/components/i18n/T";
import { PageHeader } from "@/components/ui/PageHeader";
import { ButtonLink } from "@/components/ui/Button";
import { HueChip, IconChip } from "@/components/ui/Card";
import { EmergencyCheck } from "@/components/emergency/EmergencyCheck";

const E = S.emergency;
const SIGNS: [LucideIcon, Msg][] = [
  [Wind, E.signBlue], [HeartPulse, E.signFeed], [CircleAlert, E.signGut], [Thermometer, E.signFever], [Zap, E.signFits],
  [Moon, E.signWake], [Sun, E.signYellow], [Droplet, E.signBleed], [PersonStanding, E.signNeck], [CircleAlert, E.signChoke],
  [BatteryWarning, E.signSwallowed], [Brain, E.signHead], [Flame, E.signBurn], [Waves, E.signWater],
];

/**
 * Public on purpose: no account, works offline (precached by the service worker), shows all languages before one is
 * chosen, and opens even when the database can't be reached (sessionUserIfReachable: the signed-out version).
 */
export default async function EmergencyPage() {
  const user = await sessionUserIfReachable();
  return (
    <div>
      <PageHeader title={E.title} subtitle={E.subtitle} wide icon={<Siren size={24} aria-hidden="true" />} hue="alert" />
      {/* A PC: the call button and the signs, with "describe what you see" beside them (.split) */}
      <div className="page page-wide split gap-5">
        <div className="split-main space-y-5">
          <section className="rounded-[24px] bg-alert p-5 text-on-alert" aria-label="1122">
            <ButtonLink href="tel:1122" variant="onAlert" size="lg" full icon={<Phone size={22} aria-hidden="true" />} data-testid="call-1122">
              <T s={E.callNow} variant="stack" className="items-center text-center" />
            </ButtonLink>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-subhead font-medium"><T s={E.callNote} variant="stack" /></p>
              <a href="tel:115" className="press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-black/15 px-4 font-semibold">
                <Phone size={16} aria-hidden="true" /><T s={S.common.callEdhi} />
              </a>
            </div>
          </section>

          {/* The danger signs: a coral-chipped panel (coral is right here: this is the urgent screen) */}
          <section className="card overflow-hidden" aria-labelledby="signs-title">
            <header className="flex items-start gap-3 px-4 pb-2.5 pt-4 sm:px-5">
              <HueChip hue="alert" className="mt-0.5"><Siren size={18} /></HueChip>
              {/* scroll-mt: "See the danger signs" (EmergencyCheck) jumps here, clear of the sticky header */}
              <h2 id="signs-title" className="min-w-0 flex-1 scroll-mt-28 text-title-3"><T s={E.signsTitle} variant="stack" /></h2>
            </header>
            <ul className="grid grid-cols-1 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))]">
              {SIGNS.map(([Icon, s], i) => (
                <li key={i} className="flex items-start gap-3 border-t border-line px-4 py-3 sm:px-5">
                  <IconChip tone="alert"><Icon size={18} /></IconChip>
                  <span className="pt-0.5"><T s={s} variant="stack" /></span>
                </li>
              ))}
            </ul>
            <div className="flex items-start gap-2 border-t border-line px-4 py-3 text-subhead text-ink-body sm:px-5">
              <Stethoscope size={17} className="mt-0.5 shrink-0 text-tint" aria-hidden="true" /><T s={E.tellDoctor} variant="stack" />
            </div>
          </section>

        </div>
        <div className="split-side space-y-5">
          <EmergencyCheck signedIn={!!user} />

          <Link href="/breathing" className="card press flex items-center gap-4 p-4" data-testid="emergency-breathing">
            <HueChip hue="sky" className="h-11 w-11"><Wind size={22} /></HueChip>
            <span className="min-w-0 flex-1">
              <span className="block text-headline"><T s={E.breathingTitle} variant="stack" /></span>
              <span className="mt-0.5 block text-subhead text-ink-2"><T s={E.breathingBody} variant="stack" /></span>
            </span>
            <ChevronRight size={20} className="text-ink-2 rtl:rotate-180" aria-hidden="true" />
          </Link>

          {user && (
            <Link href="/doctors?need=pediatrics" className="press flex min-h-11 items-center justify-center rounded-xl font-semibold text-tint">
              <T s={E.findHospital} />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
