"use client";
import { useLayoutEffect, type RefObject } from "react";

/**
 * For layouts that adapt to how wide their text really is (Segmented, the tab bar): runs `measure` after every render
 * and again when the element's width, the text size (the root's --text-scale), the language or direction, or the
 * loaded fonts change. `measure` must be idempotent (measuring twice gives the same result). Both users re-render
 * rarely, so the observers are simply renewed with each render.
 */
export function useRefit(ref: RefObject<HTMLElement | null>, measure: (el: HTMLElement) => void) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const run = () => measure(el);
    run();
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => { if (el.clientWidth !== width) { width = el.clientWidth; run(); } });
    ro.observe(el);
    // The root's style also carries --tabbar-h and the like: react only when the text size, language or direction move.
    const root = document.documentElement;
    const key = () => `${root.style.getPropertyValue("--text-scale")}|${root.lang}|${root.dir}`;
    let last = key();
    const mo = new MutationObserver(() => { const k = key(); if (k !== last) { last = k; run(); } });
    mo.observe(root, { attributes: true, attributeFilter: ["style", "lang", "dir"] });
    let live = true;
    document.fonts?.ready.then(() => { if (live) run(); });
    return () => { live = false; ro.disconnect(); mo.disconnect(); };
  });
}
