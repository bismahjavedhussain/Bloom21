import Link from "next/link";
import { Baby, CalendarClock, CalendarDays, ChevronRight, ClipboardList, Plus, Sprout } from "lucide-react";
import { requireUser, childrenForUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ageMsg, shortTitle, taskTitle } from "@/lib/care/schedule";
import { fmt, tx } from "@/lib/i18n";
import { getLangs } from "@/lib/i18n/server";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { PageHeader } from "@/components/ui/PageHeader";
import { ButtonLink } from "@/components/ui/Button";
import { GardenPlant } from "@/components/child/GardenPlant";
import { Badge, HueChip } from "@/components/ui/Card";

export const dynamic = "force-dynamic";
const C = S.child;

/** The Child tab. Parents: their children (or a prompt to register). Staff: recent registrations. */
export default async function ChildList() {
  const user = await requireUser("/child");
  const staff = user.role !== "parent";
  const [langs, kids] = await Promise.all([getLangs(), childrenForUser(user)]);
  const shown = staff ? kids.slice(0, 30) : kids;
  const now = new Date();
  const tasks = await prisma.careTask.findMany({
    where: { childId: { in: shown.map((k) => k.id) } },
    select: { childId: true, code: true, title: true, titleUr: true, status: true, dueDate: true },
    orderBy: { dueDate: "asc" },
  });

  const cards = shown.map((k) => {
    const mine = tasks.filter((t) => t.childId === k.id);
    const done = mine.filter((t) => t.status === "done").length;
    const overdue = mine.filter((t) => t.dueDate <= now && t.status !== "done").length;
    const comingUp = mine.filter((t) => t.dueDate > now && t.status !== "done").length;
    const next = mine.find((t) => t.status !== "done");
    return { k, done, overdue, comingUp, next };
  });

  return (
    <div>
      <PageHeader title={S.common.tabChild} subtitle={staff ? C.staffSubtitle : C.subtitle} wide={staff} icon={<Baby size={24} aria-hidden="true" />} hue="mint"
        accessory={cards.length > 0 ? (
          <ButtonLink href="/child/new" variant="tinted" size="sm" className="py-1.5 text-start" icon={<Plus size={16} className="shrink-0" aria-hidden="true" />} data-testid="register-child">
            <T s={staff ? C.registerStart : C.addAnother} variant="stack" />
          </ButtonLink>
        ) : undefined} />
      <div className={staff ? "page page-wide" : "page"}>
        {cards.length === 0 ? (
          <section className="card rise p-6 text-center sm:p-8" data-testid="register-hero">
            <HueChip hue="mint" className="mx-auto h-16 w-16 rounded-[20px]"><Baby size={34} /></HueChip>
            <h2 className="mt-4 text-title-2"><T s={C.heroTitle} variant="stack" /></h2>
            <p className="mx-auto mt-2 max-w-md text-subhead text-ink-2"><T s={C.heroBody} variant="stack" /></p>
            <ButtonLink href="/child/new" size="lg" className="mt-5" icon={<ClipboardList size={20} aria-hidden="true" />} data-testid="register-child">
              <T s={C.registerStart} />
            </ButtonLink>
          </section>
        ) : (
          <section className="space-y-2">
            {staff && (
              <h2 className="flex items-center gap-3 px-1 text-headline">
                <HueChip hue="mint"><ClipboardList size={18} /></HueChip><T s={C.recent} />
              </h2>
            )}
            <div className={staff ? "grid grid-cols-1 gap-3 lg:grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))]" : "space-y-3"}>
              {cards.map(({ k, done, overdue, comingUp, next }) => (
                <Link key={k.id} href={`/child/${k.id}`} data-testid="child-card" className="card press flex flex-wrap items-center gap-3 p-4 hover:border-line-strong">
                  {/* The child's growth garden in small: leaves for checkups done, buds for the next ones (no score) */}
                  <GardenPlant leaves={done} buds={Math.min(3, comingUp)} size={76} label={tx(done === 1 ? C.gardenLeaf1 : fmt(C.gardenLeaves, { n: done }), langs)} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-headline">{k.name || <T s={C.baby} />}</span>
                    <span className="block text-subhead text-ink-2"><T s={ageMsg(k.dateOfBirth)} />{staff && <> · {k.district}</>}</span>
                    <span className="mt-2 flex flex-wrap gap-1.5">
                      {overdue > 0
                        ? <Badge tone="warn"><CalendarDays size={13} aria-hidden="true" /><T s={fmt(C.toPlan, { n: overdue })} variant="stack" /></Badge>
                        : <Badge tone="ok"><Sprout size={13} aria-hidden="true" /><T s={C.allUpToDate} variant="stack" /></Badge>}
                    </span>
                    <span className="mt-1.5 inline-block rounded-md bg-grouped px-1.5 py-0.5 font-mono text-caption text-ink-2" dir="ltr">{k.registryNo}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-ink-2 rtl:rotate-180" aria-hidden="true" />
                  {/* the whole card's width (beside the plant it split words at large text sizes) */}
                  {next && !staff && (
                    <span className="card-2 flex w-full items-start gap-2 px-2.5 py-2 text-footnote">
                      <CalendarClock size={15} className="mt-0.5 shrink-0 text-tint" aria-hidden="true" />
                      <span className="min-w-0 text-ink-body"><span className="font-semibold text-ink"><T s={C.nextLabel} />: </span><T s={shortTitle(taskTitle(next))} /></span>
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}
        {/* The breathing check is on each child's profile (Breathing section) and on /emergency, not here (user). */}
      </div>
    </div>
  );
}
