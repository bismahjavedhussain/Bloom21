import { prisma } from "@/lib/db";
import { publicPost, postInclude } from "@/lib/community";

/**
 * Live community updates for /api/community/[groupId]/stream: ONE database check per group, shared by everyone who
 * has that group open. (Before 2026-12-13 every open screen ran its own check every 1.5 s, so 100 readers meant about
 * 67 queries a second, and the database never got to sleep.) A post written by this server wakes the check at once
 * (`wakeGroup`, called by the post and voice-note routes); the timer only catches posts written some other way.
 * The deployed app is one server process (Render's single instance), so the readers' list lives in memory. Kept on
 * globalThis so every route bundle (and a dev-server reload) shares the same list.
 */
type Post = ReturnType<typeof publicPost>;
type Listener = (p: Post) => void;
interface Feed {
  listeners: Set<Listener>;
  since: Date; // the newest post sent so far
  seen: Map<string, number>; // ids sent recently (posts can commit slightly out of order, so we look back a little)
  timer: ReturnType<typeof setInterval> | null;
  running: boolean;
  again: boolean; // a wake-up arrived during a check: check once more right after
}

const TICK_MS = 2000;
const OVERLAP_MS = 3000;
const g = globalThis as unknown as { b21Feeds?: Map<string, Feed> };
const feeds: Map<string, Feed> = (g.b21Feeds ??= new Map());

async function check(groupId: string, feed: Feed) {
  if (feed.running) { feed.again = true; return; }
  feed.running = true;
  try {
    do {
      feed.again = false;
      const posts = await prisma.post.findMany({
        where: { groupId, createdAt: { gt: new Date(feed.since.getTime() - OVERLAP_MS) }, status: { not: "hidden" } },
        orderBy: { createdAt: "asc" },
        include: postInclude,
      });
      for (const p of posts) {
        if (feed.seen.has(p.id)) continue;
        feed.seen.set(p.id, p.createdAt.getTime());
        if (p.createdAt > feed.since) feed.since = p.createdAt;
        const out = publicPost(p);
        for (const l of feed.listeners) l(out);
      }
      const cutoff = feed.since.getTime() - 2 * OVERLAP_MS;
      for (const [id, t] of feed.seen) if (t < cutoff) feed.seen.delete(id);
    } while (feed.again && feed.listeners.size);
  } catch (e) {
    console.error("[community feed]", (e as Error).message); // the next tick tries again
  } finally {
    feed.running = false;
  }
}

/** Get every new visible post in `groupId` until the returned function is called. */
export function subscribe(groupId: string, listener: Listener): () => void {
  let feed = feeds.get(groupId);
  if (!feed) {
    feed = { listeners: new Set(), since: new Date(), seen: new Map(), timer: null, running: false, again: false };
    feeds.set(groupId, feed);
  }
  const f = feed;
  f.listeners.add(listener);
  if (!f.timer) f.timer = setInterval(() => void check(groupId, f), TICK_MS);
  return () => {
    f.listeners.delete(listener);
    if (f.listeners.size) return;
    if (f.timer) clearInterval(f.timer);
    f.timer = null;
    if (feeds.get(groupId) === f) feeds.delete(groupId);
  };
}

/** A post was just written in `groupId`: send it to the readers now rather than at the next tick. */
export function wakeGroup(groupId: string) {
  const f = feeds.get(groupId);
  if (f?.listeners.size) void check(groupId, f);
}
