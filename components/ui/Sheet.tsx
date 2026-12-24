"use client";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "./cx";

/**
 * Phones and tablets: a sheet from the bottom of the screen. A PC: a dialog in the middle. Esc and the scrim close it.
 * Focus moves into the sheet and returns to the opener when it closes.
 * `focusFirst` (default true) focuses the first field or button; false focuses the sheet itself, so a long text
 * (the community rules) opens at its top instead of scrolling to an "I agree" button at the bottom.
 */
export function Sheet({ open, onClose, title, closeLabel, children, className, focusFirst = true, closeTone = "plain", closeTestId }: { open: boolean; onClose: () => void; title: ReactNode; closeLabel: string; children: ReactNode; className?: string; focusFirst?: boolean;
  /** "alert": the round red ✕ the privacy policy uses (owner, 2026-12-17) */ closeTone?: "plain" | "alert"; closeTestId?: string }) {
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const titleId = useId();
  // The latest onClose, so a parent re-render (a new function) doesn't re-run the effect and move focus around.
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const t = setTimeout(() => {
      if (focusFirst) panel.current?.querySelector<HTMLElement>("input, textarea, select, button:not([data-close])")?.focus();
      else panel.current?.focus({ preventScroll: true });
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab" && panel.current) {
        const f = [...panel.current.querySelectorAll<HTMLElement>("a, button, input, textarea, select, [tabindex]:not([tabindex='-1'])")].filter((el) => !el.hasAttribute("disabled"));
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { clearTimeout(t); document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; (opener.current as HTMLElement | null)?.focus?.(); };
  }, [open, focusFirst]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center lg:p-6" role="presentation">
      <div className="absolute inset-0 bg-[var(--scrim)] [animation:fade-in_.24s_var(--ease-out)]" onClick={onClose} aria-hidden="true" />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        className={cx("sheet-panel relative max-h-[90dvh] w-full max-w-[var(--sheet-w)] overflow-y-auto rounded-t-[28px] bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[var(--shadow-sheet)] lg:rounded-[28px] lg:p-6",
          "[animation:sheet-up_.3s_var(--ease-out)] lg:[animation:pop-in_.24s_var(--ease-out)]", className)}>
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line-strong lg:hidden" aria-hidden="true" />
        <div className="mb-4 flex items-start gap-3">
          <h2 id={titleId} className="text-title-3 flex-1">{title}</h2>
          <button type="button" data-close onClick={onClose} aria-label={closeLabel} data-testid={closeTestId}
            className={cx("press grid shrink-0 place-items-center rounded-full", closeTone === "alert" ? "h-11 w-11 bg-alert text-on-alert shadow-sm" : "h-9 w-9 bg-grouped text-ink-2")}>
            <X size={closeTone === "alert" ? 22 : 18} strokeWidth={closeTone === "alert" ? 2.75 : 2} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
