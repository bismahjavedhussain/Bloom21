"use client";
import { useId, useMemo, useRef, useState } from "react";
import { CITIES } from "@/lib/geo";
import { cx } from "./cx";

const URDU = new Map(CITIES.map((c) => [c.name, c]));

/**
 * The city or town field with our own list of suggestions (owner, 2026-12-18: on an iPhone the list never opened).
 * A <datalist> only shows a dropdown in desktop browsers; iPhone Safari shows nothing. This list opens when the field
 * is tapped, narrows as the family types (English names, short forms like "pindi", or Urdu), and a tap fills the
 * field. Any other town can still be typed. ARIA combobox: arrow keys, Enter and Esc work too.
 */
export function CityField({ id, value, onChange, cities, className, testId }: {
  id: string; value: string; onChange: (v: string) => void; cities: string[]; className?: string; testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const list = useRef<HTMLUListElement>(null);

  const matches = useMemo(() => {
    const raw = value.trim(), q = raw.toLowerCase();
    if (!q) return cities;
    return cities.filter((name) => {
      const c = URDU.get(name), n = name.toLowerCase();
      if (n === q) return false; // already chosen: nothing to suggest
      return n.startsWith(q) || n.includes(` ${q}`) || !!c?.aliases.some((a) => a.startsWith(q)) || !!c?.urdu.some((u) => u.startsWith(raw));
    });
  }, [value, cities]);
  const shown = open && matches.length > 0;

  const choose = (name: string) => { onChange(name); setOpen(false); setActive(-1); };
  const move = (to: number) => {
    setActive(to);
    list.current?.children[to]?.scrollIntoView({ block: "nearest" });
  };
  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); if (!open) setOpen(true); move(Math.min(active + 1, matches.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(Math.max(active - 1, 0)); }
    else if (e.key === "Enter" && shown && active >= 0) { e.preventDefault(); choose(matches[active]); } // not the form's submit
    else if (e.key === "Escape" && shown) { e.preventDefault(); setOpen(false); }
  }

  return (
    <div className="relative">
      <input id={id} value={value} className={className} data-testid={testId}
        role="combobox" aria-autocomplete="list" aria-expanded={shown} aria-controls={listId}
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        // off: the browser's own address suggestions would cover this list
        autoComplete="off" autoCapitalize="words" spellCheck={false}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKey} />
      {shown && (
        <ul ref={list} id={listId} role="listbox" data-testid={testId && `${testId}-list`}
          className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface py-1 shadow-[var(--shadow-sheet)]">
          {matches.map((name, i) => {
            const ur = URDU.get(name)?.urdu[0];
            return (
              // mousedown would move focus off the field (closing the list) before the tap lands: keep it on the field
              <li key={name} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()} onClick={() => choose(name)}
                className={cx("flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-1.5", i === active ? "bg-sky-tint" : "active:bg-grouped")}>
                <span dir="ltr" className="min-w-0 font-semibold">{name}</span>
                {ur && <span dir="rtl" lang="ur" className="font-urdu shrink-0 text-ink-2">{ur}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
