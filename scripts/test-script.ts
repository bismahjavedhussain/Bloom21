/**
 * Answers stay in their own writing system (lib/i18n/script.ts).  npx tsx scripts/test-script.ts
 * The first cases are the ones Gemini Flash-Lite really produced on the deployed app.
 */
import { fixScript, scriptIssues, ScriptGuard } from "../lib/i18n/script";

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
check("Roman: one short Urdu word becomes Roman letters", fixScript("doctor سے milein", "roman"), "doctor se milein");
// The live slip: a whole sentence in Urdu script. Letter by letter it became "sndrom oale bche bithna aor chl…".
const liveSlip = "hain [4]. ڈاؤن سنڈروم والے بچے بیٹھنا اور چلنا عام بچوں سے کچھ دیر سے سیکھتے ہیں۔ Ali ke liye ghar par";
check("Roman: a whole Urdu sentence is dropped, not turned into gibberish", fixScript(liveSlip, "roman"), "hain [4]. Ali ke liye ghar par");
check("Roman: an Urdu phrase mid-sentence is dropped cleanly", fixScript("Yeh zaroori hai بہت اہم بات ہے, aur doctor", "roman"), "Yeh zaroori hai aur doctor");
// The local model once wrote a whole Roman-Urdu answer in Urdu script, with citations and bullets: dropped as one
// piece (it is then translated), with no stray "[1]. [3]." or "- " left in front.
const allUrdu = "تھائیرائیڈ ٹیسٹ پیدائش پر کروائیں [1]۔ پھر چھ مہینے پر [3]۔\n- ہر سال دوبارہ کروائیں [1]۔\n- اگر تھکن ہو تو جلدی [1]۔";
check("Roman: a whole answer in Urdu script (with [1] and bullets) leaves nothing stray", (() => { const g = new ScriptGuard("roman"); return (g.push(allUrdu) + g.flush()).trim(); })(), "");
check("…and all of it is kept for translating, citations included", (() => { const g = new ScriptGuard("roman"); g.push(allUrdu); g.flush(); return /\[1\]/.test(g.dropped) && /\[3\]/.test(g.dropped) && g.dropped.length > 60 ? "ok" : g.dropped; })(), "ok");
check("Roman: citations after a Roman sentence stay", fixScript("Thyroid test har saal karwayein [1]. Agla qadam: doctor se milein [2].", "roman"), "Thyroid test har saal karwayein [1]. Agla qadam: doctor se milein [2].");
check("Roman: dropped Urdu text is kept for translating", (() => { const g = new ScriptGuard("roman"); g.push(liveSlip); g.flush(); return g.dropped; })(), "ڈاؤن سنڈروم والے بچے بیٹھنا اور چلنا عام بچوں سے کچھ دیر سے سیکھتے ہیں۔");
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

// --- Streaming: pieces through one ScriptGuard give the same as the whole text
const mixed = "Hamza ko pet ke bal lậtayen, lekin sلاتay waqt kamar ke bal. Doctor سے milein. " + liveSlip + " aur bachì khush";
const whole = fixScript(mixed, "roman");
for (const size of [1, 2, 3, 5, 8, 13]) {
  const g = new ScriptGuard("roman");
  let joined = "";
  for (let i = 0; i < mixed.length; i += size) joined += g.push(mixed.slice(i, i + size));
  joined += g.flush();
  check(`Streaming in ${size}-character pieces gives the same text`, joined, whole);
}
check("…and that text is right", whole, "Hamza ko pet ke bal latayen, lekin slatay waqt kamar ke bal. Doctor se milein. hain [4]. Ali ke liye ghar par aur bachi khush");
const ug = new ScriptGuard("ur");
check("Streaming Urdu: pieces stay untouched", ug.push(urdu.slice(0, 7)) + ug.push(urdu.slice(7)) + ug.flush(), urdu);

// --- the counter used by the eval
check("scriptIssues counts characters in the wrong script", String(scriptIssues("lậtayen sلاتay", "roman")), "4");
check("scriptIssues is 0 for clean Urdu", String(scriptIssues(urdu, "ur")), "0");

console.log(`\nScript guard: ${pass}/${pass + fail} checks passed`);
if (fail) process.exitCode = 1;
