import { BookOpenCheck, CircleCheck, ListChecks, MessageCircleQuestion, Stethoscope } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser, childrenForUser } from "@/lib/auth";
import { CITIES, cityInfo } from "@/lib/geo";
import { isSpecialty } from "@/lib/doctors/specialties";
import { toFacility } from "@/lib/doctors/rank";
import { appointmentsFor, publicAppointment } from "@/lib/appointments";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Card";
import { DoctorFinder } from "@/components/doctors/DoctorFinder";

export const dynamic = "force-dynamic";
const D = S.doctors;

/** Doctors: find the nearest verified hospital for a need, call or get directions, and keep the appointment dates. */
export default async function Doctors({ searchParams }: { searchParams: Promise<{ need?: string; child?: string; city?: string }> }) {
  const q = await searchParams;
  const user = await requireUser("/doctors");
  const kidsAll = user.role === "parent" ? await childrenForUser(user) : [];
  const [rows, appts] = await Promise.all([prisma.facility.findMany({ orderBy: { name: "asc" } }), appointmentsFor(user)]);
  const child = q.child ? kidsAll.find((k) => k.id === q.child) ?? null : kidsAll.length === 1 ? kidsAll[0] : null;
  // Where to start: ?city=, then the child's registered city, then the parent's own city.
  const startCity = cityInfo(q.city)?.name ?? cityInfo(child?.city || child?.district)?.name ?? cityInfo(user.city)?.name ?? null;
  const cities = [...new Map(CITIES.map((c) => [c.name, { name: c.name, urdu: c.urdu[0] || c.name }])).values()].sort((a, b) => a.name.localeCompare(b.name));

  const steps = [D.step1, D.step2, D.step3, D.step4, D.step5];
  const bring = [D.bring1, D.bring2, D.bring3, D.bring4, D.bring5, D.bring6];
  const guide = (
    <div className="space-y-6" data-testid="appt-guide">
      <Panel icon={<BookOpenCheck size={18} />} hue="lav" title={<T s={D.guideTitle} />} bodyClassName="space-y-4 text-subhead">
        <div className="text-ink-body"><T s={D.guideIntro} variant="block" /></div>
        {/* Numbered steps on a rail (MASTER.md "Dark mode v2": steps look like steps) */}
        <ol className="steps space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3">
              <span aria-hidden="true" className="step-num grid h-7 w-7 shrink-0 place-items-center rounded-full text-footnote font-bold">{i + 1}</span>
              <div className="min-w-0 flex-1 pt-0.5 text-ink-body"><T s={s} variant="block" /></div>
            </li>
          ))}
        </ol>
        <div className="flex items-start gap-2 rounded-2xl bg-sun-tint p-3 text-ink">
          <MessageCircleQuestion size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1"><T s={D.askDoctor} variant="block" /></div>
        </div>
      </Panel>
      <Panel icon={<ListChecks size={18} />} hue="mint" title={<T s={D.bringTitle} />} bodyClassName="text-subhead">
        <ul className="space-y-2">
          {bring.map((b, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <CircleCheck size={17} className="mt-0.5 shrink-0 text-ok" aria-hidden="true" />
              <div className="min-w-0 flex-1 text-ink-body"><T s={b} variant="stack" /></div>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="px-1 text-footnote text-ink-2"><T s={D.guideSource} variant="block" /></div>
    </div>
  );

  return (
    <div>
      <PageHeader title={S.common.tabDoctors} subtitle={D.subtitle} wide icon={<Stethoscope size={24} aria-hidden="true" />} hue="teal" />
      <div className="mx-auto max-w-[1100px] px-4 sm:px-6">
        <DoctorFinder
          facilities={rows.map(toFacility)}
          cities={cities}
          initialNeed={isSpecialty(q.need) ? q.need : "pediatrics"}
          initialCity={startCity}
          kids={kidsAll.map((k) => ({ id: k.id, name: k.name || k.registryNo }))}
          initialChildId={child?.id ?? null}
          appointments={appts.map((a) => publicAppointment(a, user.id))}>
          {guide}
        </DoctorFinder>
      </div>
    </div>
  );
}
