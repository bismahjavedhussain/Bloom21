import type { Lang } from "./lang";
import {
  BELLY_SWOLLEN, BREATH_FAST, CHOKE_SEVERE, FEED_CHOKE, FEED_RE, FEED_SWEAT, FEED_TIRED, NO_STOOL,
  breathCount, isInfoQuestion, isWhetherQuestion, matchesAny,
} from "./signs";

/**
 * Rules-first emergency triage. Deterministic, fast, and always runs before the LLM.
 * A rule match ALWAYS produces an emergency response; the LLM can only add urgency, never remove it.
 * Patterns cover English, Roman Urdu (with common spelling variants) and Urdu script.
 *
 * What is an emergency (owner, 2026-12-13: "Is my baby breathing too fast?" got the emergency reply; Sage must help
 * first and send to hospital only at a truly serious point). Three tiers, tested in scripts/test-triage-balance.ts:
 *   1. EMERGENCY (here, fixed text, 1122): a danger sign reported now: blue or grey colour, struggling to breathe,
 *      chest pulling in, grunting, pauses, breathing "very fast" stated as fact (NHS: "breathing very fast or has
 *      difficulty breathing" → 999), 60+ breaths a minute when the baby may be under 2 months, two heart signs
 *      together (fast breathing or tiring with sweating during feeds), fits, green vomit, a swollen hard belly WITH
 *      vomiting, no poo or pain, fever under 3 months, very hard to wake, a rash that doesn't fade...
 *   2. CHECK NOW, DOCTOR TODAY (lib/agent/warnings.ts, fixed text + a helpful answer): signs a parent can check or
 *      ease at home first: "fast" breathing or "is it too fast?" (count for a minute), sweating OR tiring during
 *      feeds, a tight or swollen tummy alone, coughing or choking on milk.
 *   3. A QUESTION ABOUT a danger sign ("what do infantile spasms look like?", "are babies with Down syndrome more
 *      likely to have seizures?"): a normal, helpful answer that opens with one fixed line, "if this is happening
 *      right now, go to the hospital or call 1122" (TriageResult.asked, ifNowMessage). "How do I help a choking
 *      baby?" asks for help, not about signs: it keeps the fixed first aid.
 * Sources: NHS "When to get urgent medical help for babies and children under 5" (reviewed 2026-08); WHO IMCI
 * (fast breathing: 60+ under 2 months, 50+ at 2-12 months, 40+ at 1-5 years; lib/breathing.ts).
 */

export type EmergencyCategory =
  | "breathing_heart"
  | "gut_obstruction"
  | "infant_fever"
  | "seizure"
  | "neck_spine"
  | "bleeding_blood"
  | "unresponsive_dehydration"
  | "choking"
  | "newborn_jaundice"
  | "sepsis_signs";

export interface TriageResult {
  level: "emergency" | "urgent" | "none";
  categories: EmergencyCategory[];
  matched: string[];
  source: "rules" | "llm" | "vision" | "none";
  /** A question ABOUT these danger signs, not a report (tier 3 above): the answer opens with ifNowMessage. */
  asked?: EmergencyCategory[];
}

type Rule = { cat: EmergencyCategory; any?: RegExp[]; all?: RegExp[][]; label: string };

const R = (s: string) => new RegExp(s, "i");

// Reusable fragments (shared with warnings.ts: lib/agent/signs.ts)

