/**
 * Every UI string must exist in English, Roman Urdu and Urdu, so a family that picks a language never sees a gap.
 *   npx tsx scripts/test-i18n.ts
 * Checks: all three present and non-empty; Urdu is in Urdu script; Roman Urdu and English contain no Urdu script;
 * {placeholders} match across languages.
 * Covers the UI dictionaries (S) plus text kept in data modules: group names, moderation notes, specialty labels.
 * Also checks isolateNumbers, which keeps phone numbers in digit order inside Urdu sentences.
 */
import { S } from "../lib/i18n/strings";
import { groups } from "../lib/i18n/strings/community";
import { MOD_NOTES } from "../lib/moderation-notes";
import { SPECIALTY_LABEL } from "../lib/doctors/specialties";
import { NEEDS } from "../lib/doctors/needs";
import { PROVINCES } from "../lib/i18n/strings/child";
import { isolateNumbers } from "../lib/i18n";
import { REPORT_KIND_LABEL } from "../lib/i18n/strings/reports";
import { checkTranslation, looksRepetitive } from "../lib/i18n/translate";

const URDU = /[؀-ۿ]/;
const ONLY_DIGITS_SYMBOLS = /^[\d\s.,:·+\-/()]+$/;
const placeholders = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join(",");

type M = Record<string, string>;
const sets: [string, Record<string, M>][] = Object.entries(S).map(([ns, e]) => [ns, e as Record<string, M>]);
sets.push(["groups.name", Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, g.name]))]);
sets.push(["groups.description", Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, g.description]))]);
sets.push(["moderation", MOD_NOTES as Record<string, M>]);
sets.push(["specialty", SPECIALTY_LABEL as Record<string, M>]);
sets.push(["needs", Object.fromEntries(NEEDS.map((n) => [n.id, n.label]))]);
sets.push(["provinces", Object.fromEntries(PROVINCES.map((p) => [p.value, p.label]))]);
sets.push(["reportKinds", REPORT_KIND_LABEL as Record<string, M>]);

const fails: string[] = [];
let count = 0;
for (const [ns, entries] of sets) {
  for (const [key, m] of Object.entries(entries)) {
    count++;
    const id = `${ns}.${key}`;
    for (const l of ["en", "roman", "ur"]) if (typeof m[l] !== "string" || !m[l].trim()) fails.push(`${id}: missing ${l}`);
    if (m.ur && !URDU.test(m.ur) && !ONLY_DIGITS_SYMBOLS.test(m.ur)) fails.push(`${id}: Urdu is not in Urdu script: "${m.ur}"`);
    if (m.roman && URDU.test(m.roman)) fails.push(`${id}: Roman Urdu contains Urdu script`);
    if (m.en && URDU.test(m.en)) fails.push(`${id}: English contains Urdu script`);
    if (m.en && m.roman && m.ur && (placeholders(m.en) !== placeholders(m.roman) || placeholders(m.en) !== placeholders(m.ur))) {
      fails.push(`${id}: placeholders differ (${placeholders(m.en)} / ${placeholders(m.roman)} / ${placeholders(m.ur)})`);
    }
  }
}
for (const f of fails) console.log("  ✗", f);
console.log(`\nTranslations: ${count - new Set(fails.map((f) => f.split(":")[0])).size}/${count} strings complete in all 3 languages`);

// Phone numbers keep their digit order inside Urdu text: isolateNumbers wraps them in invisible LTR isolates.
const LRI = "⁦", PDI = "⁩";
const isoCases: [string, string][] = [
  ["فون 042 111 111 880 پر کریں", `فون ${LRI}042 111 111 880${PDI} پر کریں`],
  ["نمبر 0321•••••90 ہے", `نمبر ${LRI}0321•••••90${PDI} ہے`], // a number masked by community moderation
  ["0300 •••• 567", `${LRI}0300 •••• 567${PDI}`], // the masked number on the sign-in code screen
  ["+92 300 1234567", `${LRI}+92 300 1234567${PDI}`],
  ["021-34315377, 0334-3355377", `${LRI}021-34315377${PDI}, ${LRI}0334-3355377${PDI}`],
  ["Call 1122 now", "Call 1122 now"], // short numbers are left alone
  ["20 30 breaths", "20 30 breaths"],
  ["ریسکیو 1122 مفت ہے", "ریسکیو 1122 مفت ہے"],
];
let isoFails = 0;
for (const [input, want] of isoCases) {
  const got = isolateNumbers(input);
  if (got !== want) { isoFails++; console.log("  ✗ isolateNumbers", JSON.stringify(input), "→", JSON.stringify(got)); }
}
console.log(`Phone numbers kept in order in Urdu text: ${isoCases.length - isoFails}/${isoCases.length}`);

// Translations that get stuck repeating a word are rejected (seen in testing: "khaali khaali khaali…").
const src = "Hamza's TSH was 8.2 [1]. Show the report to his doctor soon. Next step: show the report to the doctor.";
const loop = "Hamza ka TSH 8.2 tha [1]. Report doctor ko dikhayein. " + "khaali ".repeat(80) + "Agla qadam: report doctor ko dikhayein.";
const good = "Hamza ka TSH 8.2 tha [1]. Report jald apne doctor ko dikhayein. Agla qadam: report doctor ko dikhayein.";
const repFails = [
  [checkTranslation(src, loop, "roman", 3) === "repeats itself", "a 'khaali khaali…' loop is rejected"],
  [checkTranslation(src, good, "roman", 3) === null, "a normal translation passes"],
  [!looksRepetitive("Give small feeds. Give them often. Give a little more each day and watch his weight closely."), "ordinary repeated words are fine"],
].filter(([ok]) => !ok);
for (const [, label] of repFails) console.log("  ✗", label);
console.log(`Stuck translations rejected: ${3 - repFails.length}/3`);

// Grouped citations: Gemini writes "[1, 4, 5]"; a translation may write them apart. Neither is a lost or invented
// source (2026-12-11: the fallback translation of an answer was rejected, and the parent got an error line).
const urSrc = "کمزور پٹھوں کی وجہ سے دودھ پینا مشکل ہو سکتا ہے [1, 4, 5]۔ چھ مہینے تک صرف ماں کا دودھ دیں [2]۔";
const citeFails = [
  [checkTranslation(urSrc, "Kamzor pathon ki wajah se doodh peena mushkil ho sakta hai [1, 4, 5]. Chhe mahine tak sirf maa ka doodh dein [2].", "roman", 5) === null, "grouped citations kept as they are"],
  [checkTranslation(urSrc, "Kamzor pathon ki wajah se doodh peena mushkil ho sakta hai [1][4][5]. Chhe mahine tak sirf maa ka doodh dein [2].", "roman", 5) === null, "grouped citations written apart"],
  [checkTranslation(urSrc, "Kamzor pathon ki wajah se doodh peena mushkil ho sakta hai [1]. Chhe mahine tak sirf maa ka doodh dein [2].", "roman", 5) === "lost a citation", "a dropped source is still caught"],
  [checkTranslation(urSrc, "Kamzor pathon ki wajah se doodh peena mushkil ho sakta hai [1, 4, 5, 7]. Chhe mahine tak sirf maa ka doodh dein [2].", "roman", 9) === "invented a citation", "an added source is still caught"],
].filter(([ok]) => !ok);
for (const [, label] of citeFails) console.log("  ✗", label);
console.log(`Grouped citations: ${4 - citeFails.length}/4`);
if (fails.length || isoFails || repFails.length || citeFails.length) process.exitCode = 1;
