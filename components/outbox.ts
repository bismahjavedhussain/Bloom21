"use client";
/* Offline helpers.
   The outbox holds things done without internet that the server must still receive, such as a breathing result
   for the child's record, or an emergency that should reach the health worker's callback list. Items are kept
   in localStorage and sent when the connection returns (the OfflineBanner flushes them). */

export interface OutboxItem { id: string; kind: "breath-check" | "heart-check"; url: string; body: Record<string, unknown>; createdAt: number }

const KEY = "b21_outbox_v1";
const MAX_AGE_MS = 7 * 86400000;

export const newId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

function read(): OutboxItem[] {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(x) ? x.filter((i) => i && typeof i.url === "string" && Date.now() - i.createdAt < MAX_AGE_MS) : [];
  } catch { return []; }
}
function write(items: OutboxItem[]) {
  try { localStorage.setItem(KEY, JSON.stringify(items.slice(-20))); } catch { /* storage blocked or full */ }
}

export function enqueue(kind: OutboxItem["kind"], url: string, body: Record<string, unknown>) {
  write([...read(), { id: newId(), kind, url, body, createdAt: Date.now() }]);
}

let running: Promise<number> | null = null;
/** Send everything waiting. Stops at the first network failure (still offline) and returns how many were delivered. */
export function flushOutbox(): Promise<number> {
  if (running) return running;
  running = (async () => {
    let sent = 0;
    for (const item of read()) {
      try {
        const res = await fetch(item.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item.body) });
        // Delivered, or refused for good (a 4xx other than "try later"): either way, don't send it again.
        if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429)) {
          write(read().filter((x) => x.id !== item.id));
          if (res.ok) sent++;
        }
      } catch { break; }
    }
    return sent;
  })().finally(() => { running = null; });
  return running;
}

export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** fetch() rejects with a TypeError when the server can't be reached (Chrome "Failed to fetch", Firefox "NetworkError", Safari "Load failed"). */
export function isNetworkError(e: unknown): boolean {
  return isOffline() || (e instanceof TypeError && /fetch|network|load failed/i.test(e.message));
}
