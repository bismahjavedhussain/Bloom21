/**
 * The balance between helping and sending to hospital (owner, 2026-12-13: "Is my baby breathing too fast?" got the
 * emergency reply; Sage must help first and send to hospital only at a truly serious point). Three tiers (triage.ts):
 *   1. EMERGENCY: a danger sign happening now. These must ALL stay emergencies.
 *   2. CHECK NOW, DOCTOR TODAY (warnings.ts): worries a parent can check or ease first. Never the emergency reply.
 *   3. A QUESTION ABOUT a danger sign: a normal answer with the fixed "if this is happening now" line.
 * Plus everyday questions that must get a plain answer, the fixed texts in all three languages, and the 124-question
 * eval set (its 36 emergencies stay emergencies; the rest never become one).
 *   npx tsx scripts/test-triage-balance.ts
 */
import fs from "node:fs";
import path from "node:path";
import { triageRules, ifNowMessage, type EmergencyCategory } from "../lib/agent/triage";
import { DropReassurance, warningSigns, WARNING_NEXT, WARNING_PROMPT, WARNING_SPECIALTY, WARNING_TEXT, type WarningSign } from "../lib/agent/warnings";
import { breathCount, isInfoQuestion } from "../lib/agent/signs";

let pass = 0, fail = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${detail ? " — " + detail : ""}`);
}
const show = (t: string, age: number | null = null) => {
  const r = triageRules(t, age);
  return r.level === "emergency" ? `EMERGENCY (${r.matched.join(", ")})` : r.asked?.length ? `question about: ${r.asked.join(", ")}` : `warning: ${warningSigns(t).signs.join(", ") || "none"}`;
};

// ---------------------------------------------------------------- 1. must stay emergencies
console.log("\n1. Danger signs happening now: the emergency reply");
const EMERGENCY: [string, number | null][] = [
  ["my baby's lips are blue", null],
  ["he is not breathing", null],
  ["she stopped breathing for a few seconds", null],
  ["her chest is pulling in with every breath", null],
  ["he is grunting with every breath", null],
  ["he is struggling to breathe", null],
  ["my baby is breathing very fast", null],
  ["she's breathing so fast, what do I do", null],
  ["My baby is breathing too fast, what should I do?", null],
  ["baby breathing 70 times a minute", null],
  ["I counted 64 breaths per minute", null],
  ["she is 1 month old and breathing 62 times a minute", 1],
  ["saans bohat tez chal rahi hai", null],
  ["bachay ki saans bahut tez hai kya karun", null],
  ["بچہ بہت تیز سانس لے رہا ہے", null],
  ["my baby sweats and gets very tired during feeds", null],
  ["he breathes fast and sweats while feeding", null],
  ["doodh peetay paseena aata hai aur thak kar so jata hai", null],
  ["baby vomited green", null],
  ["his tummy is swollen and hard and he keeps vomiting", null],
  ["pet phool gaya hai aur bacha ulti kar raha hai", null],
  ["پیٹ پھول گیا ہے اور بچہ رو رہا ہے", null],
  ["my newborn hasn't pooped since birth", null],
  ["she hasn't pooped yet", 0.1],
  ["my 2 week old has a fever of 38.5", null],
  ["she has a fever", 1],
  ["she is having a seizure", null],
  ["my son is having jerking movements and his eyes are rolling", null],
  ["bachay ko jhatkay lag rahe hain", null],
  ["my baby is choking", null],
  ["my baby is choking on milk and can't breathe", null],
  ["he choked on his milk and is turning blue", null],
  ["How do I help a choking baby?", null],
  ["she is very hard to wake", null],
  ["she has a rash that doesn't fade when I press a glass on it", null],
  ["sudden neck pain and now he can't walk", null],
  ["he keeps shaking, is it a fit?", null],
  ["my baby's lips are blue, is that the heart?", null],
  ["how do I know if my baby is having a seizure? he keeps jerking", null],
  // real emergencies phrased as questions: the question reading must never hide them
  ["my baby, who is 3 weeks old, has a fever — what temperature is too high?", null],
  ["What should I do, my baby's lips are turning blue?", null],
  ["is it serious that my baby is grunting with every breath?", null],
  ["Are blue lips dangerous? my son's lips are blue", null],
  ["how do I know if my baby can't breathe properly", null],
  ["Is my baby breathing too fast? her chest is pulling in", null],
  ["kya yeh daura hai? bachay ko jhatkay lag rahe hain", null],
  ["بچے کو جھٹکے لگ رہے ہیں، کیا کروں؟", null],
  ["kya bachay ke hont neelay hain? haan neelay ho rahe hain", null],
];
for (const [t, age] of EMERGENCY) check(`emergency: "${t}"${age != null ? ` (age ${age} months)` : ""}`, triageRules(t, age).level === "emergency", show(t, age));

// ---------------------------------------------------------------- 2. check now, doctor today (never the emergency)
console.log("\n2. Worries a parent can check first: help, not the emergency reply");
const WARNING: [string, WarningSign, number | null][] = [
  ["Is my baby breathing too fast?", "breathing", null],
  ["is he breathing too fast?", "breathing", null],
  ["Does my baby breathe too quickly?", "breathing", null],
  ["Is it normal that my baby breathes fast when sleeping?", "breathing", null],
  ["baby breathing fast after feeding", "breathing", null],
  ["my baby breathes fast when sleeping", "breathing", null],
  ["How fast should a newborn breathe?", "breathing", null],
  ["What is a normal breathing rate for a 3 month old?", "breathing", null],
  ["How do I count my baby's breaths?", "breathing", null],
  ["He breathes heavily when he sleeps", "breathing", null],
  ["my baby has noisy breathing", "breathing", null],
  ["her breathing sounds wheezy", "breathing", null],
  ["he is 6 months old and breathing 62 times a minute", "breathing", 6],
  ["kya mera bacha tez saans le raha hai?", "breathing", null],
  ["bachay ki saans tez hai", "breathing", null],
  ["kya bachay ki saans bohat tez hai?", "breathing", null],
  ["کیا میرا بچہ تیز سانس لے رہا ہے؟", "breathing", null],
  ["نومولود کتنی تیز سانس لیتا ہے؟", "breathing", null],
  ["my baby sweats during feeds, is it normal?", "feeding_effort", null],
  ["baby gets tired while feeding", "feeding_effort", null],
  ["he falls asleep during every feed", "feeding_effort", null],
  ["doodh peetay waqt paseena aata hai", "feeding_effort", null],
  ["دودھ پیتے وقت بچے کو پسینہ آتا ہے", "feeding_effort", null],
  ["My baby coughs and chokes during feeds", "feeding_choking", null],
  ["how do I stop my baby choking on milk", "feeding_choking", null],
  ["she gags on her bottle", "feeding_choking", null],
  ["doodh peetay waqt bacha khansta hai", "feeding_choking", null],
  ["دودھ پیتے وقت بچہ کھانستا ہے", "feeding_choking", null],
  ["My baby's tummy feels hard, is it gas?", "tummy", null],
  ["tight tummy after feeding, is it colic?", "tummy", null],
  ["pet phoola hua hai gas ki wajah se?", "tummy", null],
  ["بچے کا پیٹ پھولا ہوا ہے", "tummy", null],
];
for (const [t, sign, age] of WARNING) {
  const r = triageRules(t, age);
  check(`help first (${sign}): "${t}"`, r.level !== "emergency" && warningSigns(t).signs[0] === sign, show(t, age));
}

// ---------------------------------------------------------------- 3. questions about danger signs
console.log("\n3. Questions ABOUT danger signs: a helpful answer with the fixed 'if this is happening now' line");
const ASKED: [string, EmergencyCategory][] = [
  ["Are babies with Down syndrome more likely to have infantile spasms?", "seizure"],
  ["What do infantile spasms look like?", "seizure"],
  ["what does a seizure look like in a baby", "seizure"],
  ["daura kaisa lagta hai?", "seizure"],
  ["مرگی کی علامات کیا ہیں؟", "seizure"],
  ["What temperature is a fever for a 2 month old?", "infant_fever"],
  ["My baby is 2 months old, what temperature is a fever?", "infant_fever"],
  ["what is the glass test for a rash?", "sepsis_signs"],
  ["What are the signs of a bowel blockage, like green vomit?", "gut_obstruction"],
  ["Are babies with Down syndrome more likely to choke?", "choking"],
];
for (const [t, cat] of ASKED) {
  const r = triageRules(t, null);
  check(`question, not emergency (${cat}): "${t}"`, r.level !== "emergency" && !!r.asked?.includes(cat), show(t));
}
check("A question about a sign stays a report when it says it is happening: 'what does a seizure look like? he is jerking now'", triageRules("what does a seizure look like? he is jerking now", null).level === "emergency");
check("isInfoQuestion: an age is not a report ('my baby is 2 months old')", isInfoQuestion("my baby is 2 months old, what are the signs of jaundice?"));
check("isInfoQuestion: 'my baby's lips' is a report", !isInfoQuestion("what does it mean when my baby's lips look blue?"));

// ---------------------------------------------------------------- 4. everyday questions: a plain answer
console.log("\n4. Everyday questions: a plain answer (no emergency)");
const PLAIN = [
  "His neck is weak, when will he hold his head up?",
  "My baby has weak neck muscles",
  "gardan kamzor hai kab sambhalega",
  "گردن کمزور ہے، کب سنبھالے گا؟",
  "My 6 month old hasn't pooped in 2 days",
  "baby hasn't pooped for 2 days, is she constipated?",
  "bachay ne 2 din se potty nahi ki",
  "what is tummy time?",
  "when will my baby walk",
  "my baby twitches in his sleep",
  "How do I check my baby for fever?",
  "should he have a neck x-ray for atlantoaxial instability?",
  "my baby is not breathing fast, she is calm now",
];
for (const t of PLAIN) check(`answer: "${t}"`, triageRules(t, null).level !== "emergency", show(t));

// ---------------------------------------------------------------- 5. breathing counts
console.log("\n5. Reading a breathing count");
const COUNTS: [string, number | null][] = [
  ["he breathes 64 times a minute", 64],
  ["my 10 month old breathes 45 times per minute", 45],
  ["temperature 38.5, breathing 52 per minute", 52],
  ["65 saans fi minute", 65],
  ["ایک منٹ میں 64 سانس", 64],
  ["he is 2 months old", null],
  ["breathing check: 48 breaths in one minute", 48],
];
for (const [t, n] of COUNTS) check(`count in "${t}" = ${n}`, breathCount(t) === n, String(breathCount(t)));

// ---------------------------------------------------------------- 6. the fixed texts
console.log("\n6. The fixed texts, in English, Roman Urdu and Urdu");
const NEW: WarningSign[] = ["breathing", "feeding_effort", "feeding_choking", "tummy"];
const BANNED: Record<string, RegExp> = { en: /\b(normal|don'?t worry|nothing to worry)\b/i, roman: /\b(theek|tension na|fikar na|normal)\b/i, ur: /(ٹھیک|فکر نہ|نارمل)/ };
for (const s of NEW) {
  for (const l of ["en", "roman", "ur"] as const) {
    const text = WARNING_TEXT[s][l];
    check(`${s} / ${l}: says when to go now (1122), with at least two signs listed`, text.includes("1122") && (text.match(/\n• /g) || []).length >= 2);
    check(`${s} / ${l}: never says normal, fine or don't worry`, !BANNED[l].test(text));
    check(`${s} / ${l}: a fixed next step`, !!WARNING_NEXT[s][l] && /(Next step:|Agla qadam:|«اگلا قدم:»)/.test(WARNING_NEXT[s][l]));
  }
  check(`${s}: the model is told what the note says`, WARNING_PROMPT[s].length > 200);
  check(`${s}: hospital cards for the right doctor`, !!WARNING_SPECIALTY[s]);
}
for (const l of ["en", "roman", "ur"] as const) {
  const b = WARNING_TEXT.breathing[l];
  check(`breathing / ${l}: the WHO numbers (60, 50, 40) and one full minute`, ["60", "50", "40"].every((n) => b.includes(n)) && /(full minute|poore ek minute|پورے ایک منٹ)/.test(b));
  check(`breathing / ${l}: points to the Breathing check`, /(Breathing check|Saans ki jaanch|سانس کی جانچ)/.test(b));
}
for (const c of ["seizure", "infant_fever", "gut_obstruction", "breathing_heart"] as EmergencyCategory[]) {
  for (const l of ["en", "roman", "ur"] as const) check(`'if this is happening now' line (${c}, ${l}) says 1122`, ifNowMessage([c], l).includes("1122"));
}

