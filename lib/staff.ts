import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { partners } from "@/lib/partners";

/**
 * Staff accounts from the server's settings, applied at every start (scripts/deploy-prepare.ts; Render restarts the
 * service when a setting is saved, so a change applies within a minute or two):
 *   ADMIN_PHONES            registry admins: /admin (payments, moderation, call-backs) and the whole registry;
 *   HEALTH_WORKER_PHONES    health workers: register babies, see every child in the registry, call-backs, moderation;
 *   PARTNER_<KEY>_WORKERS   a partner organisation's health workers (lib/partners.ts): the same work, for that partner's
 *                           families only; no moderation, payments or PIN resets.
 * Comma-separated mobile numbers. When a list is set, it is the whole truth for that role:
 *   - each number gets that role (the account is made if new; a family account becomes staff and from then on signs
 *     in with the staff password, not its PIN). A number in several lists gets the strongest: admin, then health
 *     worker, then partner health worker;
 *   - an account with that role whose number is NOT in the list becomes a family account again, signed out on every
 *     phone at once, so someone who leaves loses access the moment their number is removed (changing the shared
 *     password alone wouldn't end their year-long sessions). If it had a family PIN from before, that PIN works again;
 *     if not, an unusable PIN is stored, so nobody can claim the account by typing a new PIN; the team can reset it
 *     (scripts/reset-pin.ts) after checking who is asking.
 * ADMIN_PHONES / HEALTH_WORKER_PHONES unset or empty: that role is left as it is (the demo keeps its seeded staff);
 * "none": nobody has that role. Partner health workers are exactly the numbers listed for a partner: removing a
 * partner's settings removes its access. A list that is set but holds no valid number (a typo) changes nothing for
 * that role or partner and says so in the log, so a slip can't sign everyone out.
 */
type Role = "admin" | "health_worker";
type StaffRole = Role | "partner_worker";
const ROLES: Role[] = ["admin", "health_worker"];
const SETTING: Record<Role, string> = { admin: "ADMIN_PHONES", health_worker: "HEALTH_WORKER_PHONES" };
const RANK: Record<string, number> = { parent: 0, partner_worker: 1, health_worker: 2, admin: 3 };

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
const label = (role: string, partner: string | null) => (role === "partner_worker" ? `partner health worker (${partner})` : role);
/** A PIN hash in the normal format (lib/pin.ts) that no PIN can match: random salt, random "hash". */
const unusablePin = () => `s1$${crypto.randomBytes(16).toString("base64")}$${crypto.randomBytes(32).toString("base64")}`;

/** Applies ADMIN_PHONES / HEALTH_WORKER_PHONES / PARTNER_<KEY>_WORKERS (see above). Returns the log lines (also printed). */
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

  // Partner health workers: phone → partner key. A partner whose list is all typos keeps its workers as they are.
  const partnerWant = new Map<string, string>();
  const keepPartners: string[] = [];
  for (const p of partners(env)) {
    const setting = `PARTNER_${p.key.toUpperCase()}_WORKERS`;
    for (const b of p.badWorkers) say(`${setting}: "${b}" is not a Pakistani mobile number (03xxxxxxxxx); skipped`);
    if (p.workersSet && !p.workers.length && p.badWorkers.length) {
      say(`${setting} has no valid number, so ${p.name}'s health workers are left as they are`);
      keepPartners.push(p.key);
      continue;
    }
    for (const phone of p.workers) {
      const other = partnerWant.get(phone);
      if (other) { say(`${mask(phone)} is listed for two partners; kept with ${other}`); continue; }
      partnerWant.set(phone, p.key);
    }
  }

  // 1. Each listed number gets its role, the strongest when listed more than once.
  const want = new Map<string, { role: StaffRole; partner: string | null }>();
  for (const [phone, key] of partnerWant) want.set(phone, { role: "partner_worker", partner: key });
  for (const p of lists.health_worker ?? []) want.set(p, { role: "health_worker", partner: null });
  for (const p of lists.admin ?? []) want.set(p, { role: "admin", partner: null });
  for (const [phone, w] of want) {
    const had = await prisma.user.findUnique({ where: { phone }, select: { role: true, partner: true } });
    if (had && had.role === w.role && (w.role !== "partner_worker" || had.partner === w.partner)) continue;
    // A role whose list isn't set isn't being managed: never move one of its people down.
    if (had && (had.role === "admin" || had.role === "health_worker") && lists[had.role] === null && RANK[w.role] < RANK[had.role]) continue;
    await prisma.user.upsert({
      where: { phone },
      update: { role: w.role, partner: w.partner },
      create: { phone, name: w.role === "admin" ? "Admin" : "Health worker", role: w.role, partner: w.partner, language: "en" },
    });
    say(`${mask(phone)}: ${had ? `${label(had.role, had.partner)} → ${label(w.role, w.partner)}` : `new ${label(w.role, w.partner)} account`}`);
  }

  // 2. Staff whose number left their list become family accounts, signed out everywhere.
  const demote = async (u: { id: string; phone: string; pinHash: string | null; role: string; partner: string | null }) => {
    await prisma.$transaction([
      prisma.session.deleteMany({ where: { userId: u.id } }),
      prisma.user.update({ where: { id: u.id }, data: { role: "parent", partner: null, pinHash: u.pinHash || unusablePin(), pinFails: 0, pinLockedUntil: null } }),
    ]);
    say(`${mask(u.phone)}: ${label(u.role, u.partner)} → family account (signed out everywhere)`);
  };
  const cols = { id: true, phone: true, pinHash: true, role: true, partner: true } as const;
  for (const role of ROLES) {
    if (lists[role] === null) continue;
    for (const u of await prisma.user.findMany({ where: { role, phone: { notIn: [...want.keys()] } }, select: cols })) await demote(u);
  }
  const listedForPartner = [...partnerWant.keys()];
  const gonePartnerWorkers = await prisma.user.findMany({
    where: {
      role: "partner_worker",
      ...(listedForPartner.length ? { phone: { notIn: listedForPartner } } : {}),
      ...(keepPartners.length ? { OR: [{ partner: null }, { partner: { notIn: keepPartners } }] } : {}),
    },
    select: cols,
  });
  for (const u of gonePartnerWorkers) await demote(u);

  const [admins, workers, partnerWorkers] = await Promise.all([
    prisma.user.count({ where: { role: "admin" } }),
    prisma.user.count({ where: { role: "health_worker" } }),
    prisma.user.groupBy({ by: ["partner"], where: { role: "partner_worker" }, _count: true }),
  ]);
  const byPartner = partnerWorkers.map((g) => `${g.partner}: ${g._count}`).join(", ");
  say(`${admins} admin(s), ${workers} health worker(s)${byPartner ? `, partner health workers (${byPartner})` : ""}`);
  return out;
}
