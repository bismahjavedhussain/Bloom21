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

/** 1160px and up (Tailwind `wide:`): room for the 480px frame plus a side panel (the Sage chats panel). */
export const useIsWide = () => useMediaQuery("(min-width: 1160px)");
/** Old name, same meaning. */
export const useIsDesktop = useIsWide;
