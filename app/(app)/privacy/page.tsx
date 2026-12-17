import { ShieldCheck } from "lucide-react";
import { S } from "@/lib/i18n/strings";
import { privacyInfo } from "@/lib/privacy";
import { PageHeader } from "@/components/ui/PageHeader";
import { CloseBack } from "@/components/ui/CloseBack";
import { PrivacyPolicy } from "@/components/legal/PrivacyPolicy";

const L = S.legal;

/**
 * The privacy policy (Google Play links to it). Public: no account needed, in the family's languages.
 * The text is components/legal/PrivacyPolicy.tsx (the sign-up form shows the same text in a sheet).
 */
export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  return (
    <div>
      <PageHeader title={L.privacyTitle} subtitle={L.updated} icon={<ShieldCheck size={24} aria-hidden="true" />} hue="amber"
        leading={<CloseBack label={S.common.close} testId="privacy-close" />} />
      <div className="mx-auto max-w-[760px] px-4 pb-8">
        <PrivacyPolicy {...privacyInfo()} />
      </div>
    </div>
  );
}
