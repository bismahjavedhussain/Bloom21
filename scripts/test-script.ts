/**
 * Answers stay in their own writing system (lib/i18n/script.ts).  npx tsx scripts/test-script.ts
 * The first cases are the ones Gemini Flash-Lite really produced on the deployed app.
 */
import { fixScript, scriptIssues } from "../lib/i18n/script";

let pass = 0, fail = 0;
function check(label: string, got: string, want: string) {
  const ok = got === want;
  if (ok) pass++; else fail++;
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${ok ? "" : `\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`}`);
}

// --- Roman Urdu: the real slips
check("Roman: a Vietnamese accent is removed (lậtayen)", fixScript("usey thodi der pet ke bal lậtayen", "roman"), "usey thodi der pet ke bal latayen");
check("Roman: Urdu letters inside a Roman word are written in Roman (sلاتay)", fixScript("lekin sلاتay waqt hamesha", "roman"), "lekin slatay waqt hamesha");
check("Roman: other accents (é, ñ, ü, ā)", fixScript("café niño über bāhar", "roman"), "cafe nino uber bahar");
check("Roman: an accent typed as a separate mark", fixScript("baché", "roman"), "bache");
check("Roman: a whole Urdu word becomes Roman letters", fixScript("doctor سے milein", "roman"), "doctor se milein");
check("Roman: Urdu digits and punctuation become ASCII", fixScript("۳ din، phir", "roman"), "3 din, phir");
check("Roman: Urdu vowel marks are dropped", fixScript("kَal", "roman"), "kal");
check("Roman: Devanagari and Cyrillic letters are dropped", fixScript("bacha बच्चा мама theek", "roman"), "bacha   theek");
check("Roman: normal text is untouched (numbers, [1], 1122, symbols, emoji)", fixScript("Agla qadam: 1122 par call karein [2] — 38°C × 2 → ok 🙂", "roman"), "Agla qadam: 1122 par call karein [2] — 38°C × 2 → ok 🙂");
check("English: accents removed, Urdu letter transliterated", fixScript("Give the baby a gentle massage — naïve fear isn't needed. بس", "en"), "Give the baby a gentle massage — naive fear isn't needed. bs");

// --- Urdu: must keep everything Urdu
const urdu = "بچے کا ایکو (Echo) اور TSH ٹیسٹ کروائیں۔ آپ 1122 پر کال کریں، ۳ دن میں۔ بَچّہ";
check("Urdu: Urdu letters, marks (zabar, shadd), آ, English terms and numbers stay", fixScript(urdu, "ur"), urdu);
check("Urdu: accents on Latin letters are removed (Échо → Echo)", fixScript("ایکو (Écho) کروائیں", "ur"), "ایکو (Echo) کروائیں");
check("Urdu: Devanagari slipped in is removed", fixScript("بچہ बच्चा ٹھیک ہے", "ur"), "بچہ  ٹھیک ہے");

// --- Streaming: pieces give the same as the whole
const mixed = "Hamza ko pet ke bal lậtayen, lekin sلاتay waqt kamar ke bal. Doctor سے milein ۔";
const whole = fixScript(mixed, "roman");
for (const size of [1, 2, 3, 5, 8]) {
  let joined = "";
  for (let i = 0; i < mixed.length; i += size) joined += fixScript(mixed.slice(i, i + size), "roman");
  check(`Streaming in ${size}-character pieces gives the same text`, joined, whole);
}
const decomposed = "baché aur bachì";
check("Streaming: an accent mark arriving in the next piece is still removed", fixScript(decomposed.slice(0, 5), "roman") + fixScript(decomposed.slice(5), "roman"), "bache aur bachi");

// --- the counter used by the eval
check("scriptIssues counts the changed characters", String(scriptIssues("lậtayen sلاتay", "roman")), "4");
check("scriptIssues is 0 for clean Urdu", String(scriptIssues(urdu, "ur")), "0");

console.log(`\nScript guard: ${pass}/${pass + fail} checks passed`);
if (fail) process.exitCode = 1;
