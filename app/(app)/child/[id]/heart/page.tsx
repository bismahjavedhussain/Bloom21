import { notFound } from "next/navigation";
import { HeartPulse } from "lucide-react";
import { requireUser, childrenForUser } from "@/lib/auth";
import { ageInMonths } from "@/lib/care/schedule";
import { hasHeartCondition, heartHistory, heartWatchFor } from "@/lib/heart-log";
import { fmt, same } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { PageHeader } from "@/components/ui/PageHeader";
import { HeartCheck } from "@/components/heart/HeartCheck";

export const dynamic = "force-dynamic";

/** One heart watch check: the weekly film of the sleeping child (components/heart/HeartCheck.tsx). */
export default async function HeartPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/child/${encodeURIComponent(id)}/heart`);
  const child = (await childrenForUser(user)).find((c) => c.id === id);
  if (!child || !heartWatchFor(child.dateOfBirth)) notFound();
  const history = await heartHistory(child.id);
  return (
    <div>
      <PageHeader title={S.heart.title} subtitle={fmt(S.heart.subtitle, { name: child.name ? same(child.name) : S.heart.yourChild })}
        back={{ href: `/child/${child.id}?tab=breathing`, label: child.name ? same(child.name) : S.common.back }} icon={<HeartPulse size={24} aria-hidden="true" />} hue="rose" />
      <div className="page">
        <HeartCheck child={{ id: child.id, name: child.name, ageMonths: ageInMonths(child.dateOfBirth) }} heart={hasHeartCondition(child.knownConditions)} history={history} />
      </div>
    </div>
  );
}
