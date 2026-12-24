"use client";
import { useEffect, useState } from "react";

/**
 * Whether a media query matches. On a server-rendered component it starts false (as on the server) and updates
 * after the first paint; `now` reads the window at once, for components that only mount after the page is shown.
 */
export function useMediaQuery(query: string, now = false): boolean {
  const [match, setMatch] = useState(() => now && typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatch(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return match;
}

/** 1024px and up (Tailwind `lg:`): the PC layout, with the menu at the side (globals.css "wide screens"). */
export const DESKTOP = "(min-width: 64rem)";
/** 1160px and up (Tailwind `wide:`): room for the Sage chats panel beside the menu and the conversation. */
export const useIsWide = () => useMediaQuery("(min-width: 72.5rem)");
