"use client";
import { useEffect, type RefObject } from "react";

/**
 * A bar at the bottom of the screen (a chat composer, a form's Back/Next) publishes, as --bottom-bar-h, how much room
 * the Sage helper's orb must leave above the tab bar, so the orb sits just above the bar instead of covering its
 * buttons. The room is measured from where the bar really is: a sticky bar is at the bottom of the screen only while
 * the page scrolls under it. On a short page, or scrolled to the end, it rests higher (in the page's bottom padding),
 * and lifting the orb by the bar's height put it right on the Next button (owner, 2026-12-16). A bar that sits above
 * the corner the orb and its tip bubble use can't meet them, so the orb then stays in its corner.
 */
export function useBottomBar(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    let frame = 0;
    let last = "";
    const measure = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const cs = getComputedStyle(root);
      const tab = parseFloat(cs.getPropertyValue("--tabbar-h")) || 0;
      // The corner the orb (3.5rem) and its tip bubble use, above the tab bar: 12rem leaves room for a two-line tip.
      const cornerTop = vh - tab - 12 * (parseFloat(cs.fontSize) || 16);
      const room = r.height > 0 && r.top < vh && r.bottom > cornerTop ? Math.max(0, Math.round(vh - tab - r.top)) : 0;
      const v = `${room}px`;
      if (v !== last) { last = v; root.style.setProperty("--bottom-bar-h", v); }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    measure();
    // The bar moves when it changes size, when the content above it does (a new form step, new messages) or when the
    // page scrolls or the window resizes.
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    if (el.parentElement) ro.observe(el.parentElement);
    ro.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
      root.style.removeProperty("--bottom-bar-h");
    };
  }, [ref]);
}
