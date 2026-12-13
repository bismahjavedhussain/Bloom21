/**
 * Resets a family's sign-in PIN (they forgot it): the next time they sign in, they create a new one. Also lifts a
 * 30-minute lock. Only the account's PIN is touched.
 *   npx tsx --env-file=.env scripts/reset-pin.ts 03001234567          (this PC's database)
 *   DATABASE_URL="postgres://…" npx tsx scripts/reset-pin.ts 03001234567   (the live database, e.g. Neon)
 * Check who is asking first (call them back on the number): whoever signs in next with that number sets the PIN.
 */
import { prisma } from "../lib/db";
import { normalizePhone } from "../lib/auth";

async function main() {
  const phone = normalizePhone(process.argv[2] || "");
  if (!phone) throw new Error("Give a Pakistani mobile number, e.g. 03001234567");
  const user = await prisma.user.findUnique({ where: { phone }, select: { id: true, name: true, role: true } });
  if (!user) throw new Error(`No account for ${phone}`);
  if (user.role !== "parent") console.log("Note: staff accounts use the staff password (STAFF_PASSWORD; admins ADMIN_PASSWORD when set), not a PIN; this only lifts a lock.");
  await prisma.user.update({ where: { id: user.id }, data: { pinHash: null, pinFails: 0, pinLockedUntil: null } });
  console.log(`PIN reset for ${user.name || "(no name)"} (${phone}): they create a new PIN at their next sign-in.`);
}

main().catch((e) => { console.error((e as Error).message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
