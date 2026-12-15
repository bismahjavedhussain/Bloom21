import { prisma } from "@/lib/db";

/**
 * Community blocking (Google Play's user-generated content policy). One way: a member who blocks someone no longer
 * sees that person's posts in any group (page, GET, live stream); the blocked member isn't told and still sees
 * theirs. Bloom 21's own notes (isBot posts, no userId) can't be blocked.
 */

/** The ids of the members this user has blocked. */
export async function blockedIds(userId: string): Promise<string[]> {
  const rows = await prisma.block.findMany({ where: { blockerId: userId }, select: { blockedId: true } });
  return rows.map((r) => r.blockedId);
}

/** Prisma `where` part that leaves out posts by blocked members (posts without an author always pass). */
export function notBlocked(ids: string[]) {
  return ids.length ? { OR: [{ userId: null }, { userId: { notIn: ids } }] } : {};
}

/** Blocked members for Settings: name and when, newest first. */
export async function blockedList(userId: string) {
  const rows = await prisma.block.findMany({
    where: { blockerId: userId }, orderBy: { createdAt: "desc" },
    select: { blockedId: true, createdAt: true, blocked: { select: { name: true } } },
  });
  return rows.map((r) => ({ id: r.blockedId, name: r.blocked.name || "", since: r.createdAt.toISOString() }));
}
