"use client";
import { useEffect, type RefObject } from "react";

/**
 * A bar fixed or stuck to the bottom of the screen (a chat composer, a form's Next button) publishes its height as
 * --bottom-bar-h, so the Sage helper's orb sits above it instead of covering the Send button.
 */
export function useBottomBar(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () => root.style.setProperty("--bottom-bar-h", `${Math.round(el.getBoundingClientRect().height)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty("--bottom-bar-h"); };
  }, [ref]);
}
