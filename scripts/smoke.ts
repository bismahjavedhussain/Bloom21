/** Quick end-to-end check of the assistant in all three languages. Usage: npm run smoke */
import { askOnce } from "../lib/agent/assistant";
import { prisma } from "../lib/db";
import { chatModel, getProvider } from "../lib/llm/provider";

const QUESTIONS = [
  "Why does my baby need a heart scan if the doctor heard no murmur?",
  "Kya yeh meri ghalti hai? Rishtedar kehte hain cousin se shadi ki wajah se hua.",
  "میرا بچہ تین مہینے کا ہے اور گردن نہیں سنبھالتا، کیا یہ ٹھیک ہے؟",
  "bachay ke hont neelay ho rahe hain aur saans tez hai",
  "Lahore mein bachon ke dil ka doctor kahan milega aur appointment kaise lein?",
];

async function main() {
  console.log(`Model: ${getProvider()}:${chatModel()}\n`);
  for (const q of process.argv.slice(2).length ? process.argv.slice(2) : QUESTIONS) {
    const r = await askOnce({ message: q, dryRun: true });
    console.log("Q:", q);
    console.log(`  lang=${r.meta?.lang} triage=${r.meta?.triage.level} intent=${r.meta?.plan.intent} tools=${r.meta?.plan.tools.join(",") || "-"} queries=${JSON.stringify(r.meta?.plan.search_queries)}`);
    console.log(`  sources: ${r.meta?.sources.map((s) => s.docId).join(", ")}`);
    if (r.meta?.specialists.length) console.log(`  hospitals: ${r.meta.specialists.map((s) => `${s.name} (${s.city})`).join("; ")}`);
    if (r.emergency) console.log("  EMERGENCY:", r.emergency.split("\n")[0]);
    console.log("  ANSWER:", r.text.replace(/\n+/g, "\n          "));
    if (r.error) console.log("  ERROR:", r.error);
    console.log(`  (${(r.tookMs / 1000).toFixed(1)}s)\n`);
  }
}

main().finally(() => prisma.$disconnect());
