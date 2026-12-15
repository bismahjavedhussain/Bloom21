import type { ReactNode } from "react";
import { HeartHandshake, MapPin, Sprout, UsersRound } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import type { Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { PageHeader } from "@/components/ui/PageHeader";
import { HueChip, type Hue } from "@/components/ui/Card";
import GroupList, { type GroupSummary } from "@/components/community/GroupList";
import { blockedIds, notBlocked } from "@/lib/blocks";

export const dynamic = "force-dynamic";
const C = S.community;

/** The parent community: groups by child's age, support circles and city. Members only. */
export default async function Community() {
  const user = await requireUser("/community");
  const groups = await prisma.group.findMany();
  const hide = notBlocked(await blockedIds(user.id)); // previews leave out members this person blocked
  const summaries: GroupSummary[] = await Promise.all(
    groups.map(async (g) => {
      const recent = await prisma.post.findMany({
        where: { groupId: g.id, status: { not: "hidden" }, ...hide }, orderBy: { createdAt: "desc" }, take: 100,
        select: { authorName: true, content: true, createdAt: true, voice: { select: { durationSec: true } } },
      });
      const last = recent[0];
      return {
        id: g.id, name: g.name, nameUr: g.nameUr, description: g.description, kind: g.kind,
        last: last ? { authorName: last.authorName, content: last.content.slice(0, 140), createdAt: last.createdAt.toISOString(), voiceSec: last.voice?.durationSec ?? null } : null,
        recent: recent.map((p) => p.createdAt.toISOString()).reverse(),
      };
    })
  );
  // Each kind of group has its own colour and icon (MASTER.md "Dark mode v2"): by age, support circles, by city.
  const sections: { kind: string; title: Msg; hue: Hue; icon: ReactNode }[] = [
    { kind: "age", title: C.byAge, hue: "amber", icon: <Sprout size={18} /> },
    { kind: "topic", title: C.circles, hue: "rose", icon: <HeartHandshake size={18} /> },
    { kind: "city", title: C.byCity, hue: "teal", icon: <MapPin size={18} /> },
  ];
  return (
    <div>
      <PageHeader title={C.title} subtitle={C.subtitle} wash="sun" wide icon={<UsersRound size={24} aria-hidden="true" />} hue="amber" />
      <div className="mx-auto max-w-[1100px] gap-6 px-4 sm:px-6 lg:columns-2">
        {sections.map((s) => {
          const list = summaries.filter((g) => g.kind === s.kind);
          if (!list.length) return null;
          return (
            <section key={s.kind} className="card mb-6 break-inside-avoid overflow-hidden" data-testid={`groups-${s.kind}`} aria-labelledby={`groups-${s.kind}-h`}>
              <header className="flex items-center gap-3 px-4 pb-2.5 pt-4">
                <HueChip hue={s.hue}>{s.icon}</HueChip>
                <h2 id={`groups-${s.kind}-h`} className="min-w-0 flex-1 text-headline"><T s={s.title} /></h2>
              </header>
              <GroupList groups={list} hue={s.hue} bare />
            </section>
          );
        })}
      </div>
    </div>
  );
}
