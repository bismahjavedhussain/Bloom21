import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { hasAccess } from "@/lib/membership";
import { isTeam, partnerChildWhere } from "@/lib/partners";

export const SESSION_COOKIE = "b21_session";
/** The cookie's name before the rename to Bloom 21. Still read so nobody is signed out by the rename. */
export const LEGACY_SESSION_COOKIE = "umeed_session";
export const SESSION_DAYS = 365;
const DAY_MS = 86400000;

export const sessionCookieOptions = () => ({
  httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: SESSION_DAYS * 86400, secure: process.env.NODE_ENV === "production",
});

/**
 * The signed-in account, member or not, or null. Memoised per request, so the layout, header and page share one lookup.
 * Sliding expiry: a family that keeps using Bloom 21 stays signed in. Each use moves the end date to a year
 * from now, with at most one database write a day. middleware.ts refreshes the cookie itself.
 * Only for what a family without a membership may still do: /membership, sign-up/in, languages, deleting the account.
 */
export const getAccount = cache(async () => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value || store.get(LEGACY_SESSION_COOKIE)?.value;
  if (!token) return null;
  const s = await prisma.session.findUnique({ where: { token }, include: { user: true } });
  if (!s || s.expiresAt < new Date()) return null;
  if (s.expiresAt.getTime() - Date.now() < (SESSION_DAYS - 1) * DAY_MS) {
    prisma.session.update({ where: { id: s.id }, data: { expiresAt: new Date(Date.now() + SESSION_DAYS * DAY_MS) } }).catch(() => {});
  }
  return s.user;
});

/**
 * The signed-in user with access to Bloom 21 (lib/membership.ts), or null. A paid account whose month has run out
 * (or whose first payment isn't confirmed yet) counts as signed out everywhere this is used: every API and page.
 */
export const getSessionUser = cache(async () => {
  const user = await getAccount();
  return user && hasAccess(user) ? user : null;
});

/**
 * For the screens that must always open (Emergency, Breathing) and the tab shell around every screen: the member, or
 * null when signed out OR when the database can't be reached (an outage, or the free database's monthly allowance
 * used up). Emergency help must never depend on the database: those screens then show their signed-out version
 * instead of an error page (and the offline copy can't stand in, because the server did answer, with an error).
 */
export async function sessionUserIfReachable() {
  try {
    return await getSessionUser();
  } catch (e) {
    console.error("[auth] database unreachable, showing the signed-out version:", (e as Error).message);
    return null;
  }
}

/** For signed-in pages: the user; else a redirect to /join that comes back here afterwards, or to /membership. */
export async function requireUser(next?: string) {
  const user = await getAccount();
  if (!user) redirect(next ? `/join?next=${encodeURIComponent(next)}` : "/join");
  if (!hasAccess(user)) redirect("/membership");
  return user;
}

export async function createSession(userId: string) {
  const token = crypto.randomBytes(24).toString("hex");
  await prisma.session.create({ data: { token, userId, expiresAt: new Date(Date.now() + SESSION_DAYS * DAY_MS) } });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, sessionCookieOptions());
  store.delete(LEGACY_SESSION_COOKIE);
}

/** This phone's session token (for "sign out of other phones" and changing the PIN, which keep this one). */
export async function currentSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value || store.get(LEGACY_SESSION_COOKIE)?.value || null;
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value || store.get(LEGACY_SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { token } });
  store.delete(SESSION_COOKIE);
  store.delete(LEGACY_SESSION_COOKIE);
  store.delete("b21_fresh");
}

/** Normalises Pakistani mobile numbers to 03XXXXXXXXX. */
export { normalizePhone } from "@/lib/phone";

/**
 * Children visible to a user: their own (as guardian). Bloom 21's health workers and admins see all; a partner's health
 * worker sees only that partner's (lib/partners.ts).
 */
export async function childrenForUser(user: { id: string; role: string; phone: string; partner?: string | null }) {
  if (isTeam(user.role)) {
    return prisma.child.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  }
  if (user.role === "partner_worker") {
    const key = user.partner ?? (await prisma.user.findUnique({ where: { id: user.id }, select: { partner: true } }))?.partner;
    if (!key) return [];
    return prisma.child.findMany({ where: await partnerChildWhere(key), orderBy: { createdAt: "desc" }, take: 100 });
  }
  if (user.role !== "parent") return []; // an unknown role sees nothing
  return prisma.child.findMany({
    where: { guardians: { some: { OR: [{ userId: user.id }, { phone: user.phone }] } } },
    orderBy: { dateOfBirth: "desc" },
  });
}
