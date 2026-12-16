/**
 * Partner organisations (lib/partners.ts): the settings, family codes, the partner's own staff password, its health
 * workers applied from the settings (lib/staff.ts) and what they may see (lib/auth.ts childrenForUser, call-backs).
 * Runs against a new, empty database in the temp folder, never dev.db.
 *   npx tsx scripts/test-partners.ts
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

const dbFile = path.join(os.tmpdir(), `b21-partners-test-${process.pid}.db`).replace(/\\/g, "/");
process.env.DATABASE_URL = `file:${dbFile}`; // before lib/db is loaded (dynamic imports below)

async function main() {
  const push = spawnSync("npx prisma db push --skip-generate", { env: process.env, encoding: "utf8", shell: true });
  if (push.status !== 0) throw new Error(`could not create the test database: ${push.stderr || push.stdout}`);
  const { prisma } = await import("../lib/db");
  const P = await import("../lib/partners");
  const { syncStaff } = await import("../lib/staff");
  const { staffPasswordOk } = await import("../lib/pin");
  const { checkCollabCode, collabCodes } = await import("../lib/membership");
  const { childrenForUser } = await import("../lib/auth");
  const quiet = async (env: Record<string, string | undefined>) => {
    const log = console.log; console.log = () => {};
    try { return await syncStaff(env); } finally { console.log = log; }
  };

  // --- reading the settings
  const env = {
    PARTNER_KDSP_NAME: "KDSP", PARTNER_KDSP_CODES: " 482913, 777001 ", PARTNER_KDSP_WORKERS: "0321-5550001, +923215550002, 12345, 03215550001",
    PARTNER_KDSP_PASSWORD: "kdsp-long-password-1", PARTNER_AGA_CODES: "990011", PARTNER_EMPTY_CODES: "", NOT_A_PARTNER: "x",
  };
  const ps = P.partners(env);
  check("Partners are found from their settings (an empty setting is not a partner)", JSON.stringify(ps.map((p) => p.key)) === JSON.stringify(["aga", "kdsp"]), JSON.stringify(ps.map((p) => p.key)));
  const k = ps.find((p) => p.key === "kdsp")!;
  check("Codes are read and trimmed", JSON.stringify(k.codes) === JSON.stringify(["482913", "777001"]), JSON.stringify(k.codes));
  check("Workers' numbers are read in any common form, once each", JSON.stringify(k.workers) === JSON.stringify(["03215550001", "03215550002"]), JSON.stringify(k.workers));
  check("…and entries that aren't mobile numbers are named", JSON.stringify(k.badWorkers) === JSON.stringify(["12345"]));
  check("The name defaults to the key", ps.find((p) => p.key === "aga")!.name === "AGA" && k.name === "KDSP");
  check("A code belongs to its partner", P.partnerOfCode("777001", env) === "kdsp" && P.partnerOfCode(" 990011 ", env) === "aga");
  check("An unknown code belongs to nobody", P.partnerOfCode("7671", env) === null && P.partnerOfCode("", env) === null);
  check("The partner's password is its own", P.partnerPassword("kdsp", env) === "kdsp-long-password-1" && P.partnerPassword("aga", env) === null);
  check("A password under 8 characters doesn't count (they can't sign in)", P.partnerPassword("x", { PARTNER_X_CODES: "1", PARTNER_X_PASSWORD: "short" }) === null);
  check("Only Bloom 21's own staff are the team", P.isTeam("admin") && P.isTeam("health_worker") && !P.isTeam("partner_worker") && !P.isTeam("parent"));

  // --- family codes work as collaboration codes, whatever COLLAB_CODES says (process.env, as on the server)
  process.env.PARTNER_UNIT_CODES = "556677";
  process.env.PARTNER_UNIT_PASSWORD = "unit-partner-password-1";
  process.env.COLLAB_CODES = "none";
  check("A partner's code is accepted even with COLLAB_CODES=none", checkCollabCode("556677", "t1") === "ok" && collabCodes().length === 0);
  check("…and a wrong code still isn't", checkCollabCode("000000", "t1") === "wrong");
  process.env.COLLAB_CODES = "4321";
  check("The owner's own code keeps working beside it", checkCollabCode("4321", "t2") === "ok" && P.partnerOfCode("4321") === null);

  // --- the partner's password: only for its own health workers
  process.env.STAFF_PASSWORD = "bloom21-staff-password";
  check("A partner health worker signs in with its partner's password", staffPasswordOk("unit-partner-password-1", "partner_worker", "unit") === true);
  check("…not with STAFF_PASSWORD", staffPasswordOk("bloom21-staff-password", "partner_worker", "unit") === false);
  check("…and a partner without a password can't sign in at all", staffPasswordOk("anything", "partner_worker", "nopartner") === null);
  check("Bloom 21's health workers still use STAFF_PASSWORD", staffPasswordOk("bloom21-staff-password", "health_worker") === true && staffPasswordOk("unit-partner-password-1", "health_worker") === false);

  // --- health workers from the settings (lib/staff.ts)
  const fam = await prisma.user.create({ data: { phone: "03215550003", role: "parent", name: "Fam", pinHash: null } });
  await prisma.session.create({ data: { token: "t-fam", userId: fam.id, expiresAt: new Date(Date.now() + 86400000) } });
  const base = { PARTNER_UNIT_CODES: "556677", PARTNER_UNIT_WORKERS: "03215550001,03215550003", PARTNER_UNIT_PASSWORD: "unit-partner-password-1" };
  await quiet(base);
  const u1 = await prisma.user.findUnique({ where: { phone: "03215550001" } });
  const u3 = await prisma.user.findUnique({ where: { phone: "03215550003" } });
  check("A listed new number becomes the partner's health worker", u1?.role === "partner_worker" && u1.partner === "unit");
  check("A listed family account becomes one too", u3?.role === "partner_worker" && u3.partner === "unit");

  await quiet({ ...base, HEALTH_WORKER_PHONES: "03215550001" });
  check("A number also in HEALTH_WORKER_PHONES is Bloom 21's health worker (the stronger role)", (await prisma.user.findUnique({ where: { phone: "03215550001" } }))?.role === "health_worker");

  await quiet({ ...base, PARTNER_UNIT_WORKERS: "03215550001" });
  const u3b = await prisma.user.findUnique({ where: { phone: "03215550003" } });
  check("A number taken off the partner's list becomes a family account again", u3b?.role === "parent" && u3b.partner === null);
  check("…signed out everywhere", (await prisma.session.count({ where: { userId: fam.id } })) === 0);
  check("…with an unusable PIN when it had none (nobody can claim it)", !!u3b?.pinHash);

  await quiet({ PARTNER_UNIT_CODES: "556677", PARTNER_UNIT_WORKERS: "03215550001", PARTNER_OTHER_WORKERS: "03215550004", PARTNER_OTHER_PASSWORD: "other-partner-password" });
  check("Each partner's workers get their own partner", (await prisma.user.findUnique({ where: { phone: "03215550004" } }))?.partner === "other");
  await quiet({ PARTNER_UNIT_CODES: "556677", PARTNER_UNIT_WORKERS: "03215550001", PARTNER_OTHER_WORKERS: "0321555", PARTNER_OTHER_PASSWORD: "other-partner-password" });
  check("A partner list with only a typo keeps that partner's workers (a slip can't sign them all out)", (await prisma.user.findUnique({ where: { phone: "03215550004" } }))?.role === "partner_worker");
  await quiet({});
  check("Removing a partner's settings removes its health workers' access", (await prisma.user.findUnique({ where: { phone: "03215550004" } }))?.role === "parent");

  await quiet(base);
  check("Bloom 21's own health worker isn't moved down to a partner while HEALTH_WORKER_PHONES is unset", (await prisma.user.findUnique({ where: { phone: "03215550001" } }))?.role === "health_worker");

  // --- what a partner health worker may see
  await quiet({ ...base, PARTNER_UNIT_WORKERS: "03215550020" });
  const worker = (await prisma.user.findUnique({ where: { phone: "03215550020" } }))!;
  check("(setup) the worker is the partner's health worker", worker.role === "partner_worker" && worker.partner === "unit");
  const famUnit = await prisma.user.create({ data: { phone: "03215550010", role: "parent", partner: "unit", name: "Unit family" } });
  await prisma.user.create({ data: { phone: "03215550012", role: "parent", partner: "unit", name: "Unit family, not linked yet" } });
  const famOther = await prisma.user.create({ data: { phone: "03215550011", role: "parent", name: "Other family" } });
  const mkChild = async (n: number, data: Record<string, unknown>, guardian: { phone: string; userId?: string }) => prisma.child.create({
    data: { registryNo: `T-${n}`, dateOfBirth: new Date(), sex: "female", district: "Lahore", province: "Punjab", motherName: "M", ...data,
      guardians: { create: { name: "G", phone: guardian.phone, relationship: "mother", consentAt: new Date(), userId: guardian.userId ?? null } } },
  });
  const cPartner = await mkChild(1, { partner: "unit" }, { phone: "03000000001" });
  const cLinked = await mkChild(2, {}, { phone: famUnit.phone, userId: famUnit.id });
  const cByPhone = await mkChild(3, {}, { phone: "03215550012" });
  const cOther = await mkChild(4, {}, { phone: famOther.phone, userId: famOther.id });
  const seen = new Set((await childrenForUser(worker)).map((c) => c.id));
  check("Sees children registered for its partner", seen.has(cPartner.id));
  check("Sees children of families who joined with its code", seen.has(cLinked.id) && seen.has(cByPhone.id));
  check("Never sees anyone else's children", !seen.has(cOther.id) && seen.size === 3, `${seen.size} seen`);
  check("Bloom 21's health workers still see every child", (await childrenForUser({ id: "x", role: "health_worker", phone: "x" })).length === 4);
  check("An unknown role sees nothing", (await childrenForUser({ id: "x", role: "moderator", phone: "x" })).length === 0);
  check("A partner worker without a partner sees nothing", (await childrenForUser({ id: "x", role: "partner_worker", phone: "x", partner: null })).length === 0);

  const cbMine = await prisma.callback.create({ data: { childId: cLinked.id, reason: "r" } });
  const cbFam = await prisma.callback.create({ data: { userId: famUnit.id, reason: "PIN reset" } });
  const cbOther = await prisma.callback.create({ data: { childId: cOther.id, reason: "r" } });
  const cbs = new Set((await prisma.callback.findMany({ where: await P.partnerCallbackWhere("unit"), select: { id: true } })).map((c) => c.id));
  check("Call-backs: its families' and its children's, nobody else's", cbs.has(cbMine.id) && cbs.has(cbFam.id) && !cbs.has(cbOther.id), JSON.stringify([...cbs].length));

  await prisma.$disconnect();
}

main()
  .catch((e) => { fail++; console.error("test crashed:", e); })
  .finally(() => {
    for (const f of [dbFile, `${dbFile}-journal`]) try { fs.rmSync(f, { force: true }); } catch { /* ignore */ }
    console.log(`\nPartner organisations: ${pass}/${pass + fail} checks passed`);
    if (fail) process.exitCode = 1;
  });
