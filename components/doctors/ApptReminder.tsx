import Link from "next/link";
import { CalendarClock, ChevronRight } from "lucide-react";
import { dayKey, fmtDate, fmtTime, type Lang, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { SPECIALTY_LABEL } from "@/lib/doctors/specialties";
import { needLabel } from "@/lib/doctors/needs";
import { T } from "@/components/i18n/T";
import { HueChip } from "@/components/ui/Card";

type A = { id: string; startsAt: Date; placeName: string; specialty: string; status: string; child?: { name: string | null } | null };
/** "Pediatric cardiologist (child heart doctor)" → "Pediatric cardiologist", in each language. */
const shortLabel = (m: Msg): Msg => ({ en: m.en.split(" (")[0], roman: m.roman.split(" (")[0], ur: m.ur.split(" (")[0] });

/** The next booked appointment if it is today or tomorrow (Pakistan time): shown on Sage, with what to bring. */
export function ApptReminder({ appointments, langs }: { appointments: A[]; langs: Lang[] }) {
  const now = Date.now();
  const today = dayKey(now), tomorrow = dayKey(now + 86_400_000);
  const next = appointments.find((a) => a.status === "booked" && a.startsAt.getTime() >= now - 2 * 3600_000 && [today, tomorrow].includes(dayKey(a.startsAt)));
  if (!next) return null;
  const full = SPECIALTY_LABEL[next.specialty];
  const label = full ? shortLabel(full) : needLabel(next.specialty) ?? S.doctors.otherDoctor;
  return (
    <Link href="/doctors#appointments" className="card press mb-4 flex items-start gap-3 p-4" data-testid="appt-reminder"
      style={{ background: "radial-gradient(420px 160px at 0% 0%, color-mix(in srgb, var(--hue-amber) 14%, transparent), transparent 70%), var(--sheen), var(--surface)" }}>
      <HueChip hue="amber" className="h-10 w-10"><CalendarClock size={20} /></HueChip>
      <span className="min-w-0 flex-1 text-subhead">
        <span className="block font-semibold"><T s={dayKey(next.startsAt) === today ? S.doctors.apptToday : S.doctors.apptTomorrow} /></span>
        {/* Separate parts, so text that reads the same in every language (date, place) appears once */}
        <span className="mt-0.5 block font-medium">
          <T s={fmtDate(next.startsAt, langs, { weekday: "short", day: "numeric", month: "short" })} /> · <span dir="ltr">{fmtTime(next.startsAt, langs)}</span>
        </span>
        <span className="block"><T s={label} />{next.child?.name && <> · {next.child.name}</>}</span>
        <span className="block" dir="auto">{next.placeName}</span>
        <span className="mt-1 block text-ink-2"><T s={S.doctors.bringReminder} /></span>
      </span>
      <ChevronRight size={18} className="mt-2.5 shrink-0 text-ink-2 rtl:rotate-180" aria-hidden="true" />
    </Link>
  );
}
