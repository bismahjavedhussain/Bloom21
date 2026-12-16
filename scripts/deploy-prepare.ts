/**
 * The deployed server's start-up steps (Dockerfile CMD):
 *   (no flag)  before `next start`: creates or updates the tables (prisma db push; refuses changes that would lose
 *              data), then seeds hospitals, groups and the demo accounts if the database has no users yet, applies
 *              the staff lists (ADMIN_PHONES, HEALTH_WORKER_PHONES: lib/staff.ts), and (real service, SEED_DEMO=0)
 *              warns in the log about unsafe settings.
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
import { DEMO_PHONES } from "../lib/account";
import { syncStaff } from "../lib/staff";
import { partners } from "../lib/partners";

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
  try {
    await syncStaff(); // ADMIN_PHONES / HEALTH_WORKER_PHONES / PARTNER_<KEY>_WORKERS (lib/staff.ts)
  } catch (e) {
    console.error("[prepare] staff accounts FAILED:", (e as Error).message);
  }
  await prisma.$disconnect();
  await productionChecks(demo);
}

/**
 * A real service (SEED_DEMO=0) holds real families' data: say plainly in the log what isn't safe yet. Warnings only;
 * the app starts either way. docs/DEPLOY.md "Going live" explains each one.
 */
async function productionChecks(demo: boolean) {
  if (demo) return;
  const warn = (m: string) => console.warn(`[prepare] WARNING (real service): ${m}`);
  const env = (k: string) => (process.env[k] || "").trim();
  if (env("SHOW_DEV_OTP") === "true") warn("SHOW_DEV_OTP is true: demo mode relaxes sign-in limits and opens the demo family accounts without a PIN. Set it to false.");
  if (!env("COLLAB_CODES")) warn("COLLAB_CODES is unset, so the code is the default 7671, which is public on GitHub: anyone can join free. Set your own code, or none.");
  if (env("GEMINI_BILLING") !== "paid") warn("GEMINI_BILLING is not \"paid\": on Gemini's free tier Google may use families' messages, photos and reports to improve its products.");
  if (!env("RESEND_API_KEY") || !env("EMAIL_FROM")) warn("RESEND_API_KEY / EMAIL_FROM are unset: families can't get a link by email when they forget their PIN (the team can still make a one-time code in /admin).");
  if (!env("SITE_URL") && !env("RENDER_EXTERNAL_URL")) warn("SITE_URL is unset: recovery emails can't contain links. Set it to this service's address.");
  if (!env("PRIVACY_CONTACT_EMAIL")) warn("PRIVACY_CONTACT_EMAIL is unset: Google Play requires a privacy contact on /privacy.");
  const [demoLeft, admins, workers] = await Promise.all([
    prisma.user.count({ where: { phone: { in: DEMO_PHONES } } }),
    prisma.user.count({ where: { role: "admin" } }),
    prisma.user.count({ where: { role: "health_worker" } }),
  ]);
  await prisma.$disconnect();
  const staffPw = env("STAFF_PASSWORD"), adminPw = env("ADMIN_PASSWORD");
  if (staffPw && staffPw.length < 12) warn("STAFF_PASSWORD is shorter than 12 characters: use a long one.");
  if (adminPw && adminPw.length < 12) warn("ADMIN_PASSWORD is shorter than 12 characters (under 8, admins can't sign in at all): use a long one.");
  if (workers && (!adminPw || adminPw === staffPw)) warn("health workers know STAFF_PASSWORD, and it also opens the admin accounts: set a different ADMIN_PASSWORD.");
  if (workers && !staffPw) warn("there are health workers but no STAFF_PASSWORD, so they can't sign in.");
  if (admins && !adminPw && !staffPw) warn("there are admins but no ADMIN_PASSWORD or STAFF_PASSWORD, so they can't sign in.");
  if (demoLeft) warn(`${demoLeft} demo account(s) are in this database (public numbers such as 03000000000, the demo admin). Use a new, empty database for the real service.`);
  if (!admins) warn("there is no admin account: set ADMIN_PHONES to your number.");

  // Partner organisations (lib/partners.ts)
  const own = env("COLLAB_CODES").toLowerCase() === "none" ? [] : env("COLLAB_CODES").split(",").map((s) => s.trim()).filter(Boolean);
  const seen = new Map<string, string>();
  for (const p of partners()) {
    const K = `PARTNER_${p.key.toUpperCase()}`;
    if (!p.codes.length) warn(`${K}_CODES is unset: ${p.name}'s families can't join free with a code.`);
    if (p.workers.length && !p.password) warn(`${K}_PASSWORD is unset: ${p.name}'s health workers can't sign in.`);
    else if (p.password && p.password.length < 12) warn(`${K}_PASSWORD is shorter than 12 characters${p.password.length < 8 ? " (under 8, its health workers can't sign in at all)" : ""}: use a long one.`);
    if (p.password && (p.password === staffPw || p.password === adminPw)) warn(`${K}_PASSWORD is the same as STAFF_PASSWORD or ADMIN_PASSWORD: ${p.name} would know a password that opens every family's records. Give it its own.`);
    for (const c of p.codes) {
      if (own.includes(c)) warn(`a code in ${K}_CODES is also in COLLAB_CODES: families using it would be linked to ${p.name}. Give ${p.name} its own code.`);
      const other = seen.get(c);
      if (other) warn(`${p.name} and ${other} share a code: each partner needs its own.`);
      seen.set(c, p.name);
    }
  }
}

main()
  .catch((e) => console.error("[prepare] failed:", (e as Error).message))
  .finally(() => prisma.$disconnect());
