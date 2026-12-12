/**
 * A small in-memory rate limiter (sliding window) for sign-in, sign-up and collaboration codes. One server process
 * (Render's single instance), so memory is enough; a restart forgets the counts, which only ever helps a real family.
 * The per-account PIN lock (lib/pin.ts) is in the database and survives restarts.
 */
const hits = new Map<string, number[]>();

function prune(now: number) {
  if (hits.size < 5000) return;
  for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 3600000) hits.delete(k);
}

/** How many hits `key` has had in the last `windowMs`. */
export function count(key: string, windowMs: number, now = Date.now()): number {
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length) hits.set(key, arr); else hits.delete(key);
  return arr.length;
}

/** Whether `key` already has `max` hits in the window (doesn't count this one). */
export const limited = (key: string, max: number, windowMs: number, now = Date.now()) => count(key, windowMs, now) >= max;

export function record(key: string, now = Date.now()) {
  prune(now);
  const arr = hits.get(key) || [];
  arr.push(now);
  hits.set(key, arr);
}

export const clear = (key: string) => { hits.delete(key); };

/**
 * The visitor's address, for per-visitor limits. Render sits behind Cloudflare, whose header can't be forged;
 * otherwise the first X-Forwarded-For entry (forgeable, so these limits are a speed bump: the per-account PIN lock
 * and the global collaboration-code cap are what really stop guessing).
 */
export function clientIp(req: Request): string {
  const h = req.headers;
  return h.get("cf-connecting-ip") || h.get("true-client-ip") || h.get("x-real-ip")
    || (h.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
}
