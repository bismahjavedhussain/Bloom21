/**
 * Sign patterns shared by the emergency rules (triage.ts) and the "check now, doctor today" notes (warnings.ts), and
 * the two readers that tell a question about a sign from a report of one. Rules only, never AI; English, Roman Urdu
 * and Urdu script. Tested in scripts/test-triage-balance.ts.
 */
const R = (s: string) => new RegExp(s, "i");

/** Feeding words (milk, feeds, drinking), as a pattern string for the rules that combine it. */
export const FEED = "(feed|feeding|feeds|breastfe|drink|drinking|milk|bottle|doodh|dudh|dood|pee?t[ae]y?|peete|pilat|پیت|پلات|دودھ|فیڈ)";
export const FEED_RE = [R(FEED), /(دودھ|پیت|پلات|فیڈ)/];

/** A swollen, hard or tight belly. */
export const BELLY_SWOLLEN = [
  R("\\b(swollen|bloated|distended|hard|tight|puffed up|blown up)\\b.{0,15}\\b(belly|tummy|stomach|abdomen)"),
  R("\\b(belly|tummy|stomach|abdomen)\\b.{0,20}\\b(swollen|swelling|bloated|distended|hard|tight|puffed up|blown up)"),
  R("\\b(pet|paet|pait|pate)\\b.{0,20}\\b(phool|phul|phula|phoola|sakht|tight|tait)"),
  /پیٹ.{0,20}(پھول|سخت)/,
];

/** No poo / stool. */
export const NO_STOOL = [
  R("\\b(no|not|hasn'?t|has not|hasnt|haven'?t|without|never|didn'?t)\\b.{0,20}\\b(poo|poop|pooped|stool|bowel|meconium|passed (a )?stool|dirty nappy|dirty diaper)"),
  R("\\b(potty|pakhana|pakhaana|paxana|latrine)\\b.{0,25}\\b(nahi|nai|nahin|nhi)\\b"),
  /(پاخانہ|پوٹی|ٹٹی|اجابت).{0,25}(نہیں|نہ)/,
];

/** Fast, heavy or noisy breathing, or a question about the breathing rate (tier 2 on its own). */
export const BREATH_FAST = [
  R("\\bbreath(e|es|ing)?\\b.{0,25}\\b(fast|faster|quick\\w*|rapid\\w*|heav\\w*|noisy|noisily|loud\\w*)\\b"),
  R("\\b(fast|faster|quick|rapid|heavy|noisy|loud)\\s+breath"),
  R("\\bbreath(ing)?\\s+rate\\b"),
  R("\\bbreaths?\\s+(per|a|in a|each|every)\\s+min"),
  R("\\b\\d{2,3}\\s*(times|breaths?)\\s*(a|per|in a|in one|each|every)\\s*min"),
  R("\\b\\d{2,3}\\s*bpm\\b"),
  R("\\bhow\\s+(fast|quickly|many (times|breaths))\\b.{0,40}\\bbreath"),
  R("\\bpant(ing|s)\\b"),
  R("\\bbreath(e|es|ing)?\\b.{0,25}\\b(rattl\\w*|wheez\\w*|whistl\\w*|crackl\\w*)"),
  R("\\b(wheez\\w*|rattly|rattling)\\b"),
  R("\\bcount\\w*\\b.{0,30}\\bbreath"),
  R("\\b(sans|saans|saas|saansein|saanse)\\b.{0,20}\\b(gin|ginein|ginti|ginu|ginoon)\\b"),
  /سانس.{0,20}(گن|گنتی)/,
  R("\\b(sans|saans|saas)\\b.{0,30}\\b(tez|tezz|jaldi jaldi|awaaz|aawaz|khar khar|ghar ghar)\\b"),
  R("\\b(tez|tezz)\\b.{0,20}\\b(sans|saans|saas)\\b"),
  /سانس.{0,30}(تیز|آواز|خرخر|گھر گھر)/,
  /تیز.{0,20}سانس/,
];

/** Sweating OR getting tired (stopping) during feeds: one heart sign (both together is an emergency, triage.ts). */
export const FEED_SWEAT = [R("\\b(sweat\\w*|paseen\\w*|pasee?na|pasina|pasinay)"), /پسین/];
export const FEED_TIRED = [
  R("\\b(tired|tires|tiring|exhaust\\w*|thak\\w*|stops? (feeding|sucking|drinking)|stops after|gives up|can'?t finish|falls asleep)"),
  /(تھک|چھوڑ دیت|سو جات)/,
];

