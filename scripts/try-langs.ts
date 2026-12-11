/**
 * Try Sage in several languages from the command line:
 *   npx tsx --env-file=.env scripts/try-langs.ts "question" en,roman
 * Prints the primary answer, each checked translation (or why it was rejected), and timings.
 */
import { runAssistant } from "../lib/agent/assistant";
import { parseLangs } from "../lib/i18n";

(async () => {
  const q = process.argv[2] || "Mera beta 9 mahine ka hai, usay baithna kaise sikhayein?";
  const langs = parseLangs(process.argv[3] || "en.roman") ?? ["en"];
  const t0 = Date.now();
  let first = 0;
  for await (const ev of runAssistant({ message: q, langs, dryRun: true })) {
    if (ev.type === "token" && !first) first = Date.now() - t0;
    if (ev.type === "emergency") console.log(`\n[EMERGENCY ${ev.lang}]\n${ev.text}`);
    if (ev.type === "lang_done") console.log(`\n[${ev.lang} ${ev.ok ? "ok" : "REJECTED"} at ${((Date.now() - t0) / 1000).toFixed(1)}s]\n${ev.text}`);
    if (ev.type === "done") console.log(`\n[${langs[0]} primary, first token ${(first / 1000).toFixed(1)}s, all done ${(ev.tookMs / 1000).toFixed(1)}s]\n${ev.text}\n\nlanguages with text: ${Object.keys(ev.texts).join(", ")}`);
    if (ev.type === "error") console.log("ERROR", ev.message);
  }
})();
