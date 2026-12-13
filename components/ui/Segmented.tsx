"use client";
import { useRef, useState, type ReactNode, type KeyboardEvent } from "react";
import { cx } from "./cx";
import { useRefit } from "./useRefit";

/**
 * How the options sit (CSS in globals.css, `.seg`): one row of equal segments; one row sized to the labels; two
 * columns; one option per line, where a label may wrap. The first layout where every label fits on one line wins, so
 * large text and Urdu never cut a label or draw it over its neighbour.
 */
type Layout = "row" | "fit" | "grid" | "stack";

/** iOS segmented control: a pill track with a raised thumb on the chosen option. Arrow keys move between options. */
export function Segmented<V extends string>({ value, onChange, options, label, className, size = "md" }: {
  value: V; onChange: (v: V) => void; options: { value: V; label: ReactNode; testId?: string }[]; label: string; className?: string; size?: "sm" | "md";
}) {
  const box = useRef<HTMLDivElement>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [layout, setLayout] = useState<Layout>("row");
  const count = options.length;

  // Each candidate is applied straight to the DOM and measured before the browser paints, so nothing flickers.
  useRefit(box, (el) => {
    const candidates: Layout[] = count >= 4 && count % 2 === 0 ? ["row", "fit", "grid", "stack"] : ["row", "fit", "stack"];
    const fits = () => [...el.querySelectorAll<HTMLElement>(":scope > button")].every((b) => {
      const text = b.firstElementChild as HTMLElement | null;
      if (!text) return true;
      const cs = getComputedStyle(b);
      const room = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      return text.getBoundingClientRect().width <= room + 0.5;
    });
    const best = candidates.find((c) => { el.dataset.layout = c; return c === "stack" || fits(); }) ?? "stack";
    el.dataset.layout = best;
    setLayout(best);
  });

  const move = (e: KeyboardEvent, i: number) => {
    const rtl = document.dir === "rtl" ? -1 : 1;
    const dir = e.key === "ArrowRight" ? rtl : e.key === "ArrowLeft" ? -rtl : e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (i + dir + count) % count;
    refs.current[next]?.focus();
    onChange(options[next].value);
  };
  return (
    <div ref={box} role="group" aria-label={label} data-layout={layout} className={cx("seg rounded-[22px] border border-line bg-grouped p-1", className)}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button key={o.value} ref={(el) => { refs.current[i] = el; }} type="button" aria-pressed={on} data-testid={o.testId}
            onClick={() => onChange(o.value)} onKeyDown={(e) => move(e, i)}
            className={cx("press px-2.5 py-1.5 text-center font-bold leading-tight", size === "sm" ? "min-h-8 text-subhead" : "min-h-10",
              // the chosen option: high contrast (navy in light, warm ink in night light), like the language toggle
              on ? "seg-on rounded-[18px]" : "rounded-[18px] text-ink-2 hover:bg-raised")}>
            <span className="seg-label">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
