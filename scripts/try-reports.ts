/**
 * Shows how Sage answers with a child's saved reports in mind. Adds a temporary saved report for a demo child,
 * asks the questions, prints the answers, and deletes the report again.
 *   npx tsx scripts/try-reports.ts [childName] ["question" ...]
 * Default: Hamza, with TSH 8.2 (above the lab's range) and haemoglobin 10.4 (below it).
 */
import { prisma } from "../lib/db";
import { askOnce } from "../lib/agent/assistant";
import { findingRows } from "../lib/reports";

const [childName = "Hamza", ...asked] = process.argv.slice(2);
const questions = asked.length ? asked : [
  "Hamza is very sleepy and seems tired all the time. What should I do?",
  "Hamza bohat sota rehta hai aur sust lagta hai, kya karoon?",
  "How do I do tummy time with Hamza?",
];

(async () => {
  const child = await prisma.child.findFirst({ where: { name: childName } });
  const parent = await prisma.user.findFirst({ where: { role: "parent", guardianOf: { some: { childId: child?.id } } } });
  if (!child || !parent) throw new Error(`Demo child "${childName}" (with a parent account) not found: run npm run seed`);
  const report = await prisma.report.create({
    data: {
      childId: child.id, createdById: parent.id, status: "saved", savedAt: new Date(), kind: "thyroid",
      title: "Thyroid test and blood count", lab: "City Diagnostic Laboratory", testDate: new Date("2026-11-04T12:00:00+05:00"),
      impression: "Repeat TSH in 4-6 weeks if advised by the physician.", readNote: "typed",
      findings: { create: findingRows([
        { section: null, name: "TSH", value: "8.2", unit: "mIU/L", refRange: "0.7 - 6.4", labFlag: "H", source: "typed" },
        { section: null, name: "Free T4", value: "1.1", unit: "ng/dL", refRange: "0.9 - 1.7", labFlag: null, source: "typed" },
        { section: null, name: "Haemoglobin (Hb)", value: "10.4", unit: "g/dL", refRange: "11.0 - 14.0", labFlag: "L", source: "typed" },
      ]) },
    },
  });
  try {
    for (const q of questions) {
      const t0 = Date.now();
      const r = await askOnce({ message: q, childId: child.id, withReports: true, dryRun: true });
      console.log(`\nQ: ${q}\n(${((Date.now() - t0) / 1000).toFixed(1)} s, reports used: ${r.meta?.reports?.count ?? 0})\n${r.emergency || r.text}${r.error ? " (error: " + r.error + ")" : ""}\n`);
    }
  } finally {
    await prisma.report.delete({ where: { id: report.id } });
    await prisma.$disconnect();
  }
})().catch((e) => { console.error(e); process.exit(1); });
