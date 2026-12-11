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
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => { /* non-fatal */ });
  }, []);
  return null;
}