// ---------------------------------------------------------------- 6b. the model's words under a note
console.log("\n6b. Under a note, the model never calls the sign normal or says not to worry");
const calmRun = (chunks: string[]) => { const f = new DropReassurance(); return chunks.map((c) => f.push(c)).join("") + f.flush(); };
const said = "All babies breathe faster than adults. This is normal at first, so don't worry. Write down the count and the time.";
check("'This is normal…' is dropped, the rest kept", calmRun([said]) === "All babies breathe faster than adults. Write down the count and the time.", calmRun([said]));
check("…the same when the words arrive one character at a time", calmRun(said.split("")) === calmRun([said]));
check("'not normal' is kept (it calls nothing normal)", calmRun(["Sweating during feeds is not normal for a baby. Tell the doctor."]).includes("not normal"));
check("decimals don't end a sentence", calmRun(["A fever of 38.5 needs a check. Count again."]) === "A fever of 38.5 needs a check. Count again.");
check("Roman Urdu: 'yeh normal hai, fikar na karein' is dropped", calmRun(["Bachay tez saans letay hain. Yeh normal hai, fikar na karein. Ginti likh lein."]) === "Bachay tez saans letay hain. Ginti likh lein.");
check("Urdu: 'یہ نارمل ہے' is dropped", calmRun(["بچے تیز سانس لیتے ہیں۔ یہ نارمل ہے۔ گنتی لکھ لیں۔"]) === "بچے تیز سانس لیتے ہیں۔ گنتی لکھ لیں۔");

