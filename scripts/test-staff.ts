/**
 * Staff accounts from the settings (lib/staff.ts: ADMIN_PHONES, HEALTH_WORKER_PHONES) and the staff passwords
 * (lib/pin.ts: STAFF_PASSWORD, ADMIN_PASSWORD). Runs against a new, empty database in the temp folder, never dev.db.
 *   npx tsx scripts/test-staff.ts
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let pass = 0, fail = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${detail ? " — " + detail : ""}`);
}

const dbFile = path.join(os.tmpdir(), `b21-staff-test-${process.pid}.db`).replace(/\\/g, "/");
process.env.DATABASE_URL = `file:${dbFile}`; // before lib/db is loaded (dynamic imports below)

async function main() {
  const push = spawnSync("npx prisma db push --skip-generate", { env: process.env, encoding: "utf8", shell: true });
  if (push.status !== 0) throw new Error(`could not create the test database: ${push.stderr || push.stdout}`);
  const { prisma } = await import("../lib/db");
  const { syncStaff, parseStaffList } = await import("../lib/staff");
  const { hashPin, verifyPin, staffPasswordOk } = await import("../lib/pin");
  const roleOf = async (phone: string) => (await prisma.user.findUnique({ where: { phone }, select: { role: true } }))?.role ?? null;
  const sessionsOf = async (phone: string) => prisma.session.count({ where: { user: { phone } } });
  const pinOf = async (phone: string) => (await prisma.user.findUnique({ where: { phone }, select: { pinHash: true } }))?.pinHash ?? null;
  const quiet = async (env: Record<string, string | undefined>) => {
    const log = console.log; console.log = () => {};
    try { return await syncStaff(env); } finally { console.log = log; }
  };

  // --- reading the lists
  const l = parseStaffList(" 0321-1234567, +923339876543, 12345, 03211234567 ");
  check("A list reads numbers in any common form, once each", JSON.stringify(l?.phones) === JSON.stringify(["03211234567", "03339876543"]), JSON.stringify(l));
  check("…and names the entries that aren't mobile numbers", JSON.stringify(l?.bad) === JSON.stringify(["12345"]));
  check("Unset or empty = leave the role alone; \"none\" = nobody", parseStaffList(undefined) === null && parseStaffList("  ") === null && parseStaffList("none")?.phones.length === 0);

  // --- a database with a family, an old admin and an old health worker, each signed in
  const famPin = hashPin("2468");
  const mk = async (phone: string, role: string, pinHash: string | null) => {
    const u = await prisma.user.create({ data: { phone, role, name: role, pinHash } });
    await prisma.session.create({ data: { token: `t-${phone}`, userId: u.id, expiresAt: new Date(Date.now() + 86400000) } });
  };
  await mk("03211234567", "parent", famPin); // a mother who will become an admin
  await mk("03000000001", "admin", null); // an admin who leaves
  await mk("03000000002", "health_worker", null); // a health worker who leaves
  await mk("03000000003", "health_worker", hashPin("1357")); // a health worker who is also a parent with her own PIN

  await quiet({});
  check("Nothing set: nobody's role changes", (await roleOf("03000000001")) === "admin" && (await roleOf("03000000002")) === "health_worker" && (await roleOf("03211234567")) === "parent");

  // --- the lists set
  const log = await quiet({ ADMIN_PHONES: "0321-1234567", HEALTH_WORKER_PHONES: "03334445555, +923336667777, 12345" });
  check("A family account on ADMIN_PHONES becomes an admin", (await roleOf("03211234567")) === "admin");
  check("New numbers on HEALTH_WORKER_PHONES get health-worker accounts", (await roleOf("03334445555")) === "health_worker" && (await roleOf("03336667777")) === "health_worker");
  check("A wrong entry is skipped and named in the log", log.some((m) => m.includes('"12345"')));
  check("An admin no longer on the list becomes a family account", (await roleOf("03000000001")) === "parent");
  check("…signed out on every phone at once", (await sessionsOf("03000000001")) === 0);
  const leftPin = await pinOf("03000000001");
  check("…and nobody can claim it by typing a new PIN (an unusable PIN is stored)", !!leftPin && !verifyPin("2468", leftPin) && !verifyPin("0000", leftPin));
  check("A health worker no longer on the list becomes a family account, signed out", (await roleOf("03000000002")) === "parent" && (await sessionsOf("03000000002")) === 0);
  const ownPin = await pinOf("03000000003");
  check("…one who had her own family PIN keeps it, so she can sign in as a parent", (await roleOf("03000000003")) === "parent" && !!ownPin && verifyPin("1357", ownPin));
  check("The family account turned admin is still signed in (nothing removed)", (await sessionsOf("03211234567")) === 1);
  check("The log never shows a whole number", log.every((m) => !/03\d{9}/.test(m)), log.find((m) => /03\d{9}/.test(m)) || "");

  const again = await quiet({ ADMIN_PHONES: "03211234567", HEALTH_WORKER_PHONES: "03334445555, 03336667777" });
  check("Starting again with the same lists changes nothing", again.length === 1 && /1 admin\(s\), 2 health worker\(s\)/.test(again[0]), again.join(" | "));

  await quiet({ ADMIN_PHONES: "03211234567, 03334445555", HEALTH_WORKER_PHONES: "03334445555, 03336667777" });
  check("A number on both lists is an admin", (await roleOf("03334445555")) === "admin");

  await quiet({ ADMIN_PHONES: "03211234567", HEALTH_WORKER_PHONES: "03334445555, 03336667777" });
  check("Taken off ADMIN_PHONES but still on HEALTH_WORKER_PHONES: back to health worker", (await roleOf("03334445555")) === "health_worker");

  await quiet({ HEALTH_WORKER_PHONES: "03336667777" });
  check("ADMIN_PHONES unset: the admins stay admins", (await roleOf("03211234567")) === "admin");
  check("A health worker removed from the list loses the role", (await roleOf("03334445555")) === "parent");

  const typo = await quiet({ ADMIN_PHONES: "0321-12345", HEALTH_WORKER_PHONES: "03336667777" });
  check("A list with only a typo changes nothing for that role (no admin signed out by a slip)", (await roleOf("03211234567")) === "admin" && typo.some((m) => /no valid number/.test(m)));

  await quiet({ HEALTH_WORKER_PHONES: "none" });
  check("\"none\": no health workers left", (await prisma.user.count({ where: { role: "health_worker" } })) === 0);

  // --- the staff passwords
  const saved = { STAFF_PASSWORD: process.env.STAFF_PASSWORD, ADMIN_PASSWORD: process.env.ADMIN_PASSWORD };
  process.env.STAFF_PASSWORD = "health-workers-2026"; delete process.env.ADMIN_PASSWORD;
  check("Without ADMIN_PASSWORD, admins use STAFF_PASSWORD (as before)", staffPasswordOk("health-workers-2026", "admin") === true);
  process.env.ADMIN_PASSWORD = "admins-only-password";
  check("With ADMIN_PASSWORD set, an admin needs it", staffPasswordOk("admins-only-password", "admin") === true);
  check("…and the health workers' password no longer opens an admin account", staffPasswordOk("health-workers-2026", "admin") === false);
  check("Health workers still use STAFF_PASSWORD", staffPasswordOk("health-workers-2026", "health_worker") === true);
  check("…and the admin password doesn't open a health-worker account", staffPasswordOk("admins-only-password", "health_worker") === false);
  process.env.ADMIN_PASSWORD = "short";
  check("A too-short ADMIN_PASSWORD means admins can't sign in (no quiet fallback)", staffPasswordOk("health-workers-2026", "admin") === null);
  delete process.env.STAFF_PASSWORD; delete process.env.ADMIN_PASSWORD;
  check("No password set: staff sign-in isn't set up", staffPasswordOk("anything-at-all", "health_worker") === null);
  for (const [k, v] of Object.entries(saved)) if (v !== undefined) process.env[k] = v;

  await prisma.$disconnect();
}

main()
  .catch((e) => { fail++; console.error("  ✗ the test could not run:", (e as Error).message); })
  .finally(() => {
    for (const f of [dbFile, `${dbFile}-journal`]) fs.rmSync(f, { force: true });
    console.log(`\nStaff accounts: ${pass}/${pass + fail} checks passed`);
    if (fail) process.exitCode = 1;
  });
