import Link from "next/link";
import { notFound } from "next/navigation";
import { Baby, CalendarDays, CalendarPlus, CircleCheck, ClipboardList, Dna, Download, FileText, HeartPulse, MessageCircleHeart, Phone, Siren, Sprout, UsersRound, Volume2, Wind } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser, childrenForUser } from "@/lib/auth";
import { partnerChildWhere } from "@/lib/partners";
import { ageInMonths, ageMsg, isCritical, shortTitle, taskTitle } from "@/lib/care/schedule";
import { publicReport } from "@/lib/reports";
import { getProvider } from "@/lib/llm/provider";
import { SPECIALTY_LABEL } from "@/lib/doctors/specialties";
import { fmt, fmtDate, fmtTime, joinMsg, same, tx, type Msg } from "@/lib/i18n";
import { getLangs } from "@/lib/i18n/server";
import { S } from "@/lib/i18n/strings";
import { CONDITIONS } from "@/lib/i18n/strings/child";
import { BREATH_RESULT } from "@/lib/i18n/strings/breathing";
import { T } from "@/components/i18n/T";
import { PageHeader } from "@/components/ui/PageHeader";
import { ButtonLink } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { TaskList } from "@/components/child/TaskList";
import { HomeSteps } from "@/components/child/HomeSteps";
import { ChildShare } from "@/components/child/ChildShare";
import { HueChip, Panel, type Hue } from "@/components/ui/Card";
import { ReportsPanel } from "@/components/child/reports/ReportsPanel";
import { HeartPanel } from "@/components/heart/HeartPanel";
import { hasHeartCondition, heartHistory, heartWatch, heartWatchFor } from "@/lib/heart-log";

export const dynamic = "force-dynamic";
const C = S.child;
type Tab = "care" | "breathing" | "appointments" | "reports";
const TABS: { key: Tab; label: Msg; icon: typeof ClipboardList; hue: Hue }[] = [
  { key: "care", label: C.segCare, icon: Sprout, hue: "mint" },
  { key: "breathing", label: C.segBreathing, icon: Wind, hue: "sky" },
  { key: "appointments", label: C.segAppointments, icon: CalendarDays, hue: "amber" },
  { key: "reports", label: S.reports.seg, icon: FileText, hue: "lav" },
];
const SEX: Record<string, Msg> = { male: C.boy, female: C.girl, unknown: C.sexUnknown };
const REL: Record<string, Msg> = { mother: S.onboarding.relMother, father: S.onboarding.relFather, other: S.onboarding.relOther };

