"use client";
import { useEffect } from "react";
import { RotateCcw, Siren } from "lucide-react";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { BloomMark } from "@/components/ui/Brand";
import { Button, ButtonLink } from "@/components/ui/Button";

/**
 * A screen that failed to load: a calm Bloom 21 message (EN/UR) with "Try again" and the way to emergency help,
 * instead of Next.js's stock "Application error". The emergency page itself needs no server, so it still opens.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("[page]", error); }, [error]);
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center px-6 text-center" role="alert" data-testid="page-error">
      <BloomMark size={56} />
      <h1 className="mt-5 text-title-2"><T s={S.common.errorTitle} variant="stack" /></h1>
      <div className="mt-2 max-w-xs text-subhead text-ink-2"><T s={S.common.errorBody} variant="block" /></div>
      <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5">
        <Button size="lg" full onClick={reset} icon={<RotateCcw size={18} aria-hidden="true" />}><T s={S.common.retry} /></Button>
        <ButtonLink href="/emergency" variant="tinted" full icon={<Siren size={18} aria-hidden="true" />}><T s={S.emergency.title} /></ButtonLink>
      </div>
    </div>
  );
}