// The parent's own tiredness or sweating is not the baby's (2026-12-23: "he falls asleep at the breast… I am exhausted"
// was answered with "have a doctor check your baby's heart today"). Only words the parent says about themselves are
// taken out, and only in the first person ("hoon"/"ہوں"): the baby's signs in the same message still count.
const PARENT_TIRED = [
  /\b(i|i'm|im|we|we're|i am|we are|i was|i feel|i've been|i have been|i get|i keep getting)\s+((still|just|so|very|really|always|completely|totally|also|too|absolutely|feeling|getting)\s+)*(tired|exhausted|worn out|drained|sleepy|sweating)\b/gi,
  /\b(main|mein|mai)\s+(\S+\s+){0,2}(thak\w*)(\s+\S+){0,2}\s+(hoon|hun|hu)\b/gi,
  /میں\s+(\S+\s+){0,2}تھک\S*(\s+\S+){0,2}\s+ہوں/g,
];
export const dropParentTired = (t: string) => PARENT_TIRED.reduce((s, re) => s.replace(re, " "), t);

// ---- "I can't tell" and "no" are not signs (2026-12-23) ----
// Sage now asks parents questions back, so they answer "No, his lips are not blue", "saans tez hai ya nahi, samajh nahi
// aati": both got the emergency panel, because "nahi" next to "saans" reads as "he can't breathe". Only the exact denied
// or unsure words are taken out, never the body part ("not blue but grey" still counts), and everything else said counts.
// Kept as an emergency on purpose: what has passed ("not blue anymore", "ab neele nahi"), what won't stop ("bukhar nahi
// utar raha", "jhatkay nahi ruk rahay"), "not a high fever", and "saans ka pata nahi chal raha" (no breath to be seen).
const N = "(?:nahi|nahin|nai|nhi|nahee)";
const ALSO = "(?:(?:bhi|bilkul|to|koi)\\s+)?";
const UR = "[\\u0621-\\u06D3]"; // Urdu letters only (not ، ۔ ؟): \b does not work in Urdu script
const UALSO = "(?:(?:بھی|بالکل|تو|کوئی)\\s+)?";
const NOT = "(?:\\bnot|n't)"; // "can't cough", "won't wake" are set aside first (forRules)
const NOT_PAST = "(?!\\s*,?\\s*(?:any\\s?more|now|right now|since|today|yet|again|before|until|till|earlier|yesterday|last|for the|at the moment|this (?:morning|evening|time))\\b)";
// "ab hont neele nahi" (now not blue): caught as the first group, and then the words stay. No lookbehind anywhere in this
// file or triage.ts: they run on the phone, and iPhones before iOS 16.4 can't read it (a test checks).
const NOW = "(\\bab\\s+(?:\\S+\\s+){0,2})?", UNOW = "((?:^|[\\s،۔؟!,.])اب\\s+(?:\\S+\\s+){0,2})?";
const WAS = "(?!\\s+(?:th[aeiy]|rah|ruk|band|utar))", UWAS = "(?!\\s+(?:تھ|رہ|رک|بند|اتر))";
const g = (s: string) => new RegExp(s, "gi");

const UNSURE: [RegExp, string][] = [
  // "fast or not?", "it isn't fast, is it?" → fast
  [g(`\\b(tez|tezz|theek|thik|sahi)\\s+(?:(?:hai|he|hy|ho|(?:chal|aa) rahi hai)\\s+)?(?:ya|k|ke)\\s+${N}\\b(?:\\s*,?\\s*(?:mujhe\\s+)?(?:pata|pta|maloom)\\s+${N}\\b)?`), "$1 hai"],
  [g(`\\b(tez|tezz)\\s+(?:to|tou|toh)\\s+${N}\\b`), "$1 hai"],
  [g(`(تیز|ٹھیک|صحیح)\\s+(?:(?:ہے|(?:چل|آ) رہی ہے)\\s+)?(?:یا|کہ)\\s+نہیں(?!${UR})`), "$1 ہے"],
  [g(`(تیز)\\s+تو\\s+نہیں(?!${UR})`), "$1 ہے"],
  // "I can't tell", "I don't know"
  [g(`\\bsama?jh?\\s+(?:(?:mein|me|mai|main)\\s+)?${N}\\s+(?:aa?(?:t[iae]|rah[iae]|y[ia]|r[ia]|i)?|paa?(?:t[iae]|i|ya)?|sak(?:t[iae]|a|i)?)\\b(?:\\s+(?:raha|rahi|rahe|hai|hoon|hun)\\b)*`), " "],
  [g(`سمجھ\\s+(?:میں\\s+)?نہیں\\s+(?:آ(?:تی|تا|تے|ئی|یا|رہی|رہا)?|پا(?:تی|تا|ئی|یا)?|سک(?:تی|تا|ی|ا))(?!${UR})(?:\\s+(?:رہا|رہی|رہے|ہے|ہوں)(?!${UR}))*`), " "],
  [g(`\\b(?:mujhe|mujhay|mujhey|hamein|humein)\\s+(?:pata|pta|maloom)\\s+${N}\\b`), " "],
  [g(`(?:مجھے|ہمیں)\\s+(?:پتا|پتہ|معلوم)\\s+نہیں(?!${UR})`), " "],
];

const ACCIDENT = "vomit\\w*|throwing up|threw up|thrown up|sick|sleepy|drows\\w*|confus\\w*|dizz\\w*|knocked out|pass(?:ed)? out|faint\\w*|blister\\w*|swallow\\w*|refus\\w*|bleeding|burn(?:ed|t|s)?|hit (?:his|her|the) head|hurt (?:his|her|the) head";
const ILLNESS = "fever|temperature|green vomit\\w*|cough\\w*|rash|diarrh\\w*|fits?|seizures?|spasms?|jerk\\w*|(?:trouble|difficulty|problems?) (?:with |in )?(?:his |her )?breathing|breathing (?:trouble|difficult\\w*|problems?|issues?)|blue(?:ness)?(?: lips| skin| colou?r)?|grunting|sweating";
const LIST = `(?:(?:\\s*,\\s*(?:${ILLNESS}|${ACCIDENT}))*\\s*,?\\s+(?:or|nor)\\s+(?:any\\s+)?(?:${ILLNESS}|${ACCIDENT}))`;
const DENIED: RegExp[] = [
  // A whole list denied at once: "no fever, cough or trouble breathing" (a comma alone is no list: "no fever, vomiting since morning")
  g(`(?:\\bno|\\bwithout)\\s+(?:any\\s+)?(?:${ILLNESS}|${ACCIDENT})${LIST}\\b`),
  // Blue or grey
  g(`${NOT}\\s+(?:(?:look\\w*|turn\\w*|go\\w*|get\\w*|really|at all)\\s+)*(?:blue|bluish|purple|gr[ea]y)\\b${NOT_PAST}`),
  g(`\\b(?:no|without|without any)\\s+(?:signs? of\\s+)?(?:blue|bluish|purple|gr[ea]y)(?:ness)?\\b${NOT_PAST}`),
  g(`${NOW}\\b(?:neel\\w*|nil[aei]\\w*|kaa?l[aei]\\w*)\\s+${ALSO}${N}\\b${WAS}`),
  g(`${UNOW}(?:نیل|کال)${UR}*\\s+${UALSO}نہیں(?!${UR})${UWAS}`),
  // Trouble breathing
  g(`(?:\\bno|\\bwithout|\\bnever|${NOT})\\s+(?:(?:have|having|had|seem\\w*|to|any|really)\\s+)*(?:trouble|difficulty|problems?|issues?|hard time)\\s+(?:(?:with|in)\\s+)?(?:(?:his|her|the)\\s+)?breathing\\b${NOT_PAST}`),
  g(`\\bwithout\\s+(?:any\\s+)?(?:trouble|difficulty|problems?)\\b`),
  g(`(?:\\bno|\\bwithout|${NOT})\\s+(?:(?:any|a|have|having)\\s+)*breathing\\s+(?:trouble|difficult\\w*|problems?|issues?)\\b${NOT_PAST}`),
  g(`${NOT}\\s+(?:struggling|working hard)\\s+to\\s+breathe?\\b${NOT_PAST}`),
  g(`(?:\\bno|${NOT})\\s+(?:grunting|gasping|retractions?|chest (?:pulling|sinking|caving|indrawing))\\b${NOT_PAST}`),
  g(`\\b(?:masla|maslah|takl[ie]+f|problem|mushkil|dikkat|diqqat|issue)\\s+${ALSO}${N}\\b${WAS}`),
  g(`(?:مسئلہ|مسلہ|مشکل|تکلیف|دقت)\\s+${UALSO}نہیں(?!${UR})${UWAS}`),
  g(`\\b(?:sans|saans|saas)\\s+${ALSO}(?:theek|thik|normal|sahi)\\s+(?:hai|he|hy|(?:chal|aa) rahi hai|le rah[ai] hai)\\b`),
  g(`سانس\\s+${UALSO}(?:ٹھیک|نارمل|صحیح)\\s+(?:ہے|(?:چل|آ) رہی ہے|لے رہ[اي] ہے|لے رہی ہے)(?!${UR})`),
  // Fever ("not a high fever" is a fever)
  g(`(?:\\bno|\\bwithout|${NOT})\\s+(?:(?:have|having|had|got|any|a)\\s+)*(?:fever|temperature)\\b(?!\\s+(?:medicine|medication|syrup|drops|reducer|tablet|is|was|of))${NOT_PAST}`),
  g(`${NOW}\\b(?:bukh\\w*|temperature|fever)\\s+${ALSO}${N}\\b(?:\\s+(?:hai|he|hy)\\b)?(?=\\s*(?:[,.;!?،۔؟]|$|(?:aur|lekin|magar|bas|par|saans)\\b))`),
  g(`${UNOW}بخار\\s+${UALSO}نہیں(?:\\s+ہے)?(?=\\s*(?:[,.;!?،۔؟]|$|(?:اور|لیکن|مگر|بس|پر|سانس)\\s))`),
  // Green vomit
  g(`(?:\\bno|${NOT})\\s+(?:(?:vomit\\w*|throw\\w*|spit\\w*|up|any|anything)\\s+)*(?:green|bile|bilious)\\b${NOT_PAST}`),
  g(`\\b(?:hari|hara|sabz|hare)\\s+(?:(?:rang|ki|ulti|ultee|qai)\\s+)*${N}\\b${WAS}`),
  g(`(?:ہری|ہرا|سبز)\\s+(?:(?:رنگ|کی|الٹی|قے)\\s+)*نہیں(?!${UR})${UWAS}`),
  // Fits
  g(`(?:\\bno|\\bwithout|\\bnever|${NOT})\\s+(?:(?:have|having|had|any|a|seen)\\s+)*(?:seizures?|fits?|convulsions?|spasms?|jerks|jerking)\\b${NOT_PAST}`),
  g(`${NOW}\\b(?:jhat\\w*|daur[aey]\\w*|dor[aey]\\w*|fits?|seizures?)\\s+${ALSO}${N}\\s+(?:hain?|he|lag\\w*|par\\w*|aat\\w*|aa|aay\\w*|ho\\w*)\\b(?!\\s+th)`),
  g(`${UNOW}(?:جھٹک|دور)${UR}*\\s+${UALSO}نہیں\\s+(?:ہے|ہیں|لگ|پڑ|آ|ہو)${UR}*(?!\\s+تھ)`),
  // Limp, rash, blood
  g(`${NOT}\\s+(?:(?:at all|really)\\s+)*(?:limp|floppy|unresponsive|unconscious|lethargic)\\b${NOT_PAST}`),
  g(`(?:\\bno|\\bwithout|${NOT})\\s+(?:(?:have|having|had|any|a)\\s+)*(?:stiff neck|rash|blood)\\b${NOT_PAST}`),
  // The worry signs (warnings.ts): fast or noisy breathing, sweating, tiring, a tight tummy, choking on milk
  g(`${NOT}\\s+(?:(?:breath\\w*|very|too|so|that|really|any)\\s+)*(?:fast|faster|rapidly|quickly|heavily|noisily|noisy)\\b(?!\\s+(?:help|please|pls|come|call))${NOT_PAST}`),
  g(`(?:\\bno|\\bnever|\\bwithout|${NOT})\\s+(?:(?:any|get|getting|gets|seem|really|to)\\s+)*(?:sweat\\w*|tired|tiring|swollen|bloated|tight|hard|chok\\w*|cough\\w*|gag\\w*)\\b${NOT_PAST}`),
  g(`\\b(?:pas[ie]+n\\w*|thak\\w*|sakht|phoo?l\\w*|khaa?ns\\w*)\\s+${ALSO}${N}\\b${WAS}`), g(`\\b${N}\\s+(?:thak\\w*|phoo?l\\w*)`),
  g(`(?:پسین|تھک|سخت|پھول|کھانس)${UR}*\\s+${UALSO}نہیں(?!${UR})${UWAS}`), g(`نہیں\\s+(?:تھک|پھول)${UR}*`),
  // After a fall or an accident ("he fell, no vomiting, not sleepy", "she didn't swallow it"), and "not refusing feeds"
  g(`(?:\\bno|\\bnever|\\bwithout|${NOT})\\s+(?:(?:any|been|being|feeling|feel|got|get|had|has|have|very|so|really)\\s+)*(?:${ACCIDENT})(?:${LIST})?\\b(?!\\s*,?\\s*(?:any\\s?more|any longer|now|right now)\\b)`),
  g(`\\b(?:ulti\\w*|qai|chh?al[ae]\\w*|behosh\\w*|chot\\w*)\\s+(?:(?:bhi|koi|bilkul)\\s+)?${N}\\b${WAS}`),
  g(`(?:الٹی|الٹیاں|قے|چھالے|چھالا|بے ہوش|بیہوش|چوٹ)\\s+(?:(?:بھی|کوئی|بالکل)\\s+)?نہیں(?!${UR})${UWAS}`),
];
// "It isn't fast" is calm breathing, unless the parent says it is slow (a danger sign of its own).
const NOT_FAST = [g(`\\b(?:tez|tezz)\\s+${N}\\s+(?:hai|he|hy|lagti|(?:lag|chal) rahi)\\b`), g(`تیز\\s+نہیں\\s+(?:ہے|لگتی|(?:لگ|چل) رہی)(?!${UR})`)];
const SLOW = /\b(a+hist\w*|slow\w*|dheem\w*|dheer\w*)\b|آہستہ|سست|دھیم|دھیر/i;

/** The parent's words as the rules read them: apostrophes evened out, their own tiredness, doubts and denials taken out. */
export function forRules(text: string): string {
  let t = dropParentTired(text.normalize("NFC").replace(/[‘’ʼ`]/g, "'"));
  t = UNSURE.reduce((s, [re, to]) => s.replace(re, to), t);
  const cant: string[] = [];
  t = t.replace(/\b(?:(?:can|could|will)\s+not|cannot|(?:ca|could|wo)n't)\b/gi, (m) => `\uE000${cant.push(m) - 1}\uE001`);
  t = DENIED.reduce((s, re) => s.replace(re, (m: string, now: unknown) => (typeof now === "string" ? m : " ")), t);
  t = t.replace(/\uE000(\d+)\uE001/g, (_, i) => cant[Number(i)]);
  return SLOW.test(t) ? t : NOT_FAST.reduce((s, re) => s.replace(re, " "), t);
}

/**
 * The child's age in months when the parent writes it ("5 months old", "5 mahine ka hai", "5 مہینے کا ہے"), for the
 * breathing limit in the closing line: the parent may ask about a child who isn't registered, or not the one selected.
 * Never a duration ("cough for 2 months", "2 din ki khansi").
 */
type AgeUnit = "day" | "week" | "month" | "year";
const AGE_UNITS: [string, number, AgeUnit][] = [
  ["days?|din|دن", 1 / 30, "day"], ["weeks?|haft\\w*|ہفت[\\u0621-\\u06D3]*", 7 / 30, "week"],
  ["months?|mahin\\w*|mahee?n\\w*|مہین[\\u0621-\\u06D3]*|ماہ", 1, "month"], ["years?|yrs?|saal|sal|سال", 12, "year"],
];
const NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  ek: 1, do: 2, teen: 3, tin: 3, chaar: 4, char: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10,
  ایک: 1, دو: 2, تین: 3, چار: 4, پانچ: 5, چھ: 6, چھے: 6, سات: 7, آٹھ: 8, نو: 9, دس: 10,
};
export interface StatedAge { n: number; unit: AgeUnit; months: number }
export function statedAge(text: string): StatedAge | null {
  const t = text.normalize("NFC").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/\bi(?:'m|’m| am)\s+(?:only\s+|just\s+)?\d+\s+years?\s+old\b/gi, " "); // the parent's own age
  for (const [words, months, unit] of AGE_UNITS) {
    const m = t.match(new RegExp(`(?:^|[^a-z0-9\\u0621-\\u06D3])(\\d{1,2}|${Object.keys(NUMBERS).join("|")})[\\s-]*(?:${words})[\\s-]*(?:old\\b|k[aie]\\s+(?:hai|he|hy|ho|bach\\w*|bet\\w*|baby)\\b|(?:کا|کی|کے)\\s+(?:ہے|ہو|بچ|بیٹ))`, "i"));
    const n = m ? NUMBERS[m[1].toLowerCase()] ?? Number(m[1]) : 0;
    if (m && n * months <= 216) return { n, unit, months: n * months }; // up to 18 years: a child
  }
  return null;
}
export const statedAgeMonths = (text: string): number | null => statedAge(text)?.months ?? null;

const AGE_WORDS: Record<AgeUnit, { en: string; roman: [string, string]; ur: [string, string] }> = {
  day: { en: "day", roman: ["din", "din"], ur: ["دن", "دن"] }, week: { en: "week", roman: ["hafta", "hafte"], ur: ["ہفتہ", "ہفتے"] },
  month: { en: "month", roman: ["mahina", "mahine"], ur: ["مہینہ", "مہینے"] }, year: { en: "year", roman: ["saal", "saal"], ur: ["سال", "سال"] },
};
/** The age as the parent said it: "3 weeks" · "3 hafte" · «3 ہفتے». */
export function ageWords({ n, unit }: StatedAge, lang: "en" | "roman" | "ur"): string {
  const w = AGE_WORDS[unit];
  return lang === "en" ? `${n} ${w.en}${n === 1 ? "" : "s"}` : `${n} ${w[lang][n === 1 ? 0 : 1]}`;
}

// ---- Not feeding, floppy (QA report, 2026-12-23: the emergency page lists both, but nothing here knew the words) ----
// "Not feeding" is a danger sign when the baby takes nothing (WHO IMCI: "not able to drink or breastfeed"). Feeding badly
// ("not feeding well because of a blocked nose", "won't drink from a cup", "refuses the bottle") is a problem Sage helps
// with first (owner, 2026-12-13), and so is an older child who won't drink milk.
const PARTLY = "(?!\\s+(?:\\w+\\s+){0,2}(?:well|properly|enough|much|good|nicely|strongly|fully|as usual|normally|like before|(?:at|in the|during the|every) night|overnight|himself|herself|themselves|on (?:his|her) own|independently|with a spoon|from (?:(?:the|a|an|my|one|his|her)\\s+)?(?:left|right|one|other|cup|straw|sippy|glass|spoon|bottle|breast)|on (?:(?:the|one|my)\\s+)?(?:left|right|one|other)|water(?!\\s+(?:or|and|nor)\\b)|juice|tea|solids?|thumb|fingers?|pacifier|dummy|soother)\\b)";
const NO = "(?:\\bnot|\\b(?:is|are|was|were|has|have|had|does|do|did|could|would|ai)n'?t)";
const NOT_FEEDING = [
  R(`${NO}\\s+(?:been\\s+|even\\s+|really\\s+)?(?:feeding|nursing|sucking|drinking)\\b${PARTLY}`),
  R(`${NO}\\s+(?:been\\s+)?(?:taking|accepting)\\s+(?:any\\s+|his\\s+|her\\s+)?(?:milk|feeds?|anything)\\b${PARTLY}`),
  R(`\\b(?:won'?t|will not|can'?t|cannot|can not|couldn'?t|unable to|not able to|too (?:weak|tired|sleepy) to)\\s+(?:even\\s+)?(?:feed|nurse|suck|drink|take (?:any )?(?:milk|feeds?))\\b${PARTLY}`),
  R(`\\b(?:refus\\w*|reject\\w*)\\s+(?:to\\s+(?:feed|nurse|suck|drink|take (?:milk|feeds?))|(?:(?:all|his|her|the|every)\\s+){0,2}(?:feeds?|feeding|milk))\\b${PARTLY}`),
  R(`\\bstopped\\s+(?:feeding|sucking|drinking)\\b${PARTLY}`),
  R("\\bcan'?t get (?:him|her|the baby|my \\w+) to (?:feed|suck|drink|take (?:any )?(?:milk|feeds?))\\b"),
];
const BADLY = "(?:theek|thik|sahi|achh?i|achh?e|zyada|ziada|poora|raat|khud)";
const NOT_FEEDING_ROMAN = R(`(?:\\b(${BADLY})\\s+(?:se\\s+|ko\\s+|tarah\\s+)?)?\\b(?:doodh|dudh|dood|feed|feeder)\\s+(?:(?:bhi|bilkul|to|hi|aaj|ab)\\s+){0,2}(?:${N}|na)\\s+(?:(?:pi+|pee|pe|le)\\s*(?:rah[aie]|rh[aie])\\b|pi+ye?\\b|piay\\b|piey\\b|pee?ye\\b)(?!\\s+(?:\\S+\\s+){0,2}${BADLY}\\b)`);
const STOPPED_MILK = [
  R("\\b(?:doodh|dudh|dood)\\s+(?:peena|pina)\\s+(?:bilkul\\s+)?(?:chh?or|chod|band)\\w*"), R("\\b(?:doodh|dudh|dood)\\s+(?:peenay?\\s+|pine\\s+)?se\\s+inka+r"),
  /دودھ\s+پینا\s+(?:بالکل\s+)?(?:چھوڑ|بند)/, /دودھ\s+(?:پینے\s+)?سے\s+انکار/,
];
const UBADLY = "(?:ٹھیک|صحیح|اچھی|زیادہ|پورا|رات|خود)";
const NOT_FEEDING_UR = new RegExp(`(?:(${UBADLY})\\s+(?:سے\\s+|کو\\s+|طرح\\s+)?)?دودھ\\s+(?:(?:بھی|بالکل|تو|ہی|آج|اب)\\s+){0,2}(?:نہیں|نہ)\\s+(?:(?:پی|لے)\\s*(?:رہا|رہی|رہے)|پیئے|پیے|پئے|پیۓ)(?!\\s+(?:\\S+\\s+){0,2}${UBADLY})`);
const NOTHING_AT_ALL = [
  R("\\b(?:anything|at all|nothing|all day|since|for \\d+ (?:hours?|days?))\\b"), R(`\\bkuch\\s+(?:bhi\\s+)?${N}\\s+(?:kha\\s+)?(?:pi+|pee)\\s*(?:rah|rh)[aie]`), /کچھ\s+(?:بھی\s+)?نہیں\s+(?:کھا\s+)?پی\s*رہ/,
];
// The mother's side of it ("I can't breastfeed", "I'm not feeding him solids yet", "I stopped feeding at 6 months"), and habits
const PARENT_FEEDS = /\b(?:i|we)(?:'m| am|'re| are|'ve| have| had| was| were)?\s+(?:just\s+|really\s+|still\s+)?(?:can'?t|cannot|couldn'?t|can not|could not|won'?t|not|didn'?t|don'?t|haven'?t|hadn'?t|wasn'?t|stopped|never)\s+(?:been\s+)?(?:able to\s+)?(?:breast ?)?(?:feed\w*|fed|nurs\w*)/gi;
const HABIT = /\b(?:sometimes|some days|at times|occasionally|now and then|kabhi)\b|کبھی/i;

/** The baby takes no milk at all. ageMonths: an older child who only refuses milk is not in danger from that. */
export function notFeeding(text: string, ageMonths: number | null = null): boolean {
  const t = text.replace(PARENT_FEEDS, " ");
  const nothing = matchesAny(NOTHING_AT_ALL, t);
  if (matchesAny(NOTHING_AT_ALL.slice(1), t)) return true;
  const roman = t.match(NOT_FEEDING_ROMAN), urdu = t.match(NOT_FEEDING_UR);
  const said = matchesAny(NOT_FEEDING, t) || matchesAny(STOPPED_MILK, t) || (!!roman && !roman[1]) || (!!urdu && !urdu[1]);
  return said && (nothing || ((ageMonths == null || ageMonths < 12) && !HABIT.test(t)));
}

// Low muscle tone is part of Down syndrome from birth: "she's floppy, how do I help her sit?" is a question for Sage.
// Floppy as something new, or said on its own, is a danger sign (NHS: "floppy and unresponsive").
const FLOPPY = /\bflopp(?:y|ier|iness)\b|\bdheel[aie]\w*\b|ڈھیل[اےی]/i;
const LOOSE = /\b(?:potty|pakha\w*|motions?|stools?|poo\w*|latrine|kapr\w*|diapers?|pampers?|napp\w*|dant|daant)\b|پاخان|پوٹی|موشن|کپڑ|پیمپر|دانت/i; // "dheeli potty": loose stools, clothes
const NEWLY = /\b(?:sudden\w*|all of a sudden|since (?!birth|he was born|she was born|the beginning)|today|tonight|yesterday|last night|this (?:morning|evening|afternoon)|right now|just now|(?:become|became|becoming|gone|went|going|turned|turning|got|getting)\s+(?:\w+\s+)?flopp\w*|floppier than|than (?:usual|before)|hours?|sleepy|drows\w*|letharg\w*|hard to wake|unwell|ill|fever|vomit\w*|pale|cold|achanak|aaj|subah|kal se|raat se|abhi|bukhar|ulti|sust|thand\w*|jaag\w*|dheel\w*\s+(?:pa[rd]h?|ho\s*ga|hota ja|hoti ja)\w*)\b|ڈھیل\S+\s+(?:پڑ|ہو گ|ہوتا جا|ہوتی جا)|اچانک|آج|صبح|کل سے|رات سے|ابھی|بخار|الٹی|سست|ٹھنڈ|جاگ/i;
const TONE = /\b(?:muscles?|tone|hypotoni\w*|since (?:birth|he was born|she was born)|from birth|always|exercis\w*|physio\w*|therap\w*|massag\w*|tummy time|hold(?:s|ing)?|(?:his|her|the) (?:head|neck|legs?|arms?|hips?|joints?|back)|sits?|sitting|crawl\w*|roll\w*|walk\w*|stand\w*|carry\w*|position\w*|strengthen\w*|strong\w*|improve\w*|help (?:my|him|her|a|the|his)|how (?:do|can|to|should)|when will|patth?[aoe]\w*|pathh[aoe]\w*|warzish|gardan|baith\w*|chal(?:na|ta|ti|ne|ega|egi)|paidaish se|hamesha|mazboot\w*|kaise|kab tak|sambhal\w*|dheela\s?pan)\b|ڈھیلا\s?پن|پٹھ|ورزش|گردن|بیٹھ|چلن|چلے|پیدائش سے|ہمیشہ|مضبوط|سنبھال|فزیو|مالش|کیسے/i;
export function floppy(t: string): "now" | "tone" | null {
  const m = t.match(FLOPPY);
  if (!m || (/^(?:dheel|ڈھیل)/i.test(m[0]) && LOOSE.test(t))) return null;
  return TONE.test(t) && !NEWLY.test(t) ? "tone" : "now";
}

/** Coughing, gagging or choking during feeds (tier 2), as opposed to choking on something now (an emergency). */
export const FEED_CHOKE = [
  R("\\b(chok\\w*|gag\\w*|cough\\w*|splutter\\w*|khans\\w*|khaans\\w*|ubkai|ubkaai|achoo|uchhu|uthoo|gala phans\\w*|halaq)"),
  /(کھانس|اچھو|ابکائی|گلا پھنس|حلق)/,
];
/** Choking that is happening now and is serious: something stuck, can't breathe, cry or cough, turning blue. */
export const CHOKE_SEVERE = [
  R("\\b(stuck|lodged|swallowed (a|an|something)|can'?t (breathe|cry|cough|make a sound)|cannot (breathe|cry|cough)|not breathing|turn(ing|ed)? (blue|grey|gray)|blue|silent|no sound)\\b"),
  R("\\b(phans gay|phans gaya|phans gayi|atak gay|atak gaya|atak gayi|saans nahi|ro nahi|neela|neeli)\\b"),
  /(پھنس گی|پھنس گیا|اٹک گی|اٹک گیا|سانس نہیں|رو نہیں|نیلا|نیلی)/,
];

const any = (res: RegExp[], t: string) => res.some((r) => r.test(t));
export const matchesAny = any;

/**
 * Asking WHETHER ("Is my baby breathing too fast?", "kya saans bohat tez hai?", "how fast is too fast?"): uncertainty,
 * not a report. Only the start of the message counts, so "she breathes very fast, is that ok?" stays a report.
 */
export function isWhetherQuestion(text: string): boolean {
  const t = text.trim();
  return /^(is|are|does|do|did|can|could|should|would|will|am i|was|were)\b/i.test(t) || /^kya\b/i.test(t) || /^کیا\s/.test(t) || /\bhow\s+(fast|quick|quickly)\b/i.test(t);
}

// A question ABOUT signs (what they look like, how to tell, how common they are) ...
const INFO = [
  R("\\bwhat (does|do|did|would|will|should) .{0,50}\\blook like\\b"),
  R("\\b(signs?|symptoms?|causes?|treatments?|risks?|chances?|warning signs?)\\s+(of|for)\\b"),
  R("\\bhow (do|can|would|will|should|to) (i|we|you|parents?|one)?\\s*(know|tell|recogni[sz]e|spot|check|take|measure)\\b"),
  R("\\b(more|most|less)\\s+(likely|prone|common|at risk)\\b"),
  R("\\b(likely|prone|at risk)\\s+(to|of|for)\\b"),
  R("\\bwhat (is|are) (a |an |the )?(normal |usual |high |low )?(temperature|fever|seizures?|infantile spasms|spasms|fits?|epilepsy|jaundice|glass test|tumbler test|atlanto\\w*|meningitis|sepsis|leuka?emia|bowel (blockage|obstruction))\\b"),
  R("\\bwhat (temperature|temp)\\b"),
  R("\\bdo (babies|children|kids)\\b.{0,40}\\b(get|have)\\b"),
  R("\\b(kaise|kaisay|kesay|kese)\\s+(pata|pehchan\\w*|maloom|check|naap\\w*)\\b"),
  R("\\b(alamaat|alamat|nishaniyan|nishaniyaan)\\b"),
  R("\\bkya\\s+hot(a|i|e)\\s+hai\\b"),
  R("\\bkais(a|i|e)\\s+(lagta|lagti|dikhta|dikhti)\\b"),
  /(کیسے پتا|کیسے پہچان|علامات|نشانیاں|کیا ہوتا ہے|کیا ہوتی ہے|کیسا لگتا|کیسا دکھتا|کیسے چیک)/,
];
// ... unless the message also says it is happening to this child.
const REPORT = [
  // "my baby has / my baby girl is / my baby still keeps" (the verb right after, so "my baby, what temperature is a
  // fever?" is not a report)
  R("\\b(my|our)\\s+(baby|son|daughter|child|kid|boy|girl|little one|newborn|infant)\\s+(\\w+\\s+)?(is|has|had|keeps|kept|was|started|seems|looks|can'?t|won'?t|isn'?t|did|does)\\b"),
  // "...has a fever", "had a fit", "got a rash": the sign itself, said to be there
  R("\\b(has|had|have|got|gets|getting|having)\\s+(a\\s+|the\\s+|high\\s+|a high\\s+)?(fever|temperature|seizures?|fits?|rash|spasms?|jerks?|bruis\\w*|green vomit|blood)\\b"),
  R("\\b(my|our)\\s+(baby|son|daughter|child|kid|boy|girl|little one|newborn|infant)'?s\\b"),
  R("\\b(he|she|they)\\s*('s|'re|is|are|has|had|keeps|kept|was|were|started|seems|looks|can'?t|won'?t|isn'?t|did|does)\\b"),
  R("\\b(right now|now|today|tonight|this morning|just now|again|since)\\b"),
  R("\\b(is having|are having|having a|had a|has been)\\b"),
  R("\\bi\\s+(think|noticed|saw|see|felt|feel|found|counted|can see)\\b"),
  // An accident that happened (injuries.ts): "what are the signs of poisoning? he drank bleach"
  R("\\b(swallowed|drank|ate|fell|burned|burnt|scalded|drowned|spilled|hit (his|her) head)\\b"),
  R("\\b(nigal|kha|pi|pee|jal|doob|gir|lag) (li|liya|lia|gaya|gayi|gaye|gya)\\b"), /(نگل|کھا|پی|جل|ڈوب|گر|لگ)\s*(لی|لیا|گیا|گئی|گئے)/,
  R("\\b(ho raha|ho rahe|ho rahi|ho gaya|ho gayi|ho gaye|aa raha|aa rahe|aa rahi|par raha|par rahe|pad raha|lag rahe|lag raha|lag rahi|abhi|aaj|kal se|subah se|mere bach|meri bach|mera bach)\\w*"),
  /(ہو رہا|ہو رہے|ہو رہی|ہو گیا|ہو گئی|ہو گئے|آ رہا|آ رہے|آ رہی|پڑ رہا|لگ رہے|لگ رہا|لگ رہی|ابھی|آج|کل سے|صبح سے|میرے بچ|میری بچ|میرا بچ)/,
];
// "My baby is 2 months old, what temperature is a fever?": an age is not a report of the sign.
const AGE = /\b(is|he'?s|she'?s)\s+(only\s+|just\s+|about\s+|nearly\s+)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(days?|weeks?|months?|years?)\s*old\b/gi;

/** A question about danger signs, with nothing saying they are happening to this child now. */
export function isInfoQuestion(text: string): boolean {
  const t = text.replace(AGE, " ");
  return any(INFO, t) && !any(REPORT, t);
}

/**
 * A breathing count the parent gives ("he breathes 64 times a minute", "65 saans fi minute", "ایک منٹ میں 64 سانس"),
 * or null. Ages, temperatures and other numbers are left out.
 */
export function breathCount(text: string): number | null {
  if (!/(breath|bpm|saans|sans|سانس)/i.test(text)) return null;
  if (!/(minute|\bmin\b|\/ ?min|bpm|منٹ)/i.test(text)) return null;
  const nums = [...text.matchAll(/(?:^|[^\d.])(\d{2,3})(?![\d.])(?!\s*(?:days?|weeks?|months?|years?|din|hafte|haftay|mahine|mahinay|saal|°|degrees?|c\b|دن|ہفت|مہین|سال))/gi)]
    .map((m) => Number(m[1]))
    .filter((n) => n >= 15 && n <= 150);
  return nums.length ? Math.max(...nums) : null;
}
