"use client";
import { useEffect } from "react";
import { migrateStorage } from "./storage";

/**
 * Registers the service worker in production only (avoids stale caches during development).
 * Also moves browser storage from the old umeed_* keys once (unsynced offline data must not be lost).
 */
export function RegisterSW() {
  useEffect(() => {
    migrateStorage();
    // Android Chrome/Edge offer "install" once, often before the screen that shows our Install button is open:
    // keep the offer for components/InstallApp.tsx.
    const keep = (e: Event) => { e.preventDefault(); (window as unknown as { __b21Install?: Event }).__b21Install = e; window.dispatchEvent(new Event("b21-installable")); };
    window.addEventListener("beforeinstallprompt", keep);
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => { /* non-fatal */ });
  }, []);
  return null;
}
