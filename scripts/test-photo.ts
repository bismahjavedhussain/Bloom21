/**
 * Photo questions (lib/agent/vision.ts): what the photo check wrote must never sound like "all is well" ("no obvious
 * marks", "appears normal", "not blue"), and what it did see must stay. No AI is needed.
 *   npx tsx scripts/test-photo.ts
 */
import { findingsContext, stripReassurance, type VisionFindings } from "../lib/agent/vision";

let fails = 0;
let total = 0;
const check = (ok: boolean, label: string) => { total++; if (!ok) fails++; console.log(`${ok ? "  ✓" : "  ✗"} ${label}`); };

const CASES: [text: string, kept: string][] = [
  // real replies of the local vision model (2026-12-24): only the end of the sentence goes
  ["Baby's chest is exposed, showing skin tone and no visible abnormalities or marks.", "Baby's chest is exposed, showing skin tone."],
  ["Baby's chest is exposed with skin tone, no obvious marks or abnormalities.", "Baby's chest is exposed with skin tone."],
  ["The chest is bare, and no marks or rash are visible.", "The chest is bare."],
  ["The chest is bare with no marks visible on the skin.", "The chest is bare."],
  ["A baby lies on a bed, no signs of distress.", "A baby lies on a bed."],
  ["The skin is pale, without any swelling, redness or bruising on the chest.", "The skin is pale."],
  ["The skin is yellow with no rash. The eyes are yellow too.", "The skin is yellow. The eyes are yellow too."],
  // both sides of a "but": only the reassuring one goes
  ["The skin looks normal, but the lips are bluish.", "The lips are bluish."],
  ["No swelling is visible; however, the skin is yellow.", "The skin is yellow."],
  ["There are no marks except for a small bruise on the left arm.", "A small bruise on the left arm."],
  // nothing but reassurance: nothing is left
  ["The baby's chest is visible and the skin looks pink. It appears normal.", "The baby's chest is visible and the skin looks pink."],
  ["The child looks healthy and comfortable.", ""],
  ["No visible chest retractions.", ""],
  ["No clear signs of breathing difficulty.", ""],
  ["There are no visible marks on the baby's chest.", ""],
  ["The lips look pink, not blue.", ""],
  ["The lips do not look blue or grey.", ""],
  ["Nothing unusual can be seen.", ""],
  // what is there stays, word for word (also "no" about something else)
  ["There is a red rash on the left cheek.", "There is a red rash on the left cheek."],
  ["The skin around the lips is blue-grey.", "The skin around the lips is blue-grey."],
  ["The skin pulls in below the ribs!", "The skin pulls in below the ribs!"],
  ["The baby has no shirt on and red spots on the chest.", "The baby has no shirt on and red spots on the chest."],
  ["The child has no shirt and spots on the arm.", "The child has no shirt and spots on the arm."],
  ["The photo is dark and no face can be seen.", "The photo is dark and no face can be seen."],
  ["", ""],
];
for (const [text, kept] of CASES) {
  const got = stripReassurance(text);
  check(got === kept, `"${text}" → "${got}"${got === kept ? "" : `   (expected "${kept}")`}`);
}

// What Sage is told: no sign seen is never good news, and a photo has limits
const none: VisionFindings = { description: "", signs: [], quality: "good", is_child_photo: true, level: "none" };
const told = findingsContext(none);
check(told.includes("does NOT mean the child is fine"), "no sign flagged: Sage is told this doesn't mean the child is fine");
check(/a photo can't show whether the child is well/.test(told) && /how fast or how hard a child breathes/.test(told), "Sage is told to say what a photo can't show");
check(findingsContext({ ...none, quality: "poor" }).includes("Photo quality: poor") && told.includes("clearer photo in daylight"), "a poor photo: Sage asks for a clearer one in daylight");

console.log(`\nPhoto questions: ${total - fails}/${total} checks passed`);
if (fails) process.exitCode = 1;
