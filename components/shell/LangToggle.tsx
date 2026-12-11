"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { useLangs } from "@/components/i18n/LangProvider";
import { useTx } from "@/components/i18n/T";
import { cx } from "@/components/ui/cx";
import { savePref, withMainLang } from "@/components/settings/prefs";

const OPTIONS: { l: Lang; label: string; htmlLang: string; name: typeof S.common.langEn }[] = [
  { l: "en", label: "EN", htmlLang: "en", name: S.common.langEn },
  { l: "roman", label: "Roman", htmlLang: "ur-Latn", name: S.common.langRoman },
  { l: "ur", label: "اردو", htmlLang: "ur", name: S.common.langUr },
];

/**
 * The language switch in the header, beside SOS (user, 2026-12-11: "switch languages immediately upon opening the
 * app"). Each option is written in its own script. It sets the main language (see withMainLang); showing two
 * languages side by side stays in Settings. The page redraws in place, so nothing on screen is lost.
 */
export function LangToggle({ className }: { className?: string }) {
  const langs = useLangs();
  const tx = useTx();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<Lang | null>(null);
  const main = picked && pending ? picked : langs[0];
  async function pick(l: Lang) {
    if (l === langs[0] && langs.length === 1) return;
    setPicked(l);
    await savePref({ langs: withMainLang(langs, l) });
    start(() => router.refresh());
  }
  return (
    <div role="group" aria-label={tx(S.common.language)} data-testid="lang-toggle" aria-busy={pending || undefined}
      className={cx("flex shrink-0 items-center gap-0.5 rounded-full border border-line bg-grouped p-[3px] transition-opacity", pending && "opacity-80", className)}>
      {OPTIONS.map((o) => {
        const on = o.l === main;
        return (
          <button key={o.l} type="button" lang={o.htmlLang} aria-pressed={on} aria-label={tx(o.name)} data-testid={`lang-${o.l}`}
            onClick={() => void pick(o.l)}
            // Naskh set inline (not .font-urdu, whose size and line height would override this button's)
            style={o.l === "ur" ? { fontFamily: "var(--font-urdu)" } : undefined}
            className={cx("press grid h-9 min-w-11 place-items-center rounded-full px-2 leading-none",
              o.l === "ur" ? "text-[0.95rem] font-bold" : "text-[0.76rem] font-extrabold",
              on ? "seg-on" : "text-ink hover:bg-raised")}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
