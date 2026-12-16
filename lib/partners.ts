import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";

/**
 * Partner organisations (owner, 2026-12-16): a hospital or an NGO (e.g. KDSP) whose families use Bloom 21 free, and
 * whose own health workers follow up only those families. Bloom 21 stays the owner's: a partner never sees anyone
 * else's family, never moderates the community, never sees payments.
 *
 * Settings, per partner, with KEY = its short name in capitals (letters and digits, e.g. KDSP):
 *   PARTNER_<KEY>_CODES     codes for its families (comma-separated). A family that joins (or later types one on
 *                           /membership) gets free access, like a collaboration code, and is linked to the partner.
 *   PARTNER_<KEY>_WORKERS   its health workers' mobile numbers (comma-separated, 03xxxxxxxxx). Applied at every start
 *                           (lib/staff.ts): listed numbers become partner health workers; a number taken off the list
 *                           becomes a family account again, signed out everywhere.
 *   PARTNER_<KEY>_PASSWORD  the password its health workers sign in with ("Staff member?" on /join). Its own, never
 *                           STAFF_PASSWORD or ADMIN_PASSWORD: Bloom 21's staff see every family.
 *   PARTNER_<KEY>_NAME      optional: the name shown (default: the KEY).
 *
 * A partner health worker (role "partner_worker", User.partner = the partner's key) sees the children registered for
 * the partner (Child.partner: registered by its health workers or its families) and the children of families who
 * joined with its codes; the call-backs and care reminders for those families; never lab reports or Sage chats
 * (those are the parents' alone, as for every staff member).
 */
export type Partner = { key: string; name: string; codes: string[]; workers: string[]; badWorkers: string[]; password: string | null; workersSet: boolean };

const KEY_RE = /^PARTNER_([A-Z0-9]+)_(CODES|WORKERS|PASSWORD|NAME)$/;
const list = (s: string | undefined) => (s || "").split(",").map((x) => x.trim()).filter(Boolean);

/** The partners configured in the environment, sorted by key. */
export function partners(env: Env = process.env): Partner[] {
  const keys = new Set<string>();
  for (const k of Object.keys(env)) {
    const m = k.match(KEY_RE);
    if (m && (env[k] || "").trim()) keys.add(m[1]);
  }
  return [...keys].sort().map((K) => {
    const workers: string[] = [], badWorkers: string[] = [];
    for (const raw of list(env[`PARTNER_${K}_WORKERS`])) {
      const p = normalizePhone(raw);
      if (!p) badWorkers.push(raw);
      else if (!workers.includes(p)) workers.push(p);
    }
    const password = (env[`PARTNER_${K}_PASSWORD`] || "").trim() || null;
    return {
      key: K.toLowerCase(),
      name: (env[`PARTNER_${K}_NAME`] || "").trim() || K,
      codes: list(env[`PARTNER_${K}_CODES`]),
      workers, badWorkers, password,
      workersSet: !!(env[`PARTNER_${K}_WORKERS`] || "").trim(),
    };
  });
}

type Env = Record<string, string | undefined>;
export const findPartner = (key: string | null | undefined, env: Env = process.env) => (key ? partners(env).find((p) => p.key === key) ?? null : null);
/** The name to show for a partner (its PARTNER_<KEY>_NAME, else the key in capitals). */
export const partnerName = (key: string | null | undefined) => (key ? findPartner(key)?.name ?? key.toUpperCase() : null);

const sha = (s: string) => crypto.createHash("sha256").update(s).digest();
const same = (a: string, b: string) => crypto.timingSafeEqual(sha(a), sha(b));

/** Every partner's family codes (they work as collaboration codes too: lib/membership.ts). */
export const partnerCodes = (env: Env = process.env) => partners(env).flatMap((p) => p.codes);

/** The partner a family code belongs to, or null (a plain collaboration code, or a wrong one). */
export function partnerOfCode(code: string, env: Env = process.env): string | null {
  const c = code.trim();
  if (!c) return null;
  for (const p of partners(env)) if (p.codes.some((x) => same(x, c))) return p.key;
  return null;
}

/** The password for a partner's health workers; null = not set up (missing or under 8 characters: they can't sign in). */
export function partnerPassword(key: string | null | undefined, env: Env = process.env): string | null {
  const p = findPartner(key, env);
  return p?.password && p.password.length >= 8 ? p.password : null;
}

/**
 * The children a partner's health workers may open: registered for the partner, or with a guardian whose account joined
 * with one of its codes (linked to the account, or by the account's number while it isn't linked yet).
 */
export async function partnerChildWhere(key: string): Promise<Prisma.ChildWhereInput> {
  const phones = (await prisma.user.findMany({ where: { partner: key, role: "parent" }, select: { phone: true } })).map((u) => u.phone);
  return {
    OR: [
      { partner: key },
      { guardians: { some: { user: { is: { partner: key, role: "parent" } } } } },
      ...(phones.length ? [{ guardians: { some: { phone: { in: phones } } } }] : []),
    ],
  };
}

/** The call-backs a partner's health workers may see: for their children, or from their families' accounts and numbers. */
export async function partnerCallbackWhere(key: string): Promise<Prisma.CallbackWhereInput> {
  const fams = await prisma.user.findMany({ where: { partner: key, role: "parent" }, select: { id: true, phone: true } });
  return {
    OR: [
      { child: { is: await partnerChildWhere(key) } },
      ...(fams.length ? [{ userId: { in: fams.map((f) => f.id) } }, { phone: { in: fams.map((f) => f.phone) } }] : []),
    ],
  };
}

/** Staff who see every family (Bloom 21's own team). A partner health worker is staff too, but only for its partner. */
export const isTeam = (role: string) => role === "admin" || role === "health_worker";
