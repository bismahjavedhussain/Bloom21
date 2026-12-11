/**
 * Care Navigator batch job (run daily, e.g. Windows Task Scheduler / cron / Vercel Cron):
 * scans the registry for overdue checkups, queues callbacks for high-risk children and prints
 * the Urdu reminders that would be sent by SMS / WhatsApp voice note.
 *   npm run care:scan
 */
import { scanRegistry } from "../lib/care/navigator";
import { prisma } from "../lib/db";

async function main() {
  const reminders = await scanRegistry({ createCallbacks: true });
  const high = reminders.filter((r) => r.risk === "high");
  console.log(`Care Navigator: ${reminders.length} children with overdue checkups, ${high.length} high-risk (callbacks queued).\n`);
  for (const r of reminders.slice(0, 20)) {
    console.log(`[${r.risk.toUpperCase()}] ${r.registryNo} -> ${r.phone ?? "no phone"}\n  EN: ${r.en}\n  RO: ${r.roman}\n  UR: ${r.ur}\n`);
  }
}

main().finally(() => prisma.$disconnect());
