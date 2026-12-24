import { cookies } from "next/headers";
import SageChat from "@/components/sage/SageChat";
import { requireUser, childrenForUser } from "@/lib/auth";
import { ageInMonths, ageMsg, formatAge } from "@/lib/care/schedule";
import { S } from "@/lib/i18n/strings";
import { getLangs } from "@/lib/i18n/server";
import { appointmentsFor } from "@/lib/appointments";
import { PageHeader } from "@/components/ui/PageHeader";
import { ApptReminder } from "@/components/doctors/ApptReminder";
import { installCardDue } from "@/lib/install-card";

export const dynamic = "force-dynamic";

/** Sage, the AI companion. On wide screens the chats panel is a column beside the conversation (data-chats makes room). */
export default async function SagePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const user = await requireUser("/sage");
  const [kids, appts, langs, jar] = await Promise.all([user.role === "parent" ? childrenForUser(user) : Promise.resolve([]), appointmentsFor(user), getLangs(), cookies()]);
  // ageMonths lets the phone apply the age-specific danger rules (e.g. any fever under 3 months) when offline.
  const options = kids.map((k) => ({
    id: k.id, label: `${k.name || k.registryNo} · ${formatAge(k.dateOfBirth)}`, ageMonths: Math.round(ageInMonths(k.dateOfBirth) * 10) / 10,
    name: k.name || null, age: ageMsg(k.dateOfBirth),
  }));
  const panelOpen = jar.get("b21_chats_panel")?.value !== "0";
  return (
    <div id="sage-page" data-chats={panelOpen ? "on" : "off"}>
      {/* The welcome card is the page's title; the large title stays for screen readers. */}
      <PageHeader title={S.common.tabSage} showTitle={false} />
      <div className="page">
        <ApptReminder appointments={appts} langs={langs} />
        <SageChat childOptions={options} initialQuestion={q?.slice(0, 500) || null} panelInitiallyOpen={panelOpen} installDue={installCardDue(user)} />
      </div>
    </div>
  );
}