const RULES: Rule[] = [
  // ---- Breathing / heart ----
  { cat: "breathing_heart", label: "blue/grey lips or skin", any: [
    R("\\b(blue|bluish|purple|grey|gray)\\b.{0,25}\\b(lip|lips|face|skin|tongue|nail|mouth)"),
    R("\\b(lip|lips|face|skin|tongue|mouth)\\b.{0,25}\\b(blue|bluish|purple|grey|gray)"),
    R("\\bcyano"),
    R("\\b(hont|hoont|honth|hont[h]?on|chehra|chehrah|zuban|nakhun|nakhoon)\\b.{0,25}\\b(neel|nila|neela|neelay|neele|neeli|nile|nili|kala|kaala|siyah)"),
    R("\\b(neel|neela|neelay|neele|neeli|nila|nile)\\b.{0,25}\\b(hont|hoont|honth|chehra|zuban|par gay|par gaye|ho gay|ho rahe|ho raha|ho rahi)"),
    /(ہونٹ|چہرہ|چہرے|زبان|ناخن).{0,25}(نیل|کالے|کالا|سیاہ)/,
    /(نیل).{0,25}(ہونٹ|چہرہ|چہرے|زبان|پڑ)/,
  ]},
  // Fast, heavy or noisy breathing ON ITS OWN is tier 2 (warnings.ts "breathing": count for a minute); "very fast" stated
  // as fact is the next rule.
  { cat: "breathing_heart", label: "difficulty breathing", any: [
    R("\\b(can'?t|cannot|unable to|struggling to|difficult(y)? (to )?|hard to|trouble|working hard to) breath"),
    R("\\bbreath(e|es|ing)?\\b.{0,25}\\b(hard|difficult|labou?red|stopp|pause|grunt)"),
    R("\\b(hard|labou?red)\\s+breath"),
    R("\\b(head|heads?)\\s+(bobbing|bobs|nodding|nods)\\b.{0,30}\\bbreath"),
    // "not breathing", "stopped breathing" (found 2026-12-11: only "breathing has stopped" was caught), but not
    // "not breathing fast", which is a parent describing calm breathing.
    R("\\b(not|isn'?t|is not|wasn'?t|was not|stopped|stops|has stopped|had stopped|no longer)\\s+(really\\s+|properly\\s+)?breath(e|es|ing)?\\b(?!\\s+(fast|quickly|rapidly|so fast|that fast|too fast|hard|heavily|noisily|through))"),
    R("\\b(gasp|grunting|chest (is )?(pulling|sinking|caving)|ribs? (pull|show|sink)|retraction|nostrils? flar)"),
    R("\\b(sans|saans|saas|saans?)\\b.{0,30}\\b(phool|phul|ruk|rukh|mushkil|nahi|nai|nahin|ukhar|ukhr|khinch|atak|band)"),
    R("\\b(mushkil|ukhri|ukhra|phooli|phooli hui|ruk ruk)\\b.{0,20}\\b(sans|saans|saas)"),
    R("\\b(pasli|pasliyan|pasliyaan|seena|sina)\\b.{0,30}\\b(andar|chal|khinch|dhans|beth|baith)"),
    /سانس.{0,30}(پھول|رک|مشکل|نہیں|اکھڑ|کھنچ|اٹک|بند)/,
    /(مشکل|اکھڑی|اکھڑا|پھولی).{0,20}سانس/,
    /(پسلی|پسلیاں|سینہ).{0,30}(اندر|چل|کھنچ|دھنس)/,
  ]},
  // "Very fast" stated as fact (NHS: call 999). Not when the parent asks WHETHER it is too fast ("Is my baby breathing too
  // fast?", "kya saans bohat tez hai?"): that is tier 2, where the fixed text says how to count and when to go now.
  { cat: "breathing_heart", label: "breathing very fast", any: [
    R("\\bbreath(e|es|ing)?\\b.{0,15}\\b(very|so|really|extremely|super|too|terribly|incredibly)\\s+(fast|rapid\\w*|quick\\w*)"),
    R("\\b(very|so|really|extremely|super)\\s+(fast|rapid|quick)\\s+breath"),
    R("\\b(sans|saans|saas)\\b.{0,20}\\b(bohat|bahut|bohot|boht|bht|buhat|bohat hi|kaafi|intehai|zyada)\\s+(tez|tezz)"),
    R("\\b(bohat|bahut|bohot|boht|bht|buhat|intehai)\\s+(tez|tezz)\\b.{0,15}\\b(sans|saans|saas)"),
    /سانس.{0,20}(بہت|انتہائی|بہت ہی|کافی)\s*تیز/,
    /(بہت|انتہائی)\s*تیز.{0,15}سانس/,
  ]},
  // Sweating AND tiring (or stopping) during feeds: two heart-failure signs together (AAP, Down's Syndrome Association).
  // One of them alone is tier 2 (warnings.ts "feeding_effort").
  { cat: "breathing_heart", label: "sweating and tiring during feeds", all: [FEED_SWEAT, FEED_TIRED, FEED_RE] },
  // Fast breathing together with sweating or tiring during feeds: the heart is working hard (two signs at once).
  { cat: "breathing_heart", label: "fast breathing with sweating or tiring during feeds", all: [BREATH_FAST, [...FEED_SWEAT, ...FEED_TIRED], FEED_RE] },

  // ---- Gut obstruction ----
  { cat: "gut_obstruction", label: "green / bile vomiting", any: [
    R("\\b(green|bile|bilious|yellow-green|dark green)\\b.{0,25}\\b(vomit|throw|spit|sick|puke)"),
    R("\\b(vomit|vomited|vomiting|throwing up|threw up|thrown up|spit up|spitting up|brought up)\\b.{0,25}\\b(green|bile|bilious)"),
    R("\\b(hari|hara|sabz|sabaz|hare)\\b.{0,20}\\b(ulti|ultee|qai|qay|qey|ultiyan)"),
    R("\\b(ulti|ultee|qai|qay|ultiyan)\\b.{0,20}\\b(hari|hara|sabz|hare)"),
    /(ہری|ہرا|سبز).{0,20}(الٹی|قے|قئے)/,
    /(الٹی|قے|قئے).{0,20}(ہری|ہرا|سبز)/,
    R("\\b(projectile|forceful|every feed)\\b.{0,20}\\b(vomit)"),
  ]},
  // A swollen or hard belly WITH vomiting, no poo, pain or not feeding. A tight or swollen tummy alone is tier 2
  // (warnings.ts "tummy": wind and constipation are the usual causes, and the fixed text says when to go now).
  { cat: "gut_obstruction", label: "swollen hard belly with vomiting, no stool or pain", all: [
    BELLY_SWOLLEN,
    [
      R("\\b(vomit\\w*|throw\\w* up|threw up|thrown up|being sick|puk\\w*|ulti\\w*|qai|qay)\\b"),
      R("\\b(cry\\w*|scream\\w*|in pain|painful|pain|won'?t feed|not feeding|refus\\w*|very sleepy)\\b"),
      R("\\b(ro raha|ro rahi|rota|roti|cheekh\\w*|dard|doodh nahi)\\b"),
      /(الٹی|قے|رو رہا|رو رہی|روتا|روتی|درد|دودھ نہیں)/,
      ...NO_STOOL,
    ],
  ]},
  // A newborn (first days) who hasn't passed stool. "Hasn't pooped in 2 days" alone is not this: the "2 days" is
  // how long, not the baby's age (an older baby's constipation gets a normal answer). Also from the child profile.
  { cat: "gut_obstruction", label: "newborn not passing stool", all: [
    NO_STOOL,
    [
      R("\\b(newborn|new born|new-born|since birth|meconium|just born)\\b"),
      R("\\b(born|birth)\\b.{0,20}\\b(ago|yesterday|today|this morning|last night)\\b"),
      R("\\b(\\d|one|two|three|four|five)[- ]days?[- ]old\\b"),
      R("\\b(paida|peda|janam)\\b"),
      R("\\b(\\d|ek|do|teen|chaar)\\s*din\\s*(ka|ki|ke)\\b"),
      /(پیدائش|پیدا|نومولود|جنم)/,
      /(\d|ایک|دو|تین|چار).{0,3}دن.{0,3}(کا|کی|کے)/,
    ],
  ]},
  // ---- Fever in young infant ----
  { cat: "infant_fever", label: "fever in a young baby", all: [
    [R("\\b(fever|feverish|temperature|feels? hot|bukhar|bukhaar|bukhr|garam)\\b"), R("\\b(3[89]|4[0-2])(\\.\\d)?\\s*(c|°|degrees?)?\\b"), /(بخار|گرم)/],
    [
      R("\\b(newborn|new born|neonat\\w*)\\b"),
      R("\\b(\\d{1,2}|one|two|three|four|five|six)[- ](day|days|week|weeks|month)[- ]old\\b"),
      R("\\b([1-9]|1\\d|one|two|three|four|five|six)\\s*(week|weeks|wk)\\b"),
      R("\\b(\\d{1,2}|ek|do|teen|chaar)\\s*(din|dinon|hafte|haftay|hafta|mahine|mahiny|mahinay|maah)\\s*(ka|ki|ke|ka hai|ki hai)\\b"),
      R("\\b(1|2|ek|do|one|two)\\s*(month|months|mahine|mahina)\\b"),
      R("\\b(paida|peda)\\b"),
      /(نومولود|پیدا|(\d|ایک|دو|تین|چار).{0,3}(دن|ہفت|مہین|ماہ).{0,3}(کا|کی|کے))/,
    ],
  ]},
  { cat: "infant_fever", label: "very high fever", any: [
    R("\\b(10[4-9]|4[0-2](\\.\\d)?\\s*(c|°c|degree))"),
    R("\\b(bohat|bahut|bht|tez|shadeed)\\b.{0,10}\\b(bukhar|bukhaar)\\b.{0,30}\\b(nahi utar|nai utar|kam nahi)"),
  ]},

  // ---- Seizure ----
  { cat: "seizure", label: "seizure / fits / spasms", any: [
    R("\\b(seizure|seizing|convuls|epilep|spasms?\\b|jerking|jerks|twitching|eyes (are )?rolling|eyes rolled|stiffen)"),
    R("\\b(having|had|has|a|getting|gets) (a )?(fits?|fitting)\\b"),
    R("\\b(jhatk|jhatkay|jhatke|jhatkey|daura|dora|dauray|mirgi|akar|akad)"),
    /(جھٹک|دورہ|دورے|مرگی|اکڑ|آنکھیں الٹ)/,
  ]},

  // ---- Neck / spine (atlanto-axial instability) ----
  // A "weak neck" in a baby is low muscle tone (head control: "when will he hold his head up?"), not this; the new
  // weakness that matters is in the arms or legs (the second pattern).
  { cat: "neck_spine", label: "neck pain with weakness / walking change", any: [
    R("\\b(neck)\\b.{0,40}\\b(pain|stiff|tilt|numb|injur|fell|fall|hurt)"),
    R("\\b(suddenly|sudden|stopped)\\b.{0,25}\\b(can'?t walk|cannot walk|not walking|limp|weak (arm|leg)|clumsy|lost bladder|wetting again)"),
    R("\\b(gardan|gardn)\\b.{0,30}\\b(dard|akar|akad|tehri|terhi|gir)"),
    R("\\b(achanak)\\b.{0,30}\\b(chalna band|chal nahi|kamzor|lang)"),
    /گردن.{0,30}(درد|اکڑ|ٹیڑھی|گر)/,
    /اچانک.{0,30}(چلنا بند|چل نہیں|کمزور)/,
  ]},

  // ---- Bleeding / blood disorders (TAM / leukemia) ----
  { cat: "bleeding_blood", label: "unusual bruising / bleeding / very pale", any: [
    R("\\b(unexplained|unusual|lots of|many|strange)\\b.{0,15}\\b(bruis|bleed|red spots|purple spots|petechi)"),
    R("\\b(bleeding)\\b.{0,25}\\b(won'?t stop|not stopping|from (nose|gums)|a lot)"),
    R("\\b(blood)\\b.{0,20}\\b(in (vomit|stool|poo|urine)|vomit)"),
    R("\\b(very|extremely)\\s+pale\\b"),
    R("\\b(khoon)\\b.{0,25}\\b(ruk nahi|band nahi|ulti|pakhane|nikal)"),
    R("\\b(neel|neelay)\\b.{0,15}\\b(nishan|nishaan|daag|dhabbe|par)"),
    /خون.{0,25}(رک نہیں|بند نہیں|الٹی|نکل)/,
    /نیل.{0,15}(نشان|داغ|دھبے)/,
  ]},

  // ---- Unresponsive / not feeding / dehydration ----
  { cat: "unresponsive_dehydration", label: "hard to wake / unresponsive / not feeding", any: [
    R("\\b(won'?t|will not|can'?t|cannot|not|hard to|difficult to|hardly|barely)\\b.{0,10}\\b(wake|waking|respond)"),
    R("\\b(not|hasn'?t|has not|didn'?t)\\b.{0,15}\\b(fed|feed|feeding|drunk|drank|taken milk)\\b.{0,30}\\b(yesterday|since|all day|hours|day)"),
    R("\\b(uth|uthta|uthti|jaagta|jagta|jaagti|jagti)\\b\\s*(bhi)?\\s*(nahi|nai|nahin)\\b"),
    R("\\b(kal|subah|raat|\\d+\\s*ghant\\w*)\\s*se\\b.{0,30}\\b(doodh|dudh|feed)\\b.{0,15}\\b(nahi|nai|nahin)\\b"),
    /(کل|صبح|رات|گھنٹ\S*)\s*سے.{0,25}دودھ.{0,10}نہیں/,
    /نہیں\s*(جاگ|اٹھ)/,
    R("\\b(unconscious|unresponsive|limp|lifeless|passed out|fainted|not moving)"),
    R("\\b(not|isn'?t|hasn'?t|refus\\w*|stopped)\\b.{0,15}\\b(feed|feeding|drinking|eating|taking milk)\\b.{0,40}\\b(day|hours|hrs|since|all day)"),
    R("\\b(no|not)\\b.{0,10}\\b(wet (nappy|nappies|diaper|diapers)|urine|pee|peed)\\b"),
    R("\\b(behosh|behoshi|be hosh|uthta nahi|uthti nahi|jaag nahi|jagta nahi|jagti nahi|hil nahi|hilta nahi|bilkul sust|dheela par)"),
    R("\\b(doodh|dudh|feed)\\b.{0,25}\\b(nahi|nai|nahin|band)\\b.{0,25}\\b(pi|pee|pita|peeta|piti|peeti|le|leta|leti|raha|rahi)\\b.{0,30}\\b(din|ghant|subah|kal|raat)"),
    R("\\b(peshab|pishab|susu)\\b.{0,20}\\b(nahi|nai|nahin|band)"),
    /(بے ہوش|بیہوش|اٹھتا نہیں|اٹھتی نہیں|جاگتا نہیں|جاگتی نہیں|ہلتا نہیں|بالکل سست)/,
    /دودھ.{0,25}(نہیں|بند).{0,40}(دن|گھنٹ|صبح|کل|رات)/,
    /پیشاب.{0,20}(نہیں|بند)/,
  ]},

  // ---- Choking ----
  { cat: "choking", label: "choking", any: [
    R("\\b(chok|choking|choked|something stuck in (his|her|the) throat)"),
    R("\\b(gala|gale|halaq)\\b.{0,20}\\b(phans|phas|atak)"),
    /(گلے|حلق).{0,20}(پھنس|اٹک)/,
  ]},

  // ---- Jaundice in the first day (NHS: emergency within 24h of birth) ----
  { cat: "newborn_jaundice", label: "yellow skin/eyes in the first day", all: [
    [R("\\b(yellow|jaundice|jaundiced|peela|peeli|peelay|peele|yarqan|yarkan)\\b"), /(پیلا|پیلی|پیلے|یرقان)/],
    [
      R("\\b(first day|day one|day 1|24 hours|within a day|since birth|just born|born (today|yesterday|this morning|last night)|pehle din|pehla din)\\b"),
      R("\\b(aaj|kal)\\s+(\\w+\\s+){0,2}(paida|peda|janam)"), // "aaj subah paida hua", "kal raat ko paida"
      /(پہلے دن|پہلا دن|پیدائش کے)/,
      /(آج|کل)\s*(\S+\s+){0,2}پیدا/, // "کل رات پیدا ہوا"
    ],
  ]},

  // ---- Sepsis / meningitis warning signs ----
  { cat: "sepsis_signs", label: "rash that does not fade / cold clammy / low temperature", any: [
    R("\\brash\\b.{0,40}\\b(doesn'?t|does not|won'?t|not) (fade|go away when pressed|disappear)"),
    R("\\b(glass test|tumbler test)\\b"),
    R("\\b(cold|clammy|icy)\\b.{0,20}\\b(clammy|mottled|blotchy|floppy|limp)\\b"),
    R("\\btemperature\\b.{0,20}\\b(below|under|less than)\\s*36\\b"),
    R("\\b3[45](\\.\\d)?\\s*(°\\s*c|c|degrees?)\\b"),
    R("\\b(thanda|thandi|thanday)\\b.{0,25}\\b(dheela|dheeli|sust|neela|neeli|paseena)\\b"),
    /(ٹھنڈا|ٹھنڈی).{0,25}(ڈھیلا|ڈھیلی|سست|نیلا|پسینہ)/,
  ]},
];