export default async function ChildPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab: tabParam } = await searchParams;
  const tab: Tab = tabParam === "breathing" || tabParam === "appointments" || tabParam === "reports" ? tabParam : "care";
  const user = await requireUser(`/child/${encodeURIComponent(id)}`);
  const allowed = await childrenForUser(user);
  if (!allowed.some((c) => c.id === id)) notFound();
  const [langs, child] = await Promise.all([
    getLangs(),
    prisma.child.findUnique({
      where: { id },
      include: {
        careTasks: { orderBy: { dueDate: "asc" } },
        guardians: true,
        breathChecks: { orderBy: { createdAt: "desc" }, take: 20 },
        appointments: { where: { status: { not: "cancelled" } }, orderBy: { startsAt: "asc" }, take: 30 },
      },
    }),
  ]);
  if (!child) notFound();

  const now = new Date();
  const months = ageInMonths(child.dateOfBirth);
  const conditions: string[] = JSON.parse(child.knownConditions || "[]");
  const name: Msg = child.name ? same(child.name) : C.baby;
  const subtitle = joinMsg([ageMsg(child.dateOfBirth), SEX[child.sex], child.city || child.district]);

  // Mentor matching: parents of older children in the same city (or province), first names only.
  // A partner's health worker is shown mentors from that partner's families only (lib/partners.ts).
  const mentorScope = user.role === "partner_worker" && user.partner ? [await partnerChildWhere(user.partner)] : [];
  const mentors = tab === "care" ? await prisma.child.findMany({
    where: { id: { not: child.id }, OR: [{ city: child.city || "__" }, { province: child.province }], dateOfBirth: { lt: new Date(child.dateOfBirth.getTime() - 2 * 365 * 86400000) }, guardians: { some: { userId: { not: null } } }, AND: mentorScope },
    include: { guardians: { include: { user: true } } }, take: 3,
  }) : [];

  const upcoming = child.appointments.filter((a) => a.startsAt >= now);
  const past = child.appointments.filter((a) => a.startsAt < now).reverse();

  // Reports are private to the child's parents (lib/reports): staff see a note instead.
  const isParent = user.role === "parent";
  const reports = tab === "reports" && isParent
    ? (await prisma.report.findMany({ where: { childId: child.id }, include: { findings: { orderBy: { position: "asc" } } }, orderBy: [{ testDate: "desc" }, { createdAt: "desc" }], take: 200 })).map(publicReport)
    : [];
  const heartRows = tab === "breathing" && heartWatchFor(child.dateOfBirth, now) ? await heartHistory(child.id) : null;
  const taskOptions = child.careTasks.map((t) => ({ id: t.id, code: t.code, title: shortTitle(taskTitle(t)), status: t.status, dueDate: t.dueDate.toISOString() }));
  const shareData = {
    name: child.name, age: ageMsg(child.dateOfBirth), dob: child.dateOfBirth.toISOString(),
    conditions: conditions.map((c) => CONDITIONS.find((x) => x.id === c)?.label ?? same(c.replace(/_/g, " "))),
    tasks: child.careTasks.map((t) => ({ title: shortTitle(taskTitle(t)), dueDate: t.dueDate.toISOString(), status: t.status })),
    appointments: child.appointments.map((a) => ({ startsAt: a.startsAt.toISOString(), placeName: a.placeName, specialty: SPECIALTY_LABEL[a.specialty] ?? same(a.specialty) })),
  };

  return (
    <div>
      <PageHeader title={name} subtitle={subtitle} back={{ href: "/child", label: S.common.tabChild }} wide icon={<Baby size={24} aria-hidden="true" />} hue="mint"
        accessory={
          <div className="space-y-3">
            <ChildShare data={shareData} />
            {/* Four sections as soft chips in one scrolling row; the open one is sage with its leaf icon. */}
            <nav aria-label={tx(C.sections, langs)} className="chip-row -mx-4 -my-2 flex gap-2 overflow-x-auto px-4 pt-2 pb-3 [scrollbar-width:none] lg:flex-wrap" data-testid="child-sections">
              {TABS.map(({ key, label, icon: Icon, hue }) => {
                const on = key === tab;
                return (
                  <Link key={key} href={`/child/${child.id}${key === "care" ? "" : `?tab=${key}`}`} scroll={false} aria-current={on ? "page" : undefined} data-testid={`seg-${key}`}
                    className={cx("press flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-subhead font-bold leading-tight", on ? "chip-on" : "chip")}>
                    <Icon size={16} className={cx("shrink-0", `hue-${hue}`)} style={{ color: on ? "currentColor" : "var(--hue)" }} aria-hidden="true" /><T s={label} variant="stack" className="t-even" />
                  </Link>
                );
              })}
            </nav>
          </div>
        } />

      <div className="page page-wide space-y-5">
        {months < 3 && (
          <section role="note" className="alert-panel flex items-start gap-3 rounded-[20px] p-4" data-testid="first-months">
            <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-alert text-on-alert"><Siren size={20} /></span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold"><T s={C.firstMonthsTitle} /></div>
              <div className="mt-1 text-subhead"><T s={C.firstMonths} variant="block" /></div>
              <ButtonLink href="tel:1122" variant="danger" className="mt-3 py-2 text-start" icon={<Phone size={18} className="shrink-0" aria-hidden="true" />}><T s={S.common.call1122} variant="stack" /></ButtonLink>
            </div>
          </section>
        )}

        {/* A PC: the open section, with the child's summary and contacts beside it whichever section is open (.split).
            Phones: the summary comes after the checkups. min-w-0: columns otherwise grow to their widest line (large
            text) and the page scrolls sideways */}
        <div className="split gap-5">
          <div className="split-main min-w-0 space-y-5">
            {tab === "care" && (
              <>
                <TaskList canEdit childName={child.name} tasks={child.careTasks.map((t) => ({ id: t.id, code: t.code, title: taskTitle(t), dueDate: t.dueDate.toISOString(), status: t.status, critical: isCritical(t.code), specialist: t.specialist }))} />
                <HomeSteps childId={child.id} ageMonths={months} />
                <div className="px-1 text-footnote text-ink-2"><T s={C.planSource} variant="block" /></div>
              </>
            )}
            {heartRows && (
              <HeartPanel child={{ id: child.id, name: child.name, ageMonths: months }} heart={hasHeartCondition(child.knownConditions)} history={heartRows}
                userId={user.id} parent={isParent} trial={heartWatch() === "trial"} now={now} />
            )}
            {tab === "breathing" && (
              <section className="card overflow-hidden" data-testid="breathing-history" aria-labelledby="breath-h">
                <header className="flex flex-wrap items-center gap-3 px-4 pb-2 pt-4 sm:px-5">
                  <HueChip hue="sky"><Wind size={18} /></HueChip>
                  <h2 id="breath-h" className="min-w-0 flex-[1_1_7rem] text-headline"><T s={C.breathHistory} /></h2>
                  <ButtonLink href="/breathing" variant="primary" size="sm" icon={<Wind size={16} aria-hidden="true" />}><T s={C.newCheck} /></ButtonLink>
                </header>
                {child.breathChecks.length ? (
                  <>
                    <ul className="divide-y divide-line border-t border-line">
                      {child.breathChecks.map((b) => {
                        const urgent = b.result === "emergency" || b.result === "fast";
                        return (
                          <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-subhead sm:px-5" data-testid="breath-row">
                            <span className="shrink-0 rounded-lg bg-grouped px-2 py-1 text-footnote font-semibold text-ink-2" suppressHydrationWarning><T s={fmtDate(b.createdAt, langs, { day: "numeric", month: "short" })} /></span>
                            <span className="min-w-0 flex-[1_1_8rem] text-ink-body">
                              {b.tapBpm != null ? <T s={fmt(C.counted, { n: b.tapBpm })} /> : <T s={C.noCount} />}
                              {b.videoBpm != null && <span className="text-ink-2"> · <T s={fmt(C.videoAbout, { n: Math.round(b.videoBpm) })} /></span>}
                            </span>
                            {/* never green: a count that isn't fast still isn't "normal" (safety rule) */}
                            <span className={cx("rounded-full px-2.5 py-0.5 text-footnote font-semibold", urgent ? "bg-alert-tint text-alert-ink" : b.result === "not_fast_by_count" ? "bg-grouped text-ink" : "bg-warn-tint text-warn")}>
                              <T s={BREATH_RESULT[b.result] ?? same(b.result.replace(/_/g, " "))} />
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="border-t border-line px-4 py-3 text-footnote text-ink-2 sm:px-5"><T s={fmt(C.fastIs, { n: child.breathChecks[0].threshold })} variant="block" /></div>
                  </>
                ) : <p className="px-4 pb-4 text-subhead text-ink-2 sm:px-5"><T s={C.noBreathChecks} /></p>}
              </section>
            )}

            {tab === "reports" && (isParent ? (
              <ReportsPanel child={{ id: child.id, name: child.name }} initial={reports} consented={!!user.reportsConsentAt} tasks={taskOptions} cloud={getProvider() !== "ollama"} />
            ) : (
              <p className="card p-4 text-subhead text-ink-2" data-testid="reports-staff-note"><T s={S.reports.staffNote} /></p>
            ))}

            {tab === "appointments" && (
              <section className="card space-y-3 overflow-hidden pb-4" data-testid="appointments" aria-labelledby="appts-h">
                {/* The header is the title alone: the long "Find a doctor and save the date" button sat beside it and
                    covered it on phones (2026-12-11), so it is the section's own full-width button, under the list. */}
                <header className="flex items-center gap-3 px-4 pt-4">
                  <HueChip hue="amber"><CalendarDays size={18} /></HueChip>
                  <h2 id="appts-h" className="min-w-0 flex-1 text-headline"><T s={C.segAppointments} /></h2>
                </header>
                {child.appointments.length === 0 && (
                  <div className="card-2 mx-4 flex items-center gap-3 p-3.5 text-subhead text-ink-body sm:mx-5">
                    <HueChip hue="amber" className="h-10 w-10"><CalendarPlus size={18} /></HueChip><T s={C.noAppointments} />
                  </div>
                )}
                {[{ title: C.upcoming, list: upcoming }, { title: C.past, list: past }].map(({ title, list }) => list.length > 0 && (
                  <div key={title.en} className="space-y-1.5 px-4 sm:px-5">
                    <h3 className="px-1 text-footnote font-semibold text-ink-2"><T s={title} /></h3>
                    <ul className="card-2 divide-y divide-line overflow-hidden p-0">
                      {list.map((a) => (
                        <li key={a.id} className="flex items-start gap-3 px-4 py-3" data-testid="appointment-row">
                          <HueChip hue={a.startsAt >= now ? "amber" : "sky"} className="mt-0.5 h-10 w-10"><CalendarDays size={20} /></HueChip>
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold" suppressHydrationWarning>
                              <T s={fmtDate(a.startsAt, langs, { weekday: "short", day: "numeric", month: "short" })} /> · <span dir="ltr">{fmtTime(a.startsAt, langs)}</span>
                            </span>
                            <span className="block text-subhead">{a.placeName}</span>
                            <span className="block text-footnote text-ink-2"><T s={SPECIALTY_LABEL[a.specialty] ?? same(a.specialty)} /></span>
                            {a.note && <span className="mt-1 block text-footnote text-ink-2" dir="auto">{a.note}</span>}
                            {(a.userId === user.id || user.role === "parent") && (
                              <a href={`/api/appointments/${a.id}/ics`} download className="press mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-sky-tint px-3 text-footnote font-semibold text-tint">
                                <Download size={14} aria-hidden="true" /><T s={S.doctors.addToCalendar} />
                              </a>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <div className="px-4">
                  <ButtonLink href={`/doctors?child=${child.id}`} variant="tinted" full icon={<CalendarDays size={18} aria-hidden="true" />} data-testid="appointments-find">
                    <T s={C.findAndSave} variant="stack" />
                  </ButtonLink>
                </div>
              </section>
            )}
          </div>
          <aside className={cx("split-side min-w-0 space-y-5", tab !== "care" && "hidden lg:block")}>
            <Panel icon={<HeartPulse size={18} />} hue="rose" title={<T s={C.summaryTitle} />} testId="child-summary" bodyClassName="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-footnote text-ink-2">
                <T s={C.registryNo} /><span className="rounded-md bg-grouped px-1.5 py-0.5 font-mono text-ink" dir="ltr">{child.registryNo}</span>
              </div>
              <div className="card-2 flex items-start gap-2 p-2.5 text-subhead text-ink-body">
                {child.diagnosisStatus === "confirmed_karyotype"
                  ? <CircleCheck size={17} className="mt-0.5 shrink-0 text-ok" aria-hidden="true" />
                  : <Dna size={17} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />}
                <T s={child.diagnosisStatus === "confirmed_karyotype" ? C.diagConfirmed : C.diagSuspectedShort} />
              </div>
              {conditions.length > 0 && (
                <div>
                  <div className="text-footnote font-semibold text-ink-2"><T s={C.known} /></div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {conditions.map((c) => <span key={c} className="chip rounded-full px-2.5 py-1 text-footnote font-medium"><T s={CONDITIONS.find((x) => x.id === c)?.label ?? same(c.replace(/_/g, " "))} /></span>)}
                  </div>
                </div>
              )}
              <div className="flex flex-col gap-2 pt-1">
                <ButtonLink href="/sage" variant="tinted" icon={<MessageCircleHeart size={18} aria-hidden="true" />}>
                  <T s={child.name ? fmt(C.askSageAbout, { name: child.name }) : S.emergency.askSage} />
                </ButtonLink>
                <ButtonLink href="/breathing" variant="ghost" icon={<Wind size={18} aria-hidden="true" />}><T s={S.common.checkBreathing} /></ButtonLink>
              </div>
            </Panel>
            {tab === "care" && <Panel icon={<UsersRound size={18} />} hue="amber" title={<T s={C.mentorsTitle} />} testId="mentors">
              <p className="-mt-1 text-footnote text-ink-2"><T s={C.mentorsBody} /></p>
              {mentors.length ? (
                <ul className="mt-2 space-y-2">
                  {mentors.map((m) => {
                    const first = m.guardians[0]?.user?.name?.split(" ")[0] || m.guardians[0]?.name.split(" ")[0] || "";
                    return (
                      <li key={m.id} className="card-2 flex items-center gap-2.5 p-2.5 text-subhead">
                        <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sun text-footnote font-bold text-on-sun">{first.slice(0, 1).toUpperCase()}</span>
                        <span className="min-w-0 flex-1"><b>{first}</b><span className="block text-footnote text-ink-2"><T s={joinMsg([fmt(C.mentorChild, { age: ageMsg(m.dateOfBirth) }), m.city || m.district], ", ")} /></span></span>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="mt-2 text-subhead text-ink-2"><T s={C.noMentors} /></p>}
              <ButtonLink href="/community" variant="ghost" size="sm" full className="mt-3"><T s={C.openCommunity} /></ButtonLink>
            </Panel>}
            <Panel icon={<Phone size={18} />} hue="lav" title={<T s={C.contacts} />} testId="contacts" bodyClassName="text-subhead">
              <ul className="space-y-2">
                {child.guardians.map((g) => (
                  <li key={g.id} className="card-2 p-2.5">
                    <span className="font-semibold">{g.name}</span> · <T s={REL[g.relationship] ?? same(g.relationship)} />
                    <span className="block text-footnote text-ink-2" dir="ltr">{g.phone}</span>
                    {g.literacy === "voice_only" && <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-sky-tint px-2 py-0.5 text-footnote font-semibold text-tint"><Volume2 size={12} aria-hidden="true" /><T s={C.prefersVoice} /></span>}
                  </li>
                ))}
              </ul>
            </Panel>
          </aside>
        </div>
      </div>
    </div>
  );
}
