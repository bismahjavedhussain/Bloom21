import { CheckCircle2, CircleAlert } from "lucide-react";
import { fmt, same } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { getAccount } from "@/lib/auth";
import { confirmEmail } from "@/lib/recovery";
import { T } from "@/components/i18n/T";
import { BloomMark } from "@/components/ui/Brand";
import { ButtonLink } from "@/components/ui/Button";

export const dynamic = "force-dynamic";
const A = S.account;

/** The link in the confirmation email (lib/recovery.ts): saves the recovery email. Works without being signed in. */
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const done = token ? await confirmEmail(token) : null;
  const user = await getAccount().catch(() => null);
  return (
    <div className="flex flex-1 flex-col">
      <div className="rise text-center">
        <BloomMark size={56} className="mx-auto" />
        <h1 className="text-title-1 mt-4"><T s={done ? A.verifyOkTitle : A.verifyBadTitle} variant="stack" /></h1>
      </div>
      <div className="mt-6 space-y-4" data-testid={done ? "verify-ok" : "verify-bad"}>
        <div role={done ? "status" : "alert"} className={done ? "flex items-start gap-3 rounded-2xl bg-sage-tint p-4 text-ink" : "flex items-start gap-3 rounded-2xl bg-alert-tint p-4 text-alert-ink"}>
          {done ? <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-sage-ink" aria-hidden="true" /> : <CircleAlert size={22} className="mt-0.5 shrink-0" aria-hidden="true" />}
          <T s={done ? fmt(A.verifyOkBody, { email: same(done.email) }) : A.verifyBadBody} variant="block" />
        </div>
        <ButtonLink href={user ? "/settings" : "/join"} size="lg" full><T s={A.openApp} /></ButtonLink>
      </div>
    </div>
  );
}
