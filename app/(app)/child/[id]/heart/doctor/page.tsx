import { notFound, redirect } from "next/navigation";
import { FileText } from "lucide-react";
import { requireUser, childrenForUser } from "@/lib/auth";
import { ageInMonths, ageMsg } from "@/lib/care/schedule";
import { day } from "@/lib/heart-facts";
import { hasHeartCondition, heartHistory, heartWatch, heartWatchFor } from "@/lib/heart-log";
import { same } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { CONDITIONS } from "@/lib/i18n/strings/child";
import { PageHeader } from "@/components/ui/PageHeader";
import { DoctorPage } from "@/components/heart/DoctorPage";

export const dynamic = "force-dynamic";
/** Also the name of the saved PDF. */
export const metadata = { title: "Heart watch: summary for the doctor" };

const SEX: Record<string, string> = { male: "boy", female: "girl" };

/** One page about the heart watch for the doctor, to show, print or send (components/heart/DoctorPage.tsx). */
export default async function HeartDoctorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/child/${encodeURIComponent(id)}/heart/doctor`);
  const child = (await childrenForUser(user)).find((c) => c.id === id);
  if (!child || !heartWatchFor(child.dateOfBirth)) notFound();
  const history = await heartHistory(child.id);
  const back = `/child/${child.id}?tab=breathing`;
  if (!history.length) redirect(back); // nothing to show yet
  const conditions = JSON.parse(child.knownConditions || "[]") as string[];
  return (
    <div>
      <div className="contents print:hidden">
        <PageHeader title={S.heart.doctorPage}
          back={{ href: back, label: child.name ? same(child.name) : S.common.back }} icon={<FileText size={24} aria-hidden="true" />} hue="rose" />
      </div>
      <div className="px-4 print:p-0">
        <DoctorPage heart={hasHeartCondition(child.knownConditions)} history={history} trial={heartWatch() !== "on"} now={new Date()} child={{
          name: child.name, ageMonths: ageInMonths(child.dateOfBirth), age: ageMsg(child.dateOfBirth).en, born: day(child.dateOfBirth, true), sex: SEX[child.sex] ?? "sex not recorded",
          diagnosis: child.diagnosisStatus === "confirmed_karyotype" ? "Down syndrome, confirmed by karyotype" : "Down syndrome (no karyotype on record)",
          conditions: conditions.map((c) => CONDITIONS.find((x) => x.id === c)?.label.en ?? c.replace(/_/g, " ")).map((c) => c[0].toLowerCase() + c.slice(1)),
        }} />
      </div>
    </div>
  );
}
