"use client";
import { useRef, type ReactNode, type KeyboardEvent } from "react";
import { cx } from "./cx";

/** iOS segmented control: a pill track with a raised thumb on the chosen option. Arrow keys move between options. */
export function Segmented<V extends string>({ value, onChange, options, label, className, size = "md" }: {
  value: V; onChange: (v: V) => void; options: { value: V; label: ReactNode; testId?: string }[]; label: string; className?: string; size?: "sm" | "md";
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: KeyboardEvent, i: number) => {
    const dir = (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0) * (document.dir === "rtl" ? -1 : 1);
    if (!dir) return;
    e.preventDefault();
    const next = (i + dir + options.length) % options.length;
    refs.current[next]?.focus();
    onChange(options[next].value);
  };
  return (
    <div role="group" aria-label={label} className={cx("flex rounded-[22px] border border-line bg-grouped p-1", className)}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button key={o.value} ref={(el) => { refs.current[i] = el; }} type="button" aria-pressed={on} data-testid={o.testId}
            onClick={() => onChange(o.value)} onKeyDown={(e) => move(e, i)}
            className={cx("press min-w-0 flex-1 px-2.5 py-1.5 text-center font-bold leading-tight", size === "sm" ? "min-h-8 text-subhead" : "min-h-10",
              // the chosen option: high contrast (navy in light, warm ink in night light), like the language toggle
              on ? "seg-on rounded-[18px]" : "rounded-[18px] text-ink-2 hover:bg-raised")}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
