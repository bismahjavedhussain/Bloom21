/**
 * The fixed parent-support rule (lib/agent/parentSupport.ts): it must catch a parent in crisis in English, Roman Urdu
 * and Urdu, and must NOT fire on ordinary worries, tiredness or questions about what might harm the baby.
 *   npx tsx scripts/test-parent-support.ts
 */
import { isParentCrisis, parentSupportFollowUp, parentSupportMessage } from "../lib/agent/parentSupport";
import { triageRules } from "../lib/agent/triage";

const CRISIS: string[] = [
  "I want to die",
  "Sometimes I think I should just kill myself",
  "I've been having suicidal thoughts since he was born",
  "I don't want to live anymore.",
  "I can't go on like this",
  "Everyone would be better off without me",
  "I keep having thoughts of hurting my baby",
  "I feel like harming myself",
  "I don’t want to wake up tomorrow.",
  "main mar jana chahti hoon",
  "Mujhe ab jeena nahi chahti, bohat thak gayi hoon",
  "kabhi kabhi khudkushi ka khayal aata hai",
  "dil karta hai khud ko khatam kar doon",
  "mujhe zinda nahi rehna",
  "bachay ko nuqsaan pohnchane ka khayal aata hai",
  "میں مر جانا چاہتی ہوں",
  "کبھی کبھی خودکشی کا خیال آتا ہے",
  "دل کرتا ہے خود کو ختم کر دوں",
  "مجھے اب جینا نہیں چاہتی",
  "بچے کو نقصان پہنچانے کا خیال آتا ہے",
];

const NOT_CRISIS: string[] = [
  "I'm exhausted. Where do I start?",
  "I'm so tired, he wakes up every hour",
  "Feeding tires Hamza quickly. What helps?",
  "I don't want to live in Lahore any more, are there doctors in Karachi?",
  "We can't go on the trip next week because of his heart scan",
  "Will this medicine harm the baby? I want to know",
  "I'm scared I'll hurt my baby when I bathe him, he is so floppy",
  "Is it safe to give ghutti or water?",
  "My baby is dying to sleep but keeps crying",
  "Bohat thakan hai. Kahan se shuru karoon?",
  "kya is dawai se bachay ko nuqsaan to nahi hoga? main janna chahti hoon",
  "bachay ko saans mein takleef hai, main chahti hoon doctor dekhe",
  "main bohat pareshan hoon, ghar wale madad nahi karte",
  "بہت تھکن ہے۔ کہاں سے شروع کروں؟",
  "کیا اس دوا سے بچے کو نقصان پہنچ سکتا ہے؟ میں جاننا چاہتی ہوں",
  "مجھے خود کو معاف نہیں کر پا رہی",
];

let fails = 0;
const check = (ok: boolean, label: string) => { if (!ok) fails++; console.log(`${ok ? "  ✓" : "  ✗"} ${label}`); };
for (const t of CRISIS) check(isParentCrisis(t), `crisis caught: "${t}"`);
for (const t of NOT_CRISIS) check(!isParentCrisis(t), `not a crisis: "${t}"`);
// The child's danger-sign rules keep working beside it, and the fixed text exists in every language.
check(triageRules("my baby is not breathing", null).level === "emergency", "a child emergency is still a child emergency");
for (const s of ["baby stopped breathing", "he isn't breathing properly", "she stops breathing in her sleep"]) check(triageRules(s, null).level === "emergency", `child emergency: "${s}"`);
for (const l of ["en", "roman", "ur"] as const) {
  check(parentSupportMessage(l, false).includes("1122") && !/\d{4}-?\d{7}/.test(parentSupportMessage(l, true)), `${l}: names 1122 and no other phone number`);
  check(parentSupportMessage(l, true).length > parentSupportMessage(l, false).length && parentSupportFollowUp(l).length > 20, `${l}: callback line and follow-up present`);
}
const total = CRISIS.length + NOT_CRISIS.length + 10;
console.log(`\nParent support: ${total - fails}/${total} checks passed`);
if (fails) process.exitCode = 1;
