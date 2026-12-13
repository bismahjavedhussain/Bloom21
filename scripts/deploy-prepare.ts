/**
 * The deployed server's start-up steps (Dockerfile CMD):
 *   (no flag)  before `next start`: creates or updates the tables (prisma db push; refuses changes that would lose
 *              data), then seeds hospitals, groups and the demo accounts if the database has no users yet, makes the
 *              ADMIN_PHONES admins, and (real service, SEED_DEMO=0) warns in the log about unsafe settings.
 *   --index    started in the background (`&`) as the server starts: builds the search index if it is missing, has
 *              the wrong number of chunks, or was embedded with another model. On a free key the per-minute limits
 *              can make that take minutes, and the host marks a deploy failed if the server isn't answering by then.
 *              Search uses keywords until it's done, then picks the new index up by itself (retrieve.ts, every 30 s).
 * Each step is skipped when not needed, so a restart is quick and spends no AI quota.
 * FORCE_SEED=1 / FORCE_INGEST=1 rerun a step (e.g. after editing data/facilities.json or knowledge/).
 * It never stops the app from starting: a failed step is logged and the server starts anyway.
 * Our database connection is closed before each child step (seed and ingest open their own): small free databases
 * allow few connections, and the one-connection Postgres used for local testing (`prisma dev`) breaks otherwise.
 */
import { spawnSync } from "node:child_process";
import { prisma } from "../lib/db";
import { loadAll } from "../lib/rag/ingest";
import { embedModel, getProvider } from "../lib/llm/provider";
import { normalizePhone } from "../lib/auth";
import { DEMO_PHONES } from "../lib/account";

const SCHEMA = "prisma/postgres/schema.prisma";

function run(label: string, cmd: string, args: string[]): boolean {
  console.log(`[prepare] ${label} ...`);
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) console.error(`[prepare] ${label} FAILED (exit ${r.status})`);
  return r.status === 0;
}

async function searchIndex() {
  const want = loadAll().length;
  const have = await prisma.chunk.count();
  const withModel = await prisma.chunk.count({ where: { embedModel: embedModel(), embedding: { not: null } } });
  await prisma.$disconnect();
  const ok = have === want && (getProvider() === "ollama" || withModel === want);
  if (!ok || process.env.FORCE_INGEST === "1") {
    console.log(`[prepare] search index: ${have}/${want} chunks, ${withModel} embedded with ${embedModel()}; rebuilding`);
    run("search index", "npx", ["tsx", "scripts/ingest.ts"]);
  } else console.log(`[prepare] search index: up to date (${have} chunks, ${embedModel()})`);
}

async function main() {
  const url = process.env.DATABASE_URL || "";
  if (!/^postgres(ql)?:\/\//.test(url)) {
    console.error("[prepare] DATABASE_URL must be a postgres:// connection string (e.g. from Neon). Skipping the database steps.");
    return;
  }
  if (process.argv.includes("--index")) return searchIndex();
  if (!run("database tables", "npx", ["prisma", "db", "push", "--schema", SCHEMA, "--skip-generate"])) return;
  const users = await prisma.user.count();
  const facilities = await prisma.facility.count();
  await prisma.$disconnect();
  // Seed when the hospitals are missing, or (demo only, SEED_DEMO not 0) when there are no accounts yet. A real
  // service (SEED_DEMO=0) gets hospitals and groups only, once, and never fake children or demo accounts.
  const demo = process.env.SEED_DEMO !== "0";
  if (facilities === 0 || (demo && users === 0) || process.env.FORCE_SEED === "1") run(demo ? "demo data" : "hospitals and groups", "npx", ["tsx", "scripts/seed.ts"]);
  else console.log(`[prepare] seed: skipped (${facilities} hospitals, ${users} users already)`);
  await admins();
  await productionChecks(demo);
}

/** ADMIN_PHONES: each number gets an admin account (made if new, promoted if it exists). Never demotes anyone. */
export async function admins() {
  const raw = (process.env.ADMIN_PHONES || "").split(",").map((p) => p.trim()).filter(Boolean);
  for (const p of raw) {
    const phone = normalizePhone(p);
    if (!phone) { console.error(`[prepare] ADMIN_PHONES: "${p}" is not a Pakistani mobile number (03xxxxxxxxx); skipped`); continue; }
    const had = await prisma.user.findUnique({ where: { phone }, select: { role: true } });
    if (had?.role === "admin") continue;
    await prisma.user.upsert({ where: { phone }, update: { role: "admin" }, create: { phone, name: "Admin", role: "admin", language: "en" } });
    console.log(`[prepare] admin: ${phone.slice(0, 4)}•••${phone.slice(-2)} ${had ? "promoted" : "created"} (signs in with STAFF_PASSWORD)`);
  }
  await prisma.$disconnect();
}

/**
 * A real service (SEED_DEMO=0) holds real families' data: say plainly in the log what isn't safe yet. Warnings only;
 * the app starts either way. docs/DEPLOY.md "Going live" explains each one.
 */
export async function productionChecks(demo: boolean) {
  if (demo) return;
  const warn = (m: string) => console.warn(`[prepare] WARNING (real service): ${m}`);
  if (process.env.SHOW_DEV_OTP === "true") warn("SHOW_DEV_OTP is true: demo mode relaxes sign-in limits and opens the demo family accounts without a PIN. Set it to false.");
  if (!(process.env.COLLAB_CODES || "").trim()) warn("COLLAB_CODES is unset, so the code is the default 7671, which is public on GitHub: anyone can join free. Set your own code, or none.");
  const staff = (process.env.STAFF_PASSWORD || "").trim();
  if (staff && staff.length < 12) warn("STAFF_PASSWORD is shorter than 12 characters. It opens every staff account, including the admin's: use a long one.");
  if (process.env.GEMINI_BILLING !== "paid") warn("GEMINI_BILLING is not \"paid\": on Gemini's free tier Google may use families' messages, photos and reports to improve its products.");
  const demoLeft = await prisma.user.count({ where: { phone: { in: DEMO_PHONES } } });
  const adminCount = await prisma.user.count({ where: { role: "admin" } });
  await prisma.$disconnect();
  if (demoLeft) warn(`${demoLeft} demo account(s) are in this database (public numbers such as 03000000000, the demo admin). Use a new, empty database for the real service.`);
  if (!adminCount) warn("there is no admin account: set ADMIN_PHONES to your number.");
}

main()
  .catch((e) => console.error("[prepare] failed:", (e as Error).message))
  .finally(() => prisma.$disconnect());
