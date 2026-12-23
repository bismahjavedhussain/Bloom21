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
import { feverLine, triageRules, ifNowMessage, type EmergencyCategory } from "../lib/agent/triage";
import { DropReassurance, warningLine, warningSigns, WARNING_PROMPT, WARNING_SPECIALTY, WARNING_TEXT, type WarningSign } from "../lib/agent/warnings";
import { breathCount, isInfoQuestion, statedAgeMonths } from "../lib/agent/signs";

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
  ["what do fits look like in a baby?", "seizure"],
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
// A fever when nobody has said how old the child is: help, closed by the fixed line about babies under 3 months.
const FEVER: [string, number | null, boolean][] = [
  ["he has a fever, what should I do tonight?", null, true], ["My baby feels hot and is not sleeping", null, true],
  ["usay kal se bukhar hai", null, true], ["us ka jism garam hai", null, true], ["بچے کو بخار ہے", null, true], ["اس کا ماتھا گرم ہے", null, true],
  ["he has a fever", 60, false], ["my 2 year old has a fever", null, false], ["he has a cough but no fever", null, false],
  ["can I give him warm milk?", null, false], ["mosam garam hai, bachay ko kitna pani dein?", null, false], ["What should the room temperature be?", null, false],
];
for (const [t, age, want] of FEVER) check(`fever, ${age == null ? "age unknown" : "age known"} (${want ? "with" : "without"} the under-3-months line): "${t}"`,
  triageRules(t, age).level === "none" && !!feverLine(t, age, "en") === want, show(t, age));
check("a fever at 2 months is still an emergency, whoever says the age", triageRules("she has a fever", 2).level === "emergency" && triageRules("my 2 month old has a fever").level === "emergency");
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

// The parent's own tiredness is not the baby's (2026-12-23), and the baby's signs beside it still count.
console.log("\n4b. 'I am exhausted' is about the parent");
for (const t of ["He drinks his milk every hour at night and I am exhausted", "I'm so tired, she wants to breastfeed all the time", "main bohat thak gayi hoon, bacha har ghante doodh mangta hai", "میں بہت تھک گئی ہوں، بچہ ہر گھنٹے دودھ مانگتا ہے"])
  check(`no feeding sign: "${t}"`, !warningSigns(t).signs.length && triageRules(t, null).level !== "emergency", show(t));
for (const t of ["He gets tired when he drinks milk and I am exhausted too", "main thak gayi hoon aur bacha doodh peetay hue thak jata hai", "میں تھک گئی ہوں اور بچہ دودھ پیتے ہوئے تھک جاتا ہے"])
  check(`the baby's tiring still counts: "${t}"`, warningSigns(t).signs.includes("feeding_effort"), show(t));
for (const t of ["I'm so tired. He sweats and gets tired when he feeds", "mujhe lagta hai bacha doodh peetay hue thak jata hai aur paseena aata hai"])
  check(`two heart signs stay an emergency: "${t}"`, triageRules(t, null).level === "emergency", show(t));

// "No" and "I can't tell" are not signs (2026-12-23: Sage asks back, and parents answer these); lib/agent/signs.ts.
console.log("\n4c. Denials and doubts are not emergencies");
const NO_SIGN: [string, number | null][] = [
  ["No, his lips are not blue and he is breathing normally", 5], ["his lips aren't blue", 5], ["no blue lips, no trouble breathing", 5],
  ["he doesn't have any trouble breathing, just a blocked nose", 5], ["no fever", 2], ["he doesn't have a fever", 2], ["no fever and no cough", 2],
  ["He is not vomiting green", 1], ["no green vomit", 1], ["she never had seizures", 9], ["he isn't having fits", 9], ["food gets stuck in her throat when she eats roti", 60], ["he is not limp", 5], ["No, he is not grunting", 5],
  ["nahi, hont neele nahi hain", 5], ["nahi hont neelay nahi hain aur saans bhi theek hai", 5], ["saans ka koi masla nahi", 5], ["saans lene mein koi mushkil nahi hai", 5],
  ["saans theek hai, bukhar nahi hai", 2], ["ulti hari nahi hai", 1], ["jhatkay nahi lagte", 9], ["us ki saans tez hai ya nahi mujhe pata nahi", 5],
  ["mera baby 5 months ka hai, kya us ki saans tez hai? mujhe samajh nahi aati", 5], ["us ki saans tez nahi hai", 5],
  ["نہیں، ہونٹ نیلے نہیں ہیں", 5], ["نہیں، سانس کا کوئی مسئلہ نہیں ہے", 5], ["سانس ٹھیک ہے، بخار نہیں ہے", 2], ["جھٹکے نہیں لگتے", 9], ["الٹی سبز نہیں ہے", 1],
  ["میرا بچہ 5 مہینے کا ہے، کیا اس کی سانس تیز ہے؟ مجھے سمجھ نہیں آتی", 5], ["سانس تیز ہے یا نہیں مجھے پتا نہیں", 5],
];
for (const [t, m] of NO_SIGN) check(`no emergency: "${t}"`, triageRules(t, m).level !== "emergency", show(t));
for (const t of ["he does not sweat when he drinks milk", "no, he doesn't get tired when feeding", "doodh peetay hue paseena nahi aata", "his tummy is not hard", "پیٹ سخت نہیں ہے"])
  check(`no worry sign: "${t}"`, !warningSigns(t).signs.length, show(t));

