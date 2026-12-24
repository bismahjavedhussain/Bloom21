"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Settings } from "lucide-react";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { BloomMark } from "@/components/ui/Brand";
import { cx } from "@/components/ui/cx";
import { DESKTOP } from "@/components/ui/useMedia";
import { useRefit } from "@/components/ui/useRefit";
import { STAFF_TAB, TABS, isActive } from "./nav";
import { Sprig } from "./Sprig";

/** The small leaf above the open tab, or at the end of its row in the side menu (decorative). */
function Leaf({ on }: { on: boolean }) {
  return (
    <svg aria-hidden="true" width="12" height="10" viewBox="0 0 12 10" className={cx("transition-opacity duration-300 lg:order-last lg:ms-auto lg:min-w-0", on ? "opacity-100" : "opacity-0")}>
      <path d="M1 9 C2 3 6 1 11 1 C11 6 7 9 1 9 Z" fill="var(--leaf)" />
    </svg>
  );
}

/** One row of the side menu: icon and name in a line (phones: the icon above the name). */
const ROW = "lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-2xl lg:px-3 lg:py-1.5 lg:text-start";

/**
 * The four sections. Phones and tablets: the tab bar at the bottom of the frame, the open tab in a soft sage pill with
 * a small leaf above it. A PC: the same links as a menu at the side, with the name above them and Settings at the end
 * (globals.css ".app-nav"). It publishes the tab bar's height as --tabbar-h, so message composers and page padding sit
 * exactly above it; 0 on a PC, where nothing is at the bottom.
 */
export function TabBar({ staff }: { staff: boolean }) {
  const path = usePathname();
  const tx = useTx();
  const ref = useRef<HTMLElement>(null);
  const tabs = staff ? [...TABS, STAFF_TAB] : TABS;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const pc = window.matchMedia(DESKTOP);
    const set = () => document.documentElement.style.setProperty("--tabbar-h", pc.matches ? "0px" : `${el.getBoundingClientRect().height}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    pc.addEventListener("change", set);
    return () => { ro.disconnect(); pc.removeEventListener("change", set); document.documentElement.style.removeProperty("--tabbar-h"); };
  }, []);
  // At large text sizes a one-word label ("Community") is wider than its tab: shrink all labels together, just enough
  // for the widest to fit (never below 60%), rather than letting it run into the next tab.
  useRefit(ref, (el) => {
    el.style.setProperty("--tab-fit", "1");
    let fit = 1;
    for (const label of el.querySelectorAll<HTMLElement>(".tab-label")) {
      const link = label.parentElement;
      if (!link) continue;
      const cs = getComputedStyle(link);
      const room = link.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const range = document.createRange();
      range.selectNodeContents(label);
      const need = Math.max(0, ...[...range.getClientRects()].map((r) => r.width));
      if (need > room) fit = Math.min(fit, room / need);
    }
    el.style.setProperty("--tab-fit", String(Math.max(0.6, Math.floor(fit * 100) / 100)));
  });
  const inSettings = isActive(path, "/settings");
  return (
    <nav ref={ref} aria-label={tx(S.common.navLabel)} data-testid="tabbar"
      className="material app-nav fixed bottom-0 z-40 border-t border-line pb-[env(safe-area-inset-bottom)]">
      <Link href={staff ? "/admin" : "/sage"} className="press relative mb-5 hidden items-center gap-2.5 rounded-2xl px-2 py-1 lg:flex" data-testid="side-home">
        <BloomMark size={38} className="shrink-0" />
        <span className="text-title-3 tracking-tight" lang="en">Bloom 21</span>
      </Link>
      <ul className="relative flex lg:flex-col lg:gap-1">
        {tabs.map((t) => {
          const on = isActive(path, t.href);
          const Icon = t.icon;
          return (
            <li key={t.id} className="min-w-0 flex-1 lg:flex-none">
              <Link href={t.href} aria-current={on ? "page" : undefined} data-testid={`tab-${t.id}`}
                className={cx("press flex min-h-14 flex-col items-center justify-start gap-px px-1 pb-1.5 pt-0.5 text-center", ROW, on ? "text-[var(--nav-on)] lg:bg-[var(--nav-pill)]" : "text-ink-2 hover:text-ink lg:hover:bg-raised/50")}>
                <Leaf on={on} />
                <span className={cx("grid h-8 w-14 shrink-0 place-items-center rounded-full transition-colors duration-300 lg:w-8 lg:bg-transparent", on && "bg-[var(--nav-pill)]")}>
                  <Icon size={22} strokeWidth={on ? 2.2 : 1.8} aria-hidden="true" />
                </span>
                <T s={t.label} variant="stack" className={cx("tab-label t-even max-w-full leading-tight", on ? "font-extrabold" : "font-semibold")} />
              </Link>
            </li>
          );
        })}
      </ul>
      {/* PC only: Settings has its own place in the menu (on phones it is behind the account button) */}
      <Link href="/settings" aria-current={inSettings ? "page" : undefined} data-testid="side-settings"
        className={cx("press relative mt-auto hidden items-center lg:flex", ROW, inSettings ? "bg-[var(--nav-pill)] text-[var(--nav-on)]" : "text-ink-2 hover:bg-raised/50 hover:text-ink")}>
        <span className="grid h-8 w-8 shrink-0 place-items-center"><Settings size={21} strokeWidth={inSettings ? 2.2 : 1.8} aria-hidden="true" /></span>
        <T s={S.common.settings} variant="stack" className={cx("tab-label t-even max-w-full leading-tight", inSettings ? "font-extrabold" : "font-semibold")} />
      </Link>
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-60 overflow-hidden lg:block">
        <Sprig className="absolute -bottom-10 -end-16 h-64 w-64 text-leaf opacity-[0.16]" />
      </span>
    </nav>
  );
}
