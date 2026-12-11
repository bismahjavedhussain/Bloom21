"use client";
import { cx } from "./cx";

/** A switch: a real button with role="switch", so screen readers announce on/off. (Quick settings, Sage's translate.) */
export function Switch({ on, onChange, label, testId, small = false }: { on: boolean; onChange: (v: boolean) => void; label: string; testId: string; small?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} data-testid={testId}
      className={cx("press flex shrink-0 items-center rounded-full p-[3px] transition-colors duration-300", small ? "h-6 w-10" : "h-8 w-[3.25rem]", on ? "justify-end bg-sage" : "justify-start bg-line-strong")}>
      <span aria-hidden="true" className={cx("rounded-full bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.25)]", small ? "h-[1.1rem] w-[1.1rem]" : "h-[1.6rem] w-[1.6rem]")} />
    </button>
  );
}