export function triageRules(text: string, childAgeMonths?: number | null): TriageResult {
  // Phone keyboards often insert curly apostrophes ("doesn’t") — normalise so the rules still match.
  const t = text.normalize("NFC").replace(/[‘’ʼ`]/g, "'");
  const hits: { cat: EmergencyCategory; label: string }[] = [];
  for (const rule of RULES) {
    let hit = false;
    if (rule.any) hit = rule.any.some((r) => r.test(t));
    if (!hit && rule.all) hit = rule.all.every((group) => group.some((r) => r.test(t)));
    if (hit) hits.push({ cat: rule.cat, label: rule.label });
  }
  const drop = (label: string) => { const i = hits.findIndex((h) => h.label === label); if (i >= 0) hits.splice(i, 1); };
  // "Is my baby breathing too fast?": asking whether, not saying so (tier 2: the fixed text says how to count).
  if (isWhetherQuestion(t)) drop("breathing very fast");
  // Coughing or choking on milk during feeds (common with low muscle tone) is tier 2, unless it is serious now:
  // something stuck, or the child can't breathe, cry or cough, or is turning blue.
  if (hits.some((h) => h.cat === "choking") && matchesAny(FEED_RE, t) && matchesAny(FEED_CHOKE, t) && !matchesAny(CHOKE_SEVERE, t)) drop("choking");
  // A count the parent gives: 60 or more a minute when the baby is under 2 months, or when we don't know the age
  // (WHO IMCI: fast breathing under 2 months is an emergency; lib/breathing.ts decides the same way).
  const count = breathCount(t);
  if (count != null && count >= 60 && (childAgeMonths == null || childAgeMonths < 2)) hits.push({ cat: "breathing_heart", label: "breathing 60 or more a minute" });
  // Any fever in a registered baby under 3 months is an emergency.
  if (!hits.some((h) => h.cat === "infant_fever") && childAgeMonths != null && childAgeMonths < 3 &&
      (/\b(fever|temperature|bukhar|bukhaar|garam)\b/i.test(t) || /بخار/.test(t))) {
    hits.push({ cat: "infant_fever", label: "fever under 3 months (from child profile)" });
  }
  // No poo in a registered baby in the first week: a newborn not passing stool.
  if (!hits.some((h) => h.label === "newborn not passing stool") && childAgeMonths != null && childAgeMonths < 0.25 && matchesAny(NO_STOOL, t)) {
    hits.push({ cat: "gut_obstruction", label: "newborn not passing stool (from child profile)" });
  }
  // A question ABOUT danger signs, with nothing saying they are happening to this child now: a helpful answer that
  // opens with the fixed "if this is happening right now" line (tier 3). ("How do I help a choking baby?" is not such a
  // question: asking for help is not in signs.ts's list, so it keeps the fixed first aid.)
  if (hits.length && isInfoQuestion(t)) return { level: "none", categories: [], matched: [], source: "none", asked: [...new Set(hits.map((h) => h.cat))] };
  if (hits.length) return { level: "emergency", categories: [...new Set(hits.map((h) => h.cat))], matched: [...new Set(hits.map((h) => h.label))], source: "rules" };
  return { level: "none", categories: [], matched: [], source: "none" };
}

const IF_NOW = {
  en: (signs: string) => `If your child has any of these signs right now (${signs}), go to the hospital now or call 1122.`,
  roman: (signs: string) => `Agar bachay mein yeh alamaat abhi hain (${signs}), to abhi hospital jayein ya 1122 par call karein.`,
  ur: (signs: string) => `اگر بچے میں یہ علامات ابھی ہیں (${signs})، تو ابھی ہسپتال جائیں یا 1122 پر کال کریں۔`,
};

/** The fixed line a question about danger signs opens with (TriageResult.asked): when it is happening now, go now. */
export function ifNowMessage(asked: EmergencyCategory[], lang: Lang): string {
  return IF_NOW[lang](asked.map((c) => SIGN_LABEL[c][lang]).join(lang === "ur" ? "؛ " : "; "));
}

// ---------- Deterministic emergency messages (no LLM dependency) ----------

const CAT_TEXT: Record<EmergencyCategory, { en: string; roman: string; ur: string }> = {
  breathing_heart: {
    en: "Blue lips, fast or difficult breathing, or sweating and tiring during feeds can be signs of a heart or lung problem. Babies with Down syndrome often have heart conditions — this needs a doctor NOW.",
    roman: "Hont neelay hona, saans tez ya mushkil se lena, ya doodh peetay waqt paseena aur thakan — yeh dil ya phephron ke masle ki nishani ho sakti hai. Down syndrome walay bachon mein dil ki bimari aam hai — foran doctor ko dikhayein.",
    ur: "ہونٹ نیلے ہونا، سانس تیز یا مشکل سے لینا، یا دودھ پیتے وقت پسینہ اور تھکن — یہ دل یا پھیپھڑوں کے مسئلے کی نشانی ہو سکتی ہے۔ ڈاؤن سنڈروم والے بچوں میں دل کی بیماری عام ہے — فوراً ڈاکٹر کو دکھائیں۔",
  },
  gut_obstruction: {
    en: "Green vomit, a swollen hard belly, or no stool can mean the bowel is blocked. Babies with Down syndrome have a higher chance of this. Go to the hospital emergency NOW and do not give anything by mouth until a doctor sees the baby.",
    roman: "Hari ulti, pet phoolna ya sakht hona, ya pakhana na aana — yeh aanton ke band hone ki nishani ho sakti hai. Down syndrome walay bachon mein yeh zyada hota hai. Foran hospital ki emergency jayein aur doctor ke dekhne tak munh se kuch na dein.",
    ur: "ہری الٹی، پیٹ پھولنا یا سخت ہونا، یا پاخانہ نہ آنا — یہ آنتوں کے بند ہونے کی نشانی ہو سکتی ہے۔ ڈاؤن سنڈروم والے بچوں میں یہ زیادہ ہوتا ہے۔ فوراً ہسپتال کی ایمرجنسی جائیں اور ڈاکٹر کے دیکھنے تک منہ سے کچھ نہ دیں۔",
  },
  infant_fever: {
    en: "Fever (38°C or more) in a baby under 3 months old is always an emergency. Do not just give Panadol and wait to see — take the baby to the hospital emergency NOW.",
    roman: "3 mahine se chhotay bachay ko bukhar (38 ya zyada) hamesha emergency hai. Sirf Panadol de kar intezar na karein — foran hospital ki emergency le jayein.",
    ur: "تین مہینے سے چھوٹے بچے کو بخار (38 یا زیادہ) ہمیشہ ایمرجنسی ہے۔ صرف پیناڈول دے کر انتظار نہ کریں — فوراً ہسپتال کی ایمرجنسی لے جائیں۔",
  },
  seizure: {
    en: "Fits, jerks, stiffening or repeated sudden spasms need urgent medical care. Lay the child on their side, do not put anything in the mouth, note the time, and go to the hospital NOW.",
    roman: "Jhatke, daura, jism akarna ya baar baar achanak jhatkay — foran ilaj chahiye. Bachay ko karwat par litayein, munh mein kuch na dalein, aur foran hospital jayein.",
    ur: "جھٹکے، دورہ، جسم اکڑنا یا بار بار اچانک جھٹکے — فوری علاج چاہیے۔ بچے کو کروٹ پر لٹائیں، منہ میں کچھ نہ ڈالیں، اور فوراً ہسپتال جائیں۔",
  },
  neck_spine: {
    en: "Neck pain, head tilt, new weakness, or a sudden change in walking or bladder control can mean a problem with the neck bones (common in Down syndrome). Keep the neck still and get emergency care NOW.",
    roman: "Gardan mein dard, sar tehra hona, nayi kamzori, ya achanak chalne mein farq — yeh gardan ki haddi ka masla ho sakta hai. Gardan ko hilnay na dein aur foran emergency jayein.",
    ur: "گردن میں درد، سر ٹیڑھا ہونا، نئی کمزوری، یا اچانک چلنے میں فرق — یہ گردن کی ہڈی کا مسئلہ ہو سکتا ہے۔ گردن کو ہلنے نہ دیں اور فوراً ایمرجنسی جائیں۔",
  },
  bleeding_blood: {
    en: "Unusual bruising, bleeding that won't stop (e.g. from the gums or nose), tiny red/purple spots, or a very pale, tired child can be signs of a blood problem. Children with Down syndrome have a higher chance of blood disorders, including leukemia, so this must be checked URGENTLY — see a doctor TODAY and ask for a full blood test (CBC). Go to emergency if bleeding is heavy.",
    roman: "Bila wajah neelay nishan, masoorhon ya naak se khoon ka na rukna, ya bachay ka bohat peela aur thaka hona — khoon ke masle ki nishani ho sakti hai. Down syndrome walay bachon mein khoon ki bimariyon (leukemia samet) ka khatra zyada hota hai — aaj hi doctor ko dikhayein aur khoon ka mukammal test (CBC) karwayein. Khoon zyada beh raha ho to foran emergency jayein.",
    ur: "بلاوجہ نیلے نشان، مسوڑھوں یا ناک سے خون کا نہ رکنا، یا بچے کا بہت پیلا اور تھکا ہوا ہونا — خون کے مسئلے کی نشانی ہو سکتی ہے۔ ڈاؤن سنڈروم والے بچوں میں خون کی بیماریوں (لیوکیمیا سمیت) کا خطرہ زیادہ ہوتا ہے — آج ہی ڈاکٹر کو دکھائیں اور خون کا مکمل ٹیسٹ (سی بی سی) کروائیں۔ خون زیادہ بہہ رہا ہو تو فوراً ایمرجنسی جائیں۔",
  },
  unresponsive_dehydration: {
    en: "A baby who is very hard to wake, floppy and unresponsive, not feeding for many hours, or not passing urine needs emergency care NOW.",
    roman: "Agar bacha jaag nahi raha, bilkul dheela hai, kai ghanton se doodh nahi pi raha, ya peshab nahi kar raha — foran emergency le jayein.",
    ur: "اگر بچہ جاگ نہیں رہا، بالکل ڈھیلا ہے، کئی گھنٹوں سے دودھ نہیں پی رہا، یا پیشاب نہیں کر رہا — فوراً ایمرجنسی لے جائیں۔",
  },
  choking: {
    en: "If the child is choking and cannot cry, cough or breathe, call 1122 and start infant back blows/chest thrusts if you know how. Get emergency help NOW.",
    roman: "Agar bacha gala phansne ki wajah se ro, khans ya saans nahi le pa raha — foran 1122 call karein aur emergency help lein.",
    ur: "اگر بچہ گلا پھنسنے کی وجہ سے رو، کھانس یا سانس نہیں لے پا رہا — فوراً 1122 پر کال کریں اور ایمرجنسی مدد لیں۔",
  },
  newborn_jaundice: {
    en: "Yellow skin or eyes in the first 24 hours after birth is an emergency — the baby needs a blood test and possibly light treatment TODAY. Go to the hospital (children's emergency or neonatal unit) now.",
    roman: "Paidaish ke pehle 24 ghanton mein jild ya aankhon ka peela hona emergency hai — aaj hi khoon ka test aur shayad roshni ka ilaj chahiye. Abhi hospital ki emergency ya bachon ke ward jayein.",
    ur: "پیدائش کے پہلے 24 گھنٹوں میں جلد یا آنکھوں کا پیلا ہونا ایمرجنسی ہے — آج ہی خون کا ٹیسٹ اور شاید روشنی کا علاج چاہیے۔ ابھی ہسپتال کی ایمرجنسی یا نومولود وارڈ جائیں۔",
  },
  sepsis_signs: {
    en: "A rash that does not fade when you press a glass on it, cold clammy or blotchy skin, or a low temperature (below 36°C) can be signs of a serious infection. Go to the hospital emergency NOW.",
    roman: "Aisa daana jo glass dabane se gayab na ho, thandi chipchipi ya dhabbedar jild, ya kam temperature (36 se neeche) — yeh shadeed infection ki nishani ho sakti hai. Foran emergency jayein.",
    ur: "ایسے دانے جو گلاس دبانے سے غائب نہ ہوں، ٹھنڈی چپچپی یا دھبے دار جلد، یا کم درجہ حرارت (36 سے نیچے) — یہ شدید انفیکشن کی نشانی ہو سکتی ہے۔ فوراً ایمرجنسی جائیں۔",
  },
};

const HEADER = {
  en: "⚠️ This may be an EMERGENCY.",
  roman: "⚠️ Yeh EMERGENCY ho sakti hai.",
  ur: "⚠️ یہ ایمرجنسی ہو سکتی ہے۔",
};

const ACTION = {
  en: "Go to the nearest hospital emergency (children's emergency if possible) right now. Call Rescue 1122 for an ambulance (Edhi: 115). Take the baby's B-form/birth papers and any reports, but do not delay to find them.",
  roman: "Abhi qareeb tareen hospital ki emergency (ho sake to bachon ki emergency) jayein. Ambulance ke liye Rescue 1122 call karein (Edhi: 115). Kaghzaat dhoondne mein der na karein.",
  ur: "ابھی قریب ترین ہسپتال کی ایمرجنسی (ہو سکے تو بچوں کی ایمرجنسی) جائیں۔ ایمبولینس کے لیے ریسکیو 1122 پر کال کریں (ایدھی: 115)۔ کاغذات ڈھونڈنے میں دیر نہ کریں۔",
};

const SIGN_LABEL: Record<EmergencyCategory, { en: string; roman: string; ur: string }> = {
  breathing_heart: { en: "breathing trouble / blue colour / sweating during feeds", roman: "saans ka masla / neela rang / doodh peetay paseena", ur: "سانس کا مسئلہ / نیلا رنگ / دودھ پیتے پسینہ" },
  gut_obstruction: { en: "green vomit / swollen belly / no stool", roman: "hari ulti / pet phoolna / pakhana nahi", ur: "ہری الٹی / پیٹ پھولنا / پاخانہ نہیں" },
  infant_fever: { en: "fever in a young baby", roman: "chhotay bachay ko bukhar", ur: "چھوٹے بچے کو بخار" },
  seizure: { en: "fits / jerks / spasms", roman: "jhatke / daura", ur: "جھٹکے / دورہ" },
  neck_spine: { en: "neck pain / new weakness / change in walking", roman: "gardan dard / nayi kamzori / chalne mein farq", ur: "گردن درد / نئی کمزوری / چلنے میں فرق" },
  bleeding_blood: { en: "unusual bruising / bleeding / very pale", roman: "neelay nishan / khoon behna / bohat peela rang", ur: "نیلے نشان / خون بہنا / بہت پیلا رنگ" },
  unresponsive_dehydration: { en: "hard to wake / not feeding / no urine", roman: "jaag nahi raha / doodh nahi pi raha / peshab nahi", ur: "جاگ نہیں رہا / دودھ نہیں پی رہا / پیشاب نہیں" },
  choking: { en: "choking", roman: "gala phansna", ur: "گلا پھنسنا" },
  newborn_jaundice: { en: "yellow skin/eyes in the first day", roman: "pehle din peela rang", ur: "پہلے دن پیلا رنگ" },
  sepsis_signs: { en: "rash that does not fade / cold clammy skin / low temperature", roman: "na mitne wale daane / thandi jild / kam temperature", ur: "نہ مٹنے والے دانے / ٹھنڈی جلد / کم درجہ حرارت" },
};

/**
 * Deterministic "what to tell the doctor" briefing shown after the emergency message.
 * (We do not let a small local model improvise during an emergency.)
 */
// Translations of the individual rule labels, so the briefing lists only the signs actually detected.
const RULE_LABEL: Record<string, { roman: string; ur: string }> = {
  "blue/grey lips or skin": { roman: "hont ya jild neeli", ur: "ہونٹ یا جلد نیلی" },
  "difficulty breathing": { roman: "saans lene mein mushkil", ur: "سانس لینے میں مشکل" },
  "breathing very fast": { roman: "saans bohat tez", ur: "سانس بہت تیز" },
  "breathing 60 or more a minute": { roman: "ek minute mein 60 ya zyada saansein", ur: "ایک منٹ میں 60 یا زیادہ سانسیں" },
  "sweating and tiring during feeds": { roman: "doodh peetay paseena aur thakan", ur: "دودھ پیتے پسینہ اور تھکن" },
  "fast breathing with sweating or tiring during feeds": { roman: "tez saans ke saath doodh peetay paseena ya thakan", ur: "تیز سانس کے ساتھ دودھ پیتے پسینہ یا تھکن" },
  "green / bile vomiting": { roman: "hari ulti", ur: "ہری الٹی" },
  "swollen hard belly with vomiting, no stool or pain": { roman: "pet phoola ya sakht, saath ulti, pakhana nahi ya dard", ur: "پیٹ پھولا یا سخت، ساتھ الٹی، پاخانہ نہیں یا درد" },
  "newborn not passing stool": { roman: "pakhana nahi aaya", ur: "پاخانہ نہیں آیا" },
  "newborn not passing stool (from child profile)": { roman: "naye bachay ne pakhana nahi kiya", ur: "نومولود نے پاخانہ نہیں کیا" },
  "fever in a young baby": { roman: "chhotay bachay ko bukhar", ur: "چھوٹے بچے کو بخار" },
  "very high fever": { roman: "bohat tez bukhar", ur: "بہت تیز بخار" },
  "fever under 3 months (from child profile)": { roman: "3 mahine se kam umar mein bukhar", ur: "تین مہینے سے کم عمر میں بخار" },
  "seizure / fits / spasms": { roman: "jhatke ya daura", ur: "جھٹکے یا دورہ" },
  "neck pain with weakness / walking change": { roman: "gardan dard, kamzori ya chalne mein farq", ur: "گردن درد، کمزوری یا چلنے میں فرق" },
  "unusual bruising / bleeding / very pale": { roman: "neelay nishan, khoon ya bohat peela rang", ur: "نیلے نشان، خون یا بہت پیلا رنگ" },
  "hard to wake / unresponsive / not feeding": { roman: "jaag nahi raha ya doodh nahi pi raha", ur: "جاگ نہیں رہا یا دودھ نہیں پی رہا" },
  "choking": { roman: "gala phansna", ur: "گلا پھنسنا" },
  "yellow skin/eyes in the first day": { roman: "pehle din peela rang", ur: "پہلے دن پیلا رنگ" },
  "rash that does not fade / cold clammy / low temperature": { roman: "na mitne wale daane, thandi jild ya kam temperature", ur: "نہ مٹنے والے دانے، ٹھنڈی جلد یا کم درجہ حرارت" },
  // Photo findings that can raise an emergency (see lib/agent/vision.ts)
  "photo (AI): blue or grey colour of lips/face": { roman: "photo mein hont/chehra neela lag raha hai (AI ne dekha)", ur: "تصویر میں ہونٹ یا چہرہ نیلا لگ رہا ہے (اے آئی نے دیکھا)" },
  "photo (AI): chest or ribs pulling in with breaths": { roman: "photo mein saans ke saath pasliyan andar ja rahi hain (AI ne dekha)", ur: "تصویر میں سانس کے ساتھ پسلیاں اندر جا رہی ہیں (اے آئی نے دیکھا)" },
};

export function doctorBriefing(result: TriageResult, lang: Lang, ageText?: string | null): string {
  const labels = result.matched.length ? result.matched : result.categories.map((c) => SIGN_LABEL[c].en);
  const signs = [...new Set(labels.map((l) => (lang === "en" ? l : RULE_LABEL[l]?.[lang] || l)))].join(lang === "ur" ? "، " : "; ");
  if (lang === "ur") {
    return `ڈاکٹر کو یہ بتائیں: «میرے بچے کو ڈاؤن سنڈروم ہے${ageText ? `، عمر ${ageText}` : ""}۔ علامات: ${signs}۔ یہ کب شروع ہوئیں: …»\nاگر پہلے دل کا اسکین (Echo) یا کوئی رپورٹ ہوئی ہے تو ساتھ لے جائیں۔ راستے میں بچے کو گرم رکھیں اور کچھ زبردستی نہ کھلائیں۔`;
  }
  if (lang === "roman") {
    return `Doctor ko yeh batayein: "Mere bachay ko Down syndrome hai${ageText ? `, umar ${ageText}` : ""}. Alamaat: ${signs}. Yeh kab shuru huin: …"\nAgar pehle Echo ya koi report hui hai to saath le jayein. Raste mein bachay ko garam rakhein aur zabardasti kuch na khilayein.`;
  }
  return `Tell the doctor: "My baby has Down syndrome${ageText ? `, age ${ageText}` : ""}. Signs: ${signs}. They started: …"\nBring any heart scan (echo) or other reports if you have them. Keep the baby warm on the way and do not force feeds.`;
}

export function emergencyMessage(result: TriageResult, lang: Lang): string {
  const parts = [HEADER[lang]];
  for (const c of result.categories) parts.push(CAT_TEXT[c][lang]);
  parts.push(ACTION[lang]);
  return parts.join("\n\n");
}

/** Specialist most relevant to each emergency category (for directory cards). */
export const CATEGORY_SPECIALTY: Record<EmergencyCategory, string> = {
  breathing_heart: "pediatric_cardiology",
  gut_obstruction: "pediatric_surgery",
  infant_fever: "pediatrics",
  seizure: "pediatric_neurology",
  neck_spine: "pediatrics",
  bleeding_blood: "hematology_oncology",
  unresponsive_dehydration: "pediatrics",
  choking: "pediatrics",
  newborn_jaundice: "neonatal_icu",
  sepsis_signs: "pediatrics",
};
