"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { cx } from "@/components/ui/cx";
import { useRefit } from "@/components/ui/useRefit";
import { STAFF_TAB, TABS, isActive } from "./nav";

/** The small leaf above the open tab (decorative). */
function Leaf({ on }: { on: boolean }) {
  return (
    <svg aria-hidden="true" width="12" height="10" viewBox="0 0 12 10" className={cx("transition-opacity duration-300", on ? "opacity-100" : "opacity-0")}>
      <path d="M1 9 C2 3 6 1 11 1 C11 6 7 9 1 9 Z" fill="var(--leaf)" />
    </svg>
  );
}

/**
 * The bottom tab bar, inside the frame at every screen size (it replaced the desktop nav rail with the 480px frame).
 * The open tab sits in a soft sage pill with a small leaf above it. Labels show every chosen language. It publishes
 * its height as --tabbar-h, so message composers and page padding sit exactly above it.
 */
export function TabBar({ staff }: { staff: boolean }) {
  const path = usePathname();
  const tx = useTx();
  const ref = useRef<HTMLElement>(null);
  const tabs = staff ? [...TABS, STAFF_TAB] : TABS;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty("--tabbar-h", `${el.getBoundingClientRect().height}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => { ro.disconnect(); document.documentElement.style.removeProperty("--tabbar-h"); };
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
  return (
    <nav ref={ref} aria-label={tx(S.common.navLabel)} data-testid="tabbar"
      className="material frame-x fixed bottom-0 z-40 border-t border-line" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="flex">
        {tabs.map((t) => {
          const on = isActive(path, t.href);
          const Icon = t.icon;
          return (
            <li key={t.id} className="min-w-0 flex-1">
              <Link href={t.href} aria-current={on ? "page" : undefined} data-testid={`tab-${t.id}`}
                className={cx("press flex min-h-14 flex-col items-center justify-start gap-px px-1 pb-1.5 pt-0.5 text-center", on ? "text-[var(--nav-on)]" : "text-ink-2 hover:text-ink")}>
                <Leaf on={on} />
                <span className={cx("grid h-8 w-14 place-items-center rounded-full transition-colors duration-300", on && "bg-[var(--nav-pill)]")}>
                  <Icon size={22} strokeWidth={on ? 2.2 : 1.8} aria-hidden="true" />
                </span>
                <T s={t.label} variant="stack" className={cx("tab-label t-even max-w-full leading-tight", on ? "font-extrabold" : "font-semibold")} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
