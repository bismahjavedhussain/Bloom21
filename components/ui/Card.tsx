import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";

export function Card({ className, children, ...rest }: ComponentProps<"div">) {
  return <div {...rest} className={cx("card p-4 sm:p-5", className)}>{children}</div>;
}

/** The hues of MASTER.md "Dark mode v2": icon chips and choice dots. Each class sets --hue. */
/** "alert" (coral) is for urgent things only: the emergency screen and danger signs. */
export type Hue = "sky" | "teal" | "mint" | "lav" | "rose" | "amber" | "indigo" | "lime" | "cyan" | "violet" | "alert";

/** A tinted rounded square with an icon in the hue: tells sections and options apart at a glance. */
export function HueChip({ hue, children, className }: { hue: Hue; children: ReactNode; className?: string }) {
  return <span aria-hidden="true" className={cx("hue-chip", `hue-${hue}`, className)}>{children}</span>;
}

/**
 * A section of a screen: a panel with a header row (hue chip, title, optional action) and its content.
 * Gives dark mode its divisions: each section sits on its own lifted layer instead of text on the page.
 */
export function Panel({ icon, hue = "sky", title, action, children, className, bodyClassName, id, testId }: {
  icon?: ReactNode; hue?: Hue; title: ReactNode; action?: ReactNode; children: ReactNode;
  className?: string; bodyClassName?: string; id?: string; testId?: string;
}) {
  return (
    <section className={cx("card overflow-hidden", className)} aria-labelledby={id} data-testid={testId}>
      <header className="flex items-center gap-3 px-4 pb-2 pt-4 sm:px-5">
        {icon && <HueChip hue={hue}>{icon}</HueChip>}
        <h2 id={id} className="min-w-0 flex-1 text-headline">{title}</h2>
        {action}
      </header>
      <div className={cx("px-4 pb-4 sm:px-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Small pill label. tone picks the token pair; every pair is contrast-tested. */
export function Badge({ tone = "neutral", className, children }: { tone?: "neutral" | "sky" | "sun" | "alert" | "ok" | "warn"; className?: string; children: ReactNode }) {
  const t = {
    neutral: "bg-grouped text-ink-2",
    sky: "bg-sky-tint text-tint",
    sun: "bg-sun text-on-sun",
    alert: "bg-alert-tint text-alert-ink",
    ok: "bg-ok-tint text-ok",
    warn: "bg-warn-tint text-warn",
  }[tone];
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-footnote font-semibold", t, className)}>{children}</span>;
}

/** Rounded square behind a list icon, like iOS Settings. A hue gives the v2 tinted chip. */
export function IconChip({ tone = "sky", hue, children, className }: { tone?: "sky" | "sun" | "alert" | "ink" | "ok"; hue?: Hue; children: ReactNode; className?: string }) {
  if (hue) return <HueChip hue={hue} className={cx("h-8 w-8 rounded-[10px]", className)}>{children}</HueChip>;
  const t = { sky: "bg-sky-tint text-tint", sun: "bg-sun text-on-sun", alert: "bg-alert text-on-alert", ink: "bg-ink text-bg", ok: "bg-ok-tint text-ok" }[tone];
  return <span aria-hidden="true" className={cx("icon-chip", t, className)}>{children}</span>;
}
