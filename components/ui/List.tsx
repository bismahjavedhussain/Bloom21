import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { HueChip, type Hue } from "./Card";
import { cx } from "./cx";

/**
 * iOS-style inset grouped list: an optional header, rounded group of rows, optional footer note.
 * With an icon, the header moves inside the card as a panel header (hue chip + title), like every v2 section.
 */
export function List({ header, footer, children, className, icon, hue = "sky", testId }: {
  header?: ReactNode; footer?: ReactNode; children: ReactNode; className?: string; icon?: ReactNode; hue?: Hue; testId?: string;
}) {
  if (icon) {
    return (
      <section className={cx("space-y-1.5", className)} data-testid={testId}>
        <div className="card overflow-hidden p-0">
          <div className="flex items-center gap-3 px-4 pb-2.5 pt-4"><HueChip hue={hue}>{icon}</HueChip><h2 className="min-w-0 flex-1 text-headline">{header}</h2></div>
          <div className="divide-y divide-line border-t border-line">{children}</div>
        </div>
        {footer && <p className="px-4 text-footnote text-ink-2">{footer}</p>}
      </section>
    );
  }
  return (
    <section className={cx("space-y-1.5", className)} data-testid={testId}>
      {header && <h2 className="px-4 text-footnote font-semibold text-ink-2">{header}</h2>}
      <div className="card divide-y divide-line overflow-hidden p-0">{children}</div>
      {footer && <p className="px-4 text-footnote text-ink-2">{footer}</p>}
    </section>
  );
}

type RowProps = {
  icon?: ReactNode; title: ReactNode; subtitle?: ReactNode; accessory?: ReactNode;
  href?: string; onClick?: () => void; chevron?: boolean; className?: string; testId?: string; ariaLabel?: string;
};

/** One row: leading icon chip, title and subtitle, trailing accessory (value, badge, toggle) and an optional chevron. */
export function ListRow({ icon, title, subtitle, accessory, href, onClick, chevron, className, testId, ariaLabel }: RowProps) {
  const body = (
    <>
      {icon}
      {/* The value (a phone number, a tag) sits at the end of the row, or under the title when the two don't fit side
          by side: at large text sizes a long value squeezed the title to nothing (Settings, 2026-12-13). */}
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
        <span className="min-w-0 flex-[1_1_auto]">
          <span className="block font-medium">{title}</span>
          {subtitle && <span className="mt-0.5 block text-subhead text-ink-2">{subtitle}</span>}
        </span>
        {accessory && <span className="block min-w-0">{accessory}</span>}
      </span>
      {(chevron ?? !!href) && <ChevronRight size={18} className="text-ink-2 rtl:rotate-180" aria-hidden="true" />}
    </>
  );
  const cls = cx("flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-start", (href || onClick) && "press hover:bg-raised/60", className);
  if (href) {
    if (/^(https?:|tel:)/.test(href)) return <a href={href} className={cls} data-testid={testId} aria-label={ariaLabel}>{body}</a>;
    return <Link href={href} className={cls} data-testid={testId} aria-label={ariaLabel}>{body}</Link>;
  }
  if (onClick) return <button type="button" onClick={onClick} className={cls} data-testid={testId} aria-label={ariaLabel}>{body}</button>;
  return <div className={cls} data-testid={testId}>{body}</div>;
}
