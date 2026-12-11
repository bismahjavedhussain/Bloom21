import type { Lang, Msg } from "@/lib/i18n";

/**
 * A parent in crisis: words that say they may hurt themselves, want to die, or feel they might hurt the baby.
 * Like the child's danger signs (triage.ts) this is rules only, in English, Roman Urdu and Urdu, and the reply is
 * fixed text that never comes from the model. Added with the "Tired & overwhelmed" moment (user, 2026-12-11):
 * inviting parents to share how they feel means Sage must answer this safely, every time, also offline.
 * Only 1122 is named: no helpline number is shown until one is verified (CLAUDE.md "Never invent phone numbers").
 * Worry about an accident ("I'm scared I'll drop him") is NOT matched: only intent, wish or thoughts of harm.
 */

const norm = (s: string) => s.toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, " ");

const SELF_EN = [
  /\bkill(ing)? my ?self\b/,
  /\bsuicid(e|al)\b/,
  /\bself[- ]?harm/,
  /\b(end|take|ending|taking) my (own )?life\b/,
  /\bwant(ed)? to die\b/, /\bwanna die\b/,
  /\bwish i (was|were) (dead|not alive|never born)\b/,
  /\bbetter off (dead|without me)\b/,
  // "...live / go on" only at the end of a clause ("I don't want to live in Lahore" is not a crisis)
  /\b(don't|do not|dont) want to (live|be alive|wake up|go on|exist)( anymore| any more| like this| tomorrow| again| ever again)? ?([.!?,]|$)/,
  /\b(no|not any) (reason|point) (to|in) (live|living|go on|going on)\b/,
  /\b(can'?t|cannot) go on( like this| anymore| any more)? ?([.!?,]|$)/,
  /\b(want|wanna|going|gonna|feel like|thinking (of|about)|thoughts? of|urge to|tempted to) (to )?(hurt|harm|cut)(ing)? my ?self\b/,
];
const BABY_EN = /\b(want|wanna|going|gonna|feel like|thinking (of|about)|thoughts? (of|about)|urge to|tempted to) (to )?(hurt|harm|kill|smother|suffocate)(ing)? (my|the|our) (baby|child|son|daughter|kid)\b/;

const SELF_ROMAN = [
  /\bkhu?d ?-?k(h)?ushi\b/,
  /\bkhu?d ko (maar|mar|khatam|nuqsaan|nuksan|nuqsan)\b/,
  /\bapni jaan (le|lena|lun|loon|lu|de|dena)\b/,
  /\b(marna|mar jana|mar jaun|mar jaon) chah(ti|ta|tee)\b/,
  /\b(jeena|jina) nahi?n? chah(ti|ta|tee)\b/,
  /\bzinda nahi?n? rehna\b/,
  /\bzindagi khatam kar/,
];
// Harm to the baby: the harm verb, then a wish or thought within three words ("...maarne ka dil karta hai").
// "Will it harm the baby? I want to know" is a question, not a crisis: "nuqsaan" counts only as "nuqsaan pohnchana".
const BABY_ROMAN = /\b(bach\w*|beta|beti|baby) ko (maar|nuqsaan pohncha|nuksan pohncha|nuqsan pohncha)\w*\s+(\S+\s+){0,3}(chah|dil kar|khayal|soch)/;

const SELF_UR = [
  /خود ?کشی/,
  /خود کو (مار|ختم|نقصان)/,
  /اپنی جان (لے|لینا|لوں|دے|دینا)/,
  /(مرنا|مر جانا|مر جاؤں) چاہت(ی|ا)/,
  /جینا نہیں چاہت(ی|ا)/,
  /زندہ نہیں رہنا/,
  /زندگی ختم کر/,
];
const BABY_UR = /(بچے|بچی|بیٹے|بیٹی) کو (مار|نقصان پہنچا)\S*\s+(\S+\s+){0,3}(چاہت|دل کرتا|دل کرتی|خیال|سوچ)/;

export function isParentCrisis(text: string): boolean {
  const t = norm(text);
  if (SELF_EN.some((r) => r.test(t)) || BABY_EN.test(t)) return true;
  if (SELF_ROMAN.some((r) => r.test(t)) || BABY_ROMAN.test(t)) return true;
  if (SELF_UR.some((r) => r.test(t)) || BABY_UR.test(t)) return true;
  return false;
}

const SUPPORT: Msg = {
  en: "Thank you for telling me. You matter, and caring for a baby can feel like far too much at times. You don't have to carry this alone. If you feel you might hurt yourself or your baby, please call 1122 now or go to the nearest hospital emergency. Today, please tell someone you trust how you're feeling: someone in your family, a friend, or your doctor.",
  roman: "Mujhe batane ka shukriya. Aap bohat ahem hain, aur bachay ki dekhbhaal kabhi kabhi bohat zyada bhaari lagti hai. Aap ko yeh bojh akele nahi uthana. Agar aisa lage ke aap se khud ko ya bachay ko nuqsaan pohnch sakta hai, to abhi 1122 par call karein ya qareebi hospital ki emergency jayein. Aaj hi kisi bharose ke insaan ko apne dil ka haal batayein: ghar ka koi fard, koi dost ya apna doctor.",
  ur: "مجھے بتانے کا شکریہ۔ آپ بہت اہم ہیں، اور بچے کی دیکھ بھال کبھی کبھی بہت زیادہ بھاری لگتی ہے۔ آپ کو یہ بوجھ اکیلے نہیں اٹھانا۔ اگر ایسا لگے کہ آپ سے خود کو یا بچے کو نقصان پہنچ سکتا ہے تو ابھی 1122 پر کال کریں یا قریبی ہسپتال کی ایمرجنسی جائیں۔ آج ہی کسی بھروسے کے انسان کو اپنے دل کا حال بتائیں: گھر کا کوئی فرد، کوئی دوست یا اپنا ڈاکٹر۔",
};
const CALLBACK: Msg = {
  en: "I've asked the Bloom 21 team to call you back.",
  roman: "Main ne Bloom 21 team se kaha hai ke woh aap ko call karein.",
  ur: "میں نے بلوم 21 ٹیم سے کہا ہے کہ وہ آپ کو کال کریں۔",
};
const FOLLOW_UP: Msg = {
  en: "I'm here with you. When you're ready, tell me what feels hardest right now, and we'll take it one small step at a time.",
  roman: "Main aap ke saath hoon. Jab aap tayyar hon, mujhe batayein ke is waqt sab se mushkil kya lag raha hai, aur hum ek ek chhota qadam uthayenge.",
  ur: "میں آپ کے ساتھ ہوں۔ جب آپ تیار ہوں، مجھے بتائیں کہ اس وقت سب سے مشکل کیا لگ رہا ہے، اور ہم ایک ایک چھوٹا قدم اٹھائیں گے۔",
};

/** The fixed support message (shown in the coral panel, with the 1122 button). */
export function parentSupportMessage(l: Lang, callbackQueued: boolean): string {
  return callbackQueued ? `${SUPPORT[l]} ${CALLBACK[l]}` : SUPPORT[l];
}
/** The fixed line in the answer card under it. */
export const parentSupportFollowUp = (l: Lang): string => FOLLOW_UP[l];
