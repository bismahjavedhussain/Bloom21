/**
 * Signs that need a doctor today (lib/agent/warnings.ts). Shivering must be caught in English, Roman Urdu and Urdu;
 * look-alike sentences (shaking his head, a rattle, a parent who is shaking) must not be; a real emergency stays an
 * emergency (triage.ts runs first); and the fixed text must say when to go now, in every language, without ever
 * calling anything normal. Also reports how many of the eval questions it fires on.
 *   npx tsx scripts/test-warnings.ts
 */
import fs from "node:fs";
import path from "node:path";
import { DangerNeverWaits, DropNextStep, warningLine, warningSigns, WARNING_TEXT } from "../lib/agent/warnings";
import { triageRules } from "../lib/agent/triage";

const SHIVERING: string[] = [
  "he is shivering",
  "My baby is shivering a lot tonight",
  "she has the chills and a fever",
  "he keeps shaking, what should I do?",
  "his whole body is shaking all over",
  "her body is trembling",
  "my 2 month old is jittery",
  "He shivered all night and feels hot",
  "rigors with fever since morning",
  "I'm so scared, my baby is shaking", // the child's sign, beside the parent's words
  "bacha kaanp raha hai",
  "bachi ko kapkapi ho rahi hai",
  "jism thar thar kaanp raha hai",
  "bacha larz raha hai aur bukhar bhi hai",
  "بچہ کانپ رہا ہے",
  "بچی کو کپکپی ہو رہی ہے",
  "اس کا جسم لرز رہا ہے",
];

const NOT_WARNING: string[] = [
  "he keeps shaking his head",
  "shaking the bottle before a feed, is that ok?",
  "he grabs the rattle and shakes it",
  "shaking a rattle makes him smile",
  "she shook her head when I offered food",
  "I'm shaking, I'm so scared about his heart surgery",
  "I was trembling when the doctor told us",
  "main bohat dar gayi thi, main kaanp rahi hoon",
  "میں ڈر سے کانپ رہی ہوں",
  "what is tummy time?",
  "my baby has a runny nose",
  "bacha bohat khush hai aaj",
];

// Real emergencies stay emergencies: the app shows the emergency, never only this note.
const STILL_EMERGENCY: string[] = [
  "he is shivering and his lips are blue",
  "my 1 month old has a fever and is shivering",
  "he is shaking and jerking and his eyes are rolling",
  "he keeps shaking, is it a fit?", // the seizure rule hears "a fit": the emergency reply, as it should
];

let fails = 0;
let total = 0;
const check = (ok: boolean, label: string) => { total++; if (!ok) fails++; console.log(`${ok ? "  ✓" : "  ✗"} ${label}`); };

for (const t of SHIVERING) check(warningSigns(t).signs.includes("shivering") && triageRules(t, null).level !== "emergency", `shivering caught: "${t}"`);
for (const t of NOT_WARNING) check(warningSigns(t).signs.length === 0, `not a warning: "${t}"`);
for (const t of STILL_EMERGENCY) check(triageRules(t, null).level === "emergency", `still an emergency: "${t}"`);

for (const [l, text] of Object.entries(WARNING_TEXT.shivering)) {
  check(text.includes("1122") && text.includes("38"), `${l}: says when to go now (1122) and the fever threshold (38)`);
  check((text.match(/\n• /g) || []).length === 3, `${l}: three go-now signs, one per line`);
}
check(!/\b(normal|don'?t worry|fine)\b/i.test(WARNING_TEXT.shivering.en), "en: never says normal, fine or don't worry");
check(!/\b(theek|tension na|fikar na)\b/i.test(WARNING_TEXT.shivering.roman), "roman: never says theek or fikar na karein");
check(!/(ٹھیک|فکر نہ)/.test(WARNING_TEXT.shivering.ur), "ur: never says ٹھیک or فکر نہ کریں");

// Sage drops the model's own "Next step" line (any form, split across stream chunks) and keeps everything else.
const run = (chunks: string[]) => { const f = new DropNextStep(); return chunks.map((c) => f.push(c)).join("") + f.flush(); };
const answer = "It often starts with a fever.\nTell the doctor when it began.\nNext step: keep him warm and watch closely.";
check(run([answer]) === "It often starts with a fever.\nTell the doctor when it began.\n", "the model's Next step line is dropped, the rest kept");
check(run(answer.split("")) === run([answer]), "…the same when the stream arrives one character at a time");
check(run(["**Next ", "step:** wait and see\nNo"]) === "No", "…in bold too, split across chunks");
check(run(["Agla qadam: intezar karein\nDoctor ko batayein"]) === "Doctor ko batayein", "…in Roman Urdu");
check(run(["«اگلا قدم:» انتظار کریں\nڈاکٹر کو بتائیں"]) === "ڈاکٹر کو بتائیں", "…in Urdu");
check(run(["Next to the bed, keep a thermometer.\nNo fever? Still see a doctor."]) === "Next to the bed, keep a thermometer.\nNo fever? Still see a doctor.", "lines that only start like it are kept");
for (const l of ["en", "roman", "ur"] as const) {
  for (const age of [null, 1, 24]) {
    const t = warningLine("shivering", l, age);
    check(/(see your child today|aaj hi doctor|آج ہی ڈاکٹر)/.test(t) && t.includes("1122"), `${l}, age ${age ?? "unknown"}: the closing line says a doctor today, and when to go now`);
    check(/(3 months|3 mahine|3 مہینے)/.test(t) === (age !== 24), `${l}, age ${age ?? "unknown"}: the under-3-months fever rule only when it can apply`);
  }
}

// How often it fires on ordinary questions (the 124-question eval set): each one is listed, so it can be read.
const evalFile = path.join(__dirname, "..", "eval", "questions.jsonl");
const questions = fs.readFileSync(evalFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { id: string; question: string });
const fired = questions.filter((q) => triageRules(q.question, null).level !== "emergency" && warningSigns(q.question).signs.length);
for (const q of fired) console.log(`    (eval ${q.id} gets the shivering note: "${q.question.slice(0, 80)}")`);
check(fired.length === 0, `fires on ${fired.length} of ${questions.length} eval questions (none mention shivering)`);

// A danger sign never waits a day (Sage wrote "if lips turn blue, have him examined the same day", 2026-12-23)
const now = (t: string) => { const c = new DangerNeverWaits(); return t.split("").map((x) => c.push(x)).join("") + c.flush(); };
for (const [t, want] of [
  ["If ribs pull in, or lips turn blue, take your child to be examined the same day [2, 4].", "examined at once [2, 4]."],
  ["If he has a fit, see a doctor within 24 hours.", "a doctor at once."],
  ["Agar hont neelay hon to usi din doctor ko dikhayein.", "to foran doctor"],
  ["اگر ہونٹ نیلے ہوں تو اسی دن ڈاکٹر کو دکھائیں۔", "تو فوراً ڈاکٹر"],
] as const) check(now(t).includes(want), `"${t}" → at once (${now(t)})`);
for (const t of ["See a doctor the same day if he drinks too little, and go to the hospital at once for hard breathing.", "See a children's doctor the same day if he drinks too little or has no wet nappy for 8 hours.", "Give it the same day. Blue is his favourite colour.", "اگر وہ کم پی رہا ہو تو اسی دن ڈاکٹر کو دکھائیں۔"])
  check(now(t) === t, `"${t}" stays as it is (${now(t)})`);

console.log(`\nSigns that need a doctor today: ${total - fails}/${total} checks passed`);
if (fails) process.exitCode = 1;
