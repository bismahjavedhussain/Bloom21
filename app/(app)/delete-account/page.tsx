import { Trash2 } from "lucide-react";
import { getAccount } from "@/lib/auth";
import { privacyInfo } from "@/lib/privacy";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { PageHeader } from "@/components/ui/PageHeader";
import { ButtonLink } from "@/components/ui/Button";
import { DeleteAccountForm } from "@/components/settings/DeleteAccount";

const L = S.legal;

/**
 * Account deletion from the web, without the app (Google Play asks for this link in its Data safety form).
 * Signed out: how it works and a sign-in button that comes back here. Signed in: the same form as Settings.
 */
export const dynamic = "force-dynamic";

export default async function DeleteAccountPage() {
  const user = await getAccount(); // also an account without a membership (lib/membership.ts)
  return (
    <div>
      <PageHeader title={L.deleteTitle} icon={<Trash2 size={24} aria-hidden="true" />} hue="alert" />
      <div className="mx-auto max-w-[760px] space-y-4 px-4 pb-8" data-testid="delete-account-page">
        <T s={L.deletePageIntro} variant="block" />
        {user
          ? <section className="card p-4"><DeleteAccountForm heartOn={privacyInfo().heartOn} /></section>
          : <ButtonLink href="/join?next=/delete-account" size="lg" full data-testid="delete-sign-in"><T s={L.signInToDelete} /></ButtonLink>}
        <ButtonLink href="/privacy" variant="plain" full><T s={L.readPrivacy} /></ButtonLink>
      </div>
    </div>
  );
}
