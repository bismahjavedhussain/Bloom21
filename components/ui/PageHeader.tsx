"use client";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Msg } from "@/lib/i18n";
import { T, useTx } from "@/components/i18n/T";
import { HeaderActions } from "@/components/shell/HeaderActions";
import { BloomMark } from "./Brand";
import { HueChip, type Hue } from "./Card";
import { cx } from "./cx";

/**
 * The header of every app screen (MASTER.md v3). One sticky row: the back link (or the Bloom 21 mark), then the
 * language toggle, SOS and the account button. Below it, the large title scrolls away with the page. The bar turns
 * solid as soon as anything scrolls under it (a marker just above the large title).
 */
export function PageHeader({ title, subtitle, back, accessory, actions = true, icon, hue = "sky", showTitle = true, leading }: {
  title: Msg; subtitle?: Msg; back?: { href: string; label: Msg }; accessory?: ReactNode; actions?: boolean;
  /** Old layout options, kept so callers still compile: the frame is always phone width now. */
  wash?: "sky" | "sun"; wide?: boolean;
  /** The section's icon, in a soft hue badge beside the large title. */
  icon?: ReactNode; hue?: Hue;
  /** Sage shows its own welcome instead of a large title (the title stays for screen readers). */
  showTitle?: boolean;
  /** Something at the start of the bar instead of the Bloom 21 mark. */
  leading?: ReactNode;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const topMark = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const tx = useTx();
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const barH = bar.current?.offsetHeight || 64; // includes the iPhone safe area
    const el = topMark.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setScrolled(!e.isIntersecting && e.boundingClientRect.top < barH), { rootMargin: `-${barH}px 0px 0px 0px` });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <>
      <div ref={bar} data-testid="page-bar" data-solid={scrolled || undefined}
        className={cx("sticky top-0 z-30 transition-[background-color,box-shadow] duration-300", scrolled ? "material shadow-[0_1px_0_var(--line)]" : "bg-transparent")}
        style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className={cx("bar-wrap", back && "has-back")}>
          <div className="flex min-h-16 flex-wrap items-center gap-x-1.5 gap-y-2 px-4 py-2.5">
            {back ? (
              <Link href={back.href} aria-label={tx(back.label)} className="press -ms-2 inline-flex min-h-11 min-w-0 max-w-[45%] items-center gap-0.5 rounded-xl px-2 font-bold text-tint">
                <ChevronLeft size={22} className="shrink-0 rtl:rotate-180" aria-hidden="true" />
                {/* wraps rather than cutting the label short at large text sizes */}
                <span className="min-w-0 py-1 leading-tight"><T s={back.label} /></span>
              </Link>
            ) : leading ?? (
              <span className="hidden shrink-0 min-[400px]:block" aria-hidden="true"><BloomMark size={36} /></span>
            )}
            <div className="min-w-0 flex-1" />
            {actions && <HeaderActions />}
          </div>
        </div>
      </div>
      <header className="relative">
        <div className={cx("px-4", showTitle ? "pb-4 pt-1" : "sr-only")}>
          {showTitle && <div ref={topMark} aria-hidden="true" />}
          <div className="title-fit flex items-start gap-3">
            {icon && <HueChip hue={hue} className="mt-0.5 h-11 w-11 rounded-[15px]">{icon}</HueChip>}
            <h1 className="read min-w-0 text-large-title"><T s={title} variant="stack" /></h1>
          </div>
          {subtitle && <div className="read mt-1.5 text-subhead text-ink-2"><T s={subtitle} variant="stack" /></div>}
          {accessory && <div className="mt-3">{accessory}</div>}
        </div>
        {!showTitle && <div ref={topMark} aria-hidden="true" />}
      </header>
    </>
  );
}