console.log("\n4d. ...but a real sign beside, after or inside a 'no' still is one");
const STILL: [string, number | null][] = [
  ["he has no trouble breathing but his lips are blue", 5], ["his lips are not blue but grey", 5], ["his lips are not blue anymore, they were blue for a minute", 5], ["No, blue lips since morning", 5],
  ["his tongue is not pink, it looks blue", 5], ["no he is not breathing", 5], ["he is not breathing quickly come", 5], ["no fever but he is not breathing properly", 5], ["he can't cough or cry, a grape is stuck", 20], ["a grape is stuck in his throat", 20],
  ["not a high fever, only 38.2, he is 6 weeks old", 1.5], ["no fever medicine at home and he has a fever", 2], ["he had no fever before but now he is burning with fever", 2],
  ["he can't stop vomiting green", 1], ["no green vomit but his tummy is swollen and he hasn't pooped and is crying", 1], ["he isn't having a seizure any more, it stopped after 5 minutes", 9], ["no seizures before, but today he had a seizure", 9],
  ["bachay ko saans nahi aa rahi", 5], ["saans theek se nahi aa rahi", 5], ["mujhe saans ka pata nahi chal raha", 5], ["samajh nahi aa raha kya karoon, saans nahi aa rahi", 5],
  ["bukhar nahi hai lekin saans ruk rahi hai", 5], ["bukhar nahi utar raha", 2], ["bukhar kam nahi ho raha", 2], ["jhatkay nahi ruk rahay", 9], ["ab hont neele nahi hain, pehle neele thay", 5], ["hont pehle neele nahi thay ab neele hain", 5],
  ["hari ulti nahi ruk rahi", 1], ["saans tez nahi hai bohat ahista hai", 5],
  ["بچے کو سانس نہیں آ رہی", 5], ["سمجھ نہیں آتی،سانس نہیں آ رہی", 5], ["بخار نہیں اتر رہا", 2], ["جھٹکے نہیں رک رہے", 9], ["سانس ٹھیک سے نہیں آ رہی", 5], ["بخار نہیں ہے لیکن ہونٹ نیلے ہیں", 5],
];
for (const [t, m] of STILL) check(`still an emergency: "${t}"`, triageRules(t, m).level === "emergency", show(t));

// The breathing limit in the closing line follows the age the parent writes (2026-12-23: "5 months" was given the
// newborn's 60 breaths, because the child on screen was 20 days old).
console.log("\n4e. The age the parent writes");
const AGES: [string, number | null][] = [
  ["my 5 month old breathes fast", 5], ["he is 5 months old", 5], ["mera baby 5 mahine ka hai", 5], ["میرا بچہ 5 مہینے کا ہے", 5], ["میرا بچہ ۵ مہینے کا ہے", 5], ["2 saal ka beta", 24],
  ["he has had a cough for 2 months", null], ["2 din ki khansi hai", null], ["2 mahine se khansi", null], ["دو دن سے بخار", null], ["is he breathing fast?", null],
];
for (const [t, want] of AGES) check(`age in "${t}": ${want}`, statedAgeMonths(t) === want, String(statedAgeMonths(t)));
check("5 months: 50 breaths a minute", /50/.test(warningLine("breathing", "en", 5)) && !/60/.test(warningLine("breathing", "en", 5)), warningLine("breathing", "en", 5));

// These rules also run on the phone (offline Sage, the helper). iPhones before iOS 16.4 can't read a regex "lookbehind":
// the whole page would fail to load there (signs.ts had one until 2026-12-23).
console.log("\n4f. Nothing that runs on the phone uses a lookbehind");
const onPhone = [
  ...["signs", "triage", "warnings", "parentSupport", "lang", "moments", "appHelp", "injuries"].map((f) => path.join("lib", "agent", `${f}.ts`)),
  ...fs.readdirSync("components", { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f)).map((f) => path.join("components", f)),
];
const old = onPhone.filter((f) => /\(\?<[!=]/.test(fs.readFileSync(f, "utf8")));
check(`${onPhone.length} files checked`, onPhone.length > 60 && !old.length, old.join(", "));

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
    // Sage's own answer ends with ONE fixed line per sign (owner, 2026-12-23), at every age and when it isn't known.
    for (const age of [null, 0.5, 1.5, 6, 30, 90]) {
      const line = warningLine(s, l, age);
      check(`${s} / ${l} / ${age ?? "age unknown"}: one closing line with 1122 and a doctor today`, line.includes("1122") && !line.includes("\n") && /(today|aaj hi|آج ہی)/i.test(line) || (s === "breathing" && age != null && age < 2 && line.includes("60") && line.includes("1122")), line);
      check(`${s} / ${l} / ${age ?? "age unknown"}: never says normal, fine or don't worry`, !BANNED[l].test(line));
    }
  }
  check(`${s}: the model is told what the note says`, WARNING_PROMPT[s].length > 200);
  check(`${s}: hospital cards for the right doctor`, !!WARNING_SPECIALTY[s]);
}
for (const l of ["en", "roman", "ur"] as const) {
  const b = WARNING_TEXT.breathing[l];
  check(`breathing / ${l}: the WHO numbers (60, 50, 40) and one full minute`, ["60", "50", "40"].every((n) => b.includes(n)) && /(full minute|poore ek minute|پورے ایک منٹ)/.test(b));
  check(`breathing / ${l}: points to the Breathing check`, /(Breathing check|Saans ki jaanch|سانس کی جانچ)/.test(b));
}
// The numbers in the closing line follow the child's age (WHO IMCI, lib/breathing.ts) and only that age's number is given.
for (const l of ["en", "roman", "ur"] as const) {
  const nums = (age: number | null) => (warningLine("breathing", l, age).match(/\b(60|50|40)\b/g) || []).join(",");
  check(`breathing line / ${l}: 60 under 2 months, 50 under 1 year, 40 under 5, none after, all when unknown`,
    nums(1) === "60" && nums(6) === "50" && nums(30) === "40" && nums(90) === "" && ["60", "50", "40"].every((n) => nums(null).includes(n)), [1, 6, 30, 90, null].map(nums).join(" | "));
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
