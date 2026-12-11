"use client";
import Link from "next/link";
import { useState } from "react";
import { Check, Siren } from "lucide-react";
import { ALL_LANGS, type Lang } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { BloomMark } from "@/components/ui/Brand";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";

/** Each card speaks its own language: we can't know the family's language before they choose. */
const CARDS: Record<Lang, { name: string; note: string; sample: string; lang: string; dir: "ltr" | "rtl"; urdu?: boolean }> = {
  en: { name: "English", note: "English", sample: "Welcome to Bloom 21", lang: "en", dir: "ltr" },
  roman: { name: "Roman Urdu", note: "Urdu, English huroof mein", sample: "Bloom 21 mein khush aamdeed", lang: "ur-Latn", dir: "ltr" },
  ur: { name: "اردو", note: "اردو رسم الخط", sample: "بلوم 21 میں خوش آمدید", lang: "ur", dir: "rtl", urdu: true },
};
const ORDER = [S.onboarding.orderFirst, S.onboarding.orderSecond, S.onboarding.orderThird];

export function LanguagePicker({ initial, next }: { initial: Lang[]; next: string | null }) {
  const [picked, setPicked] = useState<Lang[]>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const toggle = (l: Lang) => setPicked((p) => (p.includes(l) ? p.filter((x) => x !== l) : [...p, l]));

  async function go() {
    if (!picked.length) return;
    setBusy(true); setErr(false);
    try {
      const r = await fetch("/api/prefs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ langs: picked }) });
      if (!r.ok) throw new Error(String(r.status));
      // A full load, so every screen is rendered on the server in the new languages.
      window.location.assign(next || "/join");
    } catch {
      setErr(true); setBusy(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="rise text-center">
        <BloomMark size={72} className="mx-auto" />
        <p className="text-title-2 mt-3" lang="en">Bloom 21</p>
        <h1 className="text-title-1 mt-6"><T s={S.onboarding.chooseTitle} variant="stack" /></h1>
        <p className="mt-2 text-subhead text-ink-2"><T s={S.onboarding.chooseHint} variant="stack" /></p>
      </div>

      <ul className="mt-7 space-y-3" aria-label="English · Roman Urdu · اردو">
        {ALL_LANGS.map((l) => {
          const c = CARDS[l];
          const pos = picked.indexOf(l);
          const on = pos >= 0;
          return (
            <li key={l}>
              <button type="button" onClick={() => toggle(l)} aria-pressed={on} data-testid={`lang-${l}`}
                className={cx("press flex w-full items-center gap-4 rounded-[20px] border-2 bg-surface p-4 text-start shadow-[var(--shadow-card)]",
                  on ? "border-tint" : "border-transparent")}>
                <span className="min-w-0 flex-1" lang={c.lang} dir={c.dir}>
                  <span className={cx("block text-title-3", c.urdu && "font-urdu")}>{c.name}</span>
                  <span className={cx("block text-subhead text-ink-2", c.urdu && "font-urdu")}>{c.note}</span>
                  <span className={cx("mt-1 block text-headline text-tint", c.urdu && "font-urdu")}>{c.sample}</span>
                </span>
                <span className={cx("grid h-9 min-w-9 place-items-center rounded-full px-2 text-footnote font-bold",
                  on ? "bg-tint text-surface" : "border-2 border-line text-transparent")} aria-hidden="true">
                  {on ? (picked.length > 1 ? <span aria-label={`${ORDER[pos].en} · ${ORDER[pos].roman} · ${ORDER[pos].ur}`}>{pos + 1}</span> : <Check size={18} strokeWidth={2.6} />) : <Check size={18} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto pt-8">
        {err && <p role="alert" className="mb-3 text-center text-subhead font-medium text-alert-ink"><T s={S.common.serverDown} /></p>}
        <Button size="lg" full onClick={go} disabled={!picked.length || busy} data-testid="lang-continue">
          <T s={S.common.continue} />
        </Button>
        <Link href="/emergency" className="press mt-4 flex min-h-11 items-center justify-center gap-2 rounded-xl font-semibold text-alert-ink">
          <Siren size={18} aria-hidden="true" /><T s={S.onboarding.emergencyHelp} />
        </Link>
      </div>
    </div>
  );
}
