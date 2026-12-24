"use client";
import { useEffect, type RefObject } from "react";

/**
 * A bar at the bottom of the screen (a chat composer, a form's Back/Next) keeps the Sage helper's orb off its buttons.
 * The orb stays in its corner, under the bar, whenever there is room between the bar and the tab bar (owner,
 * 2026-12-16: below Next, not above it); it is lifted above the bar only while the bar sits at the very bottom
 * (a sticky bar while the page scrolls under it, or a fixed composer). Published on <html>:
 *   --bottom-bar-h       how far to lift the orb (0 = its corner);
 *   data-orb-under-bar   set while the orb is under a bar with no room above it for its tip bubble (CSS hides the tip).
 * Measured from where the bar really is: a sticky bar rests higher on a short page or at the end of the page.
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
      const rem = parseFloat(cs.fontSize) || 16;
      const orbTop = vh - tab - 1 * rem - 3.5 * rem; // the orb in its corner: 3.5rem tall, 1rem above the tab bar
      // On a PC the bar can end well before the orb's corner of the window: then the orb isn't in its way.
      const end = root.dir === "rtl" ? r.left : document.documentElement.clientWidth - r.right;
      const shown = r.height > 0 && r.top < vh && r.bottom > 0 && end < 5 * rem;
      const fitsUnder = !shown || r.bottom <= orbTop - 0.5 * rem;
      const lift = fitsUnder ? 0 : Math.max(0, Math.round(vh - tab - r.top));
      // The tip bubble sits above the orb (about 5.5rem): hide it while the bar is in that space.
      const tipBlocked = shown && fitsUnder && r.bottom > orbTop - 5.75 * rem;
      const v = `${lift}px|${tipBlocked}`;
      if (v === last) return;
      last = v;
      root.style.setProperty("--bottom-bar-h", `${lift}px`);
      root.toggleAttribute("data-orb-under-bar", tipBlocked);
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
      root.removeAttribute("data-orb-under-bar");
    };
  }, [ref]);
}
