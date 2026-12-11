"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { cx } from "@/components/ui/cx";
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
                <T s={t.label} variant="stack" className={cx("t-even max-w-full text-[0.7rem] leading-tight", on ? "font-extrabold" : "font-semibold")} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
