import { requireUser } from "@/lib/auth";
import { cityInfo } from "@/lib/geo";
import { S } from "@/lib/i18n/strings";
import { PageHeader } from "@/components/ui/PageHeader";
import { RegisterStepper, type Form } from "@/components/child/RegisterStepper";

export const dynamic = "force-dynamic";

/** Register a child: a 5-step form with the voice quick-fill on top (formerly /register). */
export default async function NewChild() {
  const user = await requireUser("/child/new");
  // A parent registering their own child: start from what their profile already says. Staff start empty.
  const defaults: Partial<Form> = {};
  if (user.role === "parent") {
    const city = cityInfo(user.city);
    Object.assign(defaults, {
      guardianName: user.name || "",
      guardianPhone: user.phone,
      relationship: user.relationship === "father" ? "father" : user.relationship === "mother" ? "mother" : "other",
      ...(user.relationship === "mother" && user.name ? { motherName: user.name } : {}),
      ...(city ? { city: city.name, district: city.name, province: city.province } : {}),
    });
  }
  return (
    <div>
      <PageHeader title={S.child.registerStart} subtitle={S.child.regSubtitle} back={{ href: "/child", label: S.common.tabChild }} />
      <div className="mx-auto max-w-[760px] px-4 sm:px-6">
        <RegisterStepper defaults={defaults} />
      </div>
    </div>
  );
}
