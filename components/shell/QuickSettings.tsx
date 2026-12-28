"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, LoaderCircle, Moon, Type, Volume2, X } from "lucide-react";
import { TEXT_SCALES, type TextSize } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { cx } from "@/components/ui/cx";
import { Switch } from "@/components/ui/Switch";
import { TEXT_STEPS, currentTextSize, currentTheme, setSpeakBack, setTextSize, setTheme, speakBack, themeAfterNight } from "@/components/settings/prefs";

const C = S.common;
const STUCK_MS = 5000; // Settings not open by then: load it as a whole page, as a reload would

/**
 * The account button opens quick settings (MASTER.md v3): night light, reading answers aloud, text size, and a link to
 * all settings. Everything applies at once. It replaced the voice toggle that sat by the message box.
 */
export function QuickSettings({ initials }: { initials: string }) {
  const tx = useTx();
  const [open, setOpen] = useState(false);
  const [night, setNight] = useState(false);
  const [aloud, setAloud] = useState(true);
  const [size, setSize] = useState<TextSize>("100");
  // "All settings" was tapped: the panel stays with a spinner until Settings opens. It used to close at once, and a slow
  // or stuck request then looked like a dead button until the page was reloaded (Chrome; owner, 2026-12-28).
  const [opening, setOpening] = useState(false);
  const here = usePathname() === "/settings";
  useEffect(() => { if (here) { setOpening(false); setOpen(false); } }, [here]);
  useEffect(() => {
    if (!opening) return;
    const t = setTimeout(() => window.location.assign("/settings"), STUCK_MS);
    return () => clearTimeout(t); // Settings opened, or the parent went to another screen
  }, [opening]);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    setNight(currentTheme() === "night"); setAloud(speakBack()); setSize(currentTextSize());
    const t = setTimeout(() => panel.current?.querySelector<HTMLElement>("button")?.focus(), 20);
    const away = (e: PointerEvent) => { if (!panel.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { clearTimeout(t); document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  const step = (d: 1 | -1) => {
    const i = Math.min(TEXT_STEPS.length - 1, Math.max(0, TEXT_STEPS.indexOf(size) + d));
    setSize(TEXT_STEPS[i]); setTextSize(TEXT_STEPS[i]);
  };
  const row = "flex items-center gap-3 rounded-2xl bg-grouped px-3 py-2.5";
  // in px, like the icon inside it: at large text sizes the words get the room, not a bigger empty chip
  const chip = "grid h-[36px] w-[36px] shrink-0 place-items-center rounded-xl";
  return (
    <div className="relative">
      <button ref={btn} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog"
        aria-label={tx(C.quickSettings)} data-testid="account"
        className="press grid h-11 w-11 place-items-center rounded-full border border-line bg-terra-tint text-subhead font-extrabold text-terra-ink">
        {initials}
      </button>
      {open && (
        <div ref={panel} role="dialog" aria-label={tx(C.quickSettings)} data-testid="quick-settings"
          /* At large text sizes the panel can be taller than the screen above the tab bar: it scrolls instead of hiding its last rows. */
          className="float-shadow absolute end-0 top-[calc(100%+0.5rem)] z-50 max-h-[calc(100dvh-var(--tabbar-h,0px)-5.5rem)] w-[19rem] max-w-[calc(100vw-1.5rem)] space-y-2 overflow-y-auto overscroll-contain rounded-[24px] border border-line bg-surface p-3 [animation:pop-in_.24s_var(--ease-out)]">
          <div className="flex items-center justify-between gap-2 px-1 pb-0.5">
            <p className="text-headline"><T s={C.quickSettings} /></p>
            <button type="button" onClick={() => { setOpen(false); btn.current?.focus(); }} aria-label={tx(C.close)}
              className="press grid h-9 w-9 place-items-center rounded-full bg-grouped text-ink-2"><X size={17} aria-hidden="true" /></button>
          </div>
          <div className={row}>
            <span aria-hidden="true" className={cx(chip, "bg-lilac-tint text-lilac-ink")}><Moon size={18} /></span>
            <span className="min-w-0 flex-1"><span className="block text-subhead font-bold"><T s={C.nightLight} /></span><span className="block text-footnote text-ink-2"><T s={C.nightLightSub} /></span></span>
            <Switch on={night} label={tx(C.nightLight)} testId="qs-night" onChange={(v) => { setNight(v); setTheme(v ? "night" : themeAfterNight()); }} />
          </div>
          <div className={row}>
            <span aria-hidden="true" className={cx(chip, "bg-sage-tint text-sage-ink")}><Volume2 size={18} /></span>
            <span className="min-w-0 flex-1"><span className="block text-subhead font-bold"><T s={C.readAloud} /></span><span className="block text-footnote text-ink-2"><T s={C.readAloudSub} /></span></span>
            <Switch on={aloud} label={tx(C.readAloud)} testId="qs-aloud" onChange={(v) => { setAloud(v); setSpeakBack(v); }} />
          </div>
          {/* at large text sizes the two buttons move under the label instead of squeezing it to nothing */}
          <div className={cx(row, "flex-wrap")}>
            <span aria-hidden="true" className={cx(chip, "bg-sun-tint text-sun-ink")}><Type size={18} /></span>
            <span className="min-w-0 flex-[1_1_6.5rem] text-subhead font-bold"><T s={C.textSize} /> <span className="whitespace-nowrap font-semibold text-ink-2" dir="ltr">{Math.round(TEXT_SCALES[size] * 100)}%</span></span>
            <span className="ms-auto flex shrink-0 gap-3">
            <button type="button" onClick={() => step(-1)} disabled={size === TEXT_STEPS[0]} aria-label={tx(C.textSmaller)} data-testid="qs-smaller"
              className="press grid h-11 w-11 place-items-center rounded-xl border border-line bg-surface text-subhead font-extrabold disabled:opacity-40">A−</button>
            <button type="button" onClick={() => step(1)} disabled={size === TEXT_STEPS[TEXT_STEPS.length - 1]} aria-label={tx(C.textBigger)} data-testid="qs-bigger"
              className="press grid h-11 w-11 place-items-center rounded-xl border border-line bg-surface text-[1.1rem] font-extrabold disabled:opacity-40">A+</button>
            </span>
          </div>
          <Link href="/settings" data-testid="qs-all-settings" aria-busy={opening || undefined}
            onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || here) setOpen(false); else setOpening(true); }}
            className="press flex min-h-11 items-center justify-between rounded-2xl px-3 font-bold text-tint hover:bg-grouped">
            <T s={C.allSettings} />{opening ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <ChevronRight size={18} className="rtl:rotate-180" aria-hidden="true" />}
          </Link>
        </div>
      )}
    </div>
  );
}
