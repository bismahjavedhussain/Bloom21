import { Home, Siren } from "lucide-react";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { BloomMark } from "@/components/ui/Brand";
import { ButtonLink } from "@/components/ui/Button";
import { OuterLeaves } from "@/components/shell/AppShell";

/** Any address that doesn't exist: a calm Bloom 21 page (EN/UR), not Next.js's stock "404 | This page could not be found". */
export default function NotFound() {
  return (
    <>
      <OuterLeaves />
      <div className="app-frame" data-mood="sage">
        <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center" data-testid="not-found">
          <BloomMark size={64} />
          <h1 className="mt-5 text-title-2"><T s={S.common.notFoundTitle} variant="stack" /></h1>
          <div className="mt-2 max-w-xs text-subhead text-ink-2"><T s={S.common.notFoundBody} variant="block" /></div>
          <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5">
            <ButtonLink href="/sage" size="lg" full icon={<Home size={18} aria-hidden="true" />}><T s={S.common.goToSage} /></ButtonLink>
            <ButtonLink href="/emergency" variant="tinted" full icon={<Siren size={18} aria-hidden="true" />}><T s={S.emergency.title} /></ButtonLink>
          </div>
        </main>
      </div>
    </>
  );
}
