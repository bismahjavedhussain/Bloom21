import BreathingCheck from "@/components/BreathingCheck";
import { sessionUserIfReachable, childrenForUser } from "@/lib/auth";
import { ageInMonths, ageMsg } from "@/lib/care/schedule";
import { tx } from "@/lib/i18n";
import { getLangs } from "@/lib/i18n/server";
import { S } from "@/lib/i18n/strings";
import { PageHeader } from "@/components/ui/PageHeader";

export const dynamic = "force-dynamic";

/**
 * The breathing check. Public (no account needed) and available offline, like the danger signs. Opens even when the
 * database can't be reached: then without the child picker, as for a signed-out visitor.
 */
export default async function BreathingPage() {
  const [user, langs] = await Promise.all([sessionUserIfReachable(), getLangs()]);
  const kids = user && user.role === "parent" ? await childrenForUser(user).catch(() => []) : [];
  const options = kids
    .map((k) => ({ id: k.id, label: `${k.name || k.registryNo} · ${tx(ageMsg(k.dateOfBirth), langs)}`, ageMonths: Math.round(ageInMonths(k.dateOfBirth) * 10) / 10 }))
    .filter((k) => k.ageMonths < 60);
  return (
    <div>
      <PageHeader title={S.breathing.title} subtitle={S.breathing.intro} wash="sky" />
      <div className="mx-auto max-w-[760px] px-4 sm:px-6">
        <BreathingCheck childOptions={options} signedIn={!!user} />
      </div>
    </div>
  );
}