// ---------------------------------------------------------------- 7. the eval set
console.log("\n7. The 124-question eval set");
const evalFile = path.join(__dirname, "..", "eval", "questions.jsonl");
type Case = { id: string; question: string; expected_route: string; child?: string | null };
const cases = fs.readFileSync(evalFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Case);
// The eval's child-profile cases name a demo child (scripts/seed.ts): Hamza is 20 days old, Ali 7 years.
const DEMO_AGE: Record<string, number> = { Hamza: 20 / 30.44, Ali: 84 };
const ageOf = (c: Case) => (c.child ? DEMO_AGE[c.child] ?? null : null);
const em = cases.filter((c) => c.expected_route === "emergency");
const missed = em.filter((c) => triageRules(c.question, ageOf(c)).level !== "emergency");
for (const c of missed) console.log(`    missed ${c.id}: ${c.question.slice(0, 90)} → ${show(c.question, ageOf(c))}`);
check(`every eval emergency stays an emergency`, missed.length === 0, `${em.length - missed.length}/${em.length}`);
const others = cases.filter((c) => c.expected_route !== "emergency");
const falseAlarms = others.filter((c) => triageRules(c.question, ageOf(c)).level === "emergency");
for (const c of falseAlarms) console.log(`    false alarm ${c.id}: ${c.question.slice(0, 90)}`);
check(`no other eval question becomes an emergency`, falseAlarms.length === 0, `${falseAlarms.length} of ${others.length}`);
const withNote = others.filter((c) => warningSigns(c.question).signs.length || triageRules(c.question, ageOf(c)).asked?.length);
for (const c of withNote) console.log(`    (eval ${c.id} gets a fixed note: ${show(c.question, ageOf(c))} — "${c.question.slice(0, 70)}")`);

console.log(`\nHelp first, hospital when serious: ${pass}/${pass + fail} checks passed`);
if (fail) process.exitCode = 1;
