import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { normalizePhone } from "@/lib/auth";

/**
 * Staff accounts from the server's settings, applied at every start (scripts/deploy-prepare.ts; Render restarts the
 * service when a setting is saved, so a change applies within a minute or two):
 *   ADMIN_PHONES          registry admins: /admin (payments, moderation, call-backs) and the whole registry;
 *   HEALTH_WORKER_PHONES  health workers: register babies and see every child in the registry; no /admin.
 * Comma-separated mobile numbers. When a list is set, it is the whole truth for that role:
 *   - each number gets that role (the account is made if new; a family account becomes staff and from then on signs
 *     in with the staff password, not its PIN). A number in both lists is an admin;
 *   - an account with that role whose number is NOT in the list becomes a family account again, signed out on every
 *     phone at once, so someone who leaves loses access the moment their number is removed (changing the shared
 *     password alone wouldn't end their year-long sessions). If it had a family PIN from before, that PIN works again;
 *     if not, an unusable PIN is stored, so nobody can claim the account by typing a new PIN; the team can reset it
 *     (scripts/reset-pin.ts) after checking who is asking.
 * Unset or empty: that role is left as it is (the demo keeps its seeded staff). "none": nobody has that role.
 * A list that is set but holds no valid number (a typo) changes nothing for that role and says so in the log, so a
 * slip can't sign every admin out.
 */
type Role = "admin" | "health_worker";
const ROLES: Role[] = ["admin", "health_worker"];
const SETTING: Record<Role, string> = { admin: "ADMIN_PHONES", health_worker: "HEALTH_WORKER_PHONES" };

/** null = the setting is unset (leave the role alone); otherwise the valid numbers and the entries that aren't. */
export function parseStaffList(raw: string | undefined): { phones: string[]; bad: string[] } | null {
  const s = (raw || "").trim();
  if (!s) return null;
  if (s.toLowerCase() === "none") return { phones: [], bad: [] };
  const phones: string[] = [], bad: string[] = [];
  for (const p of s.split(",").map((x) => x.trim()).filter(Boolean)) {
    const n = normalizePhone(p);
    if (!n) bad.push(p);
    else if (!phones.includes(n)) phones.push(n);
  }
  return { phones, bad };
}

const mask = (phone: string) => `${phone.slice(0, 4)}•••${phone.slice(-2)}`;
/** A PIN hash in the normal format (lib/pin.ts) that no PIN can match: random salt, random "hash". */
const unusablePin = () => `s1$${crypto.randomBytes(16).toString("base64")}$${crypto.randomBytes(32).toString("base64")}`;

/** Applies ADMIN_PHONES / HEALTH_WORKER_PHONES (see above). Returns the log lines (also printed), for the tests. */
export async function syncStaff(env: Record<string, string | undefined> = process.env): Promise<string[]> {
  const out: string[] = [];
  const say = (m: string) => { out.push(m); console.log(`[staff] ${m}`); };
  const lists = {} as Record<Role, string[] | null>;
  for (const role of ROLES) {
    const l = parseStaffList(env[SETTING[role]]);
    for (const b of l?.bad ?? []) say(`${SETTING[role]}: "${b}" is not a Pakistani mobile number (03xxxxxxxxx); skipped`);
    if (l && !l.phones.length && l.bad.length) {
      say(`${SETTING[role]} has no valid number, so ${role} accounts are left as they are`);
      lists[role] = null;
    } else lists[role] = l ? l.phones : null;
  }

  // 1. Each listed number gets its role (an admin wins over a health worker).
  const want = new Map<string, Role>();
  for (const p of lists.health_worker ?? []) want.set(p, "health_worker");
  for (const p of lists.admin ?? []) want.set(p, "admin");
  for (const [phone, role] of want) {
    const had = await prisma.user.findUnique({ where: { phone }, select: { role: true } });
    if (had?.role === role) continue;
    if (had?.role === "admin" && lists.admin === null) continue; // admins aren't being managed: never downgrade one
    await prisma.user.upsert({
      where: { phone },
      update: { role },
      create: { phone, name: role === "admin" ? "Admin" : "Health worker", role, language: "en" },
    });
    say(`${mask(phone)}: ${had ? `${had.role} → ${role}` : `new ${role} account`}`);
  }

  // 2. Staff whose number left their list become family accounts, signed out everywhere.
  for (const role of ROLES) {
    if (lists[role] === null) continue;
    const gone = await prisma.user.findMany({ where: { role, phone: { notIn: [...want.keys()] } }, select: { id: true, phone: true, pinHash: true } });
    for (const u of gone) {
      await prisma.$transaction([
        prisma.session.deleteMany({ where: { userId: u.id } }),
        prisma.user.update({ where: { id: u.id }, data: { role: "parent", pinHash: u.pinHash || unusablePin(), pinFails: 0, pinLockedUntil: null } }),
      ]);
      say(`${mask(u.phone)}: ${role} → family account (signed out everywhere)`);
    }
  }

  const [admins, workers] = await Promise.all([prisma.user.count({ where: { role: "admin" } }), prisma.user.count({ where: { role: "health_worker" } })]);
  say(`${admins} admin(s), ${workers} health worker(s)`);
  return out;
}
