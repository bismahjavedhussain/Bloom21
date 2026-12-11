import type { Lang } from "./lang";

/**
 * Rules-first emergency triage. Deterministic, fast, and always runs before the LLM.
 * A rule match ALWAYS produces an emergency response; the LLM can only add urgency, never remove it.
 * Patterns cover English, Roman Urdu (with common spelling variants) and Urdu script.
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
}

type Rule = { cat: EmergencyCategory; any?: RegExp[]; all?: RegExp[][]; label: string };

const R = (s: string) => new RegExp(s, "i");

// Reusable fragments
const FEED = "(feed|feeding|breastfe|drink|drinking|milk|doodh|dudh|dood|pee?t[ae]y?|peete|pilat|پیت|پلات|دودھ|فیڈ)";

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
  { cat: "breathing_heart", label: "difficulty breathing", any: [
    R("\\b(can'?t|cannot|unable to|struggling to|difficult(y)? (to )?|hard to|trouble) breath"),
    R("\\bbreath(ing)?\\b.{0,25}\\b(fast|rapid|hard|heavy|noisy|difficult|labou?red|stopp|pause|grunt)"),
    R("\\b(fast|rapid|hard|heavy|labou?red)\\s+breath"),
    // "not breathing", "stopped breathing" (found 2026-12-11: only "breathing has stopped" was caught), but not
    // "not breathing fast", which is a parent describing calm breathing.
    R("\\b(not|isn'?t|is not|wasn'?t|was not|stopped|stops|has stopped|had stopped|no longer)\\s+(really\\s+|properly\\s+)?breath(e|es|ing)?\\b(?!\\s+(fast|quickly|rapidly|so fast|that fast|too fast|hard|heavily|noisily|through))"),
    R("\\b(gasp|grunting|chest (is )?(pulling|sinking|caving)|ribs? (pull|show|sink)|retraction|nostrils? flar)"),
    R("\\b(sans|saans|saas|saans?)\\b.{0,30}\\b(tez|tezz|phool|phul|ruk|rukh|mushkil|nahi|nai|nahin|ukhar|ukhr|khinch|atak|band)"),
    R("\\b(tez|mushkil|ukhri|ukhra|phooli|phooli hui|ruk ruk)\\b.{0,20}\\b(sans|saans|saas)"),
    R("\\b(pasli|pasliyan|pasliyaan|seena|sina)\\b.{0,30}\\b(andar|chal|khinch|dhans|beth|baith)"),
    /سانس.{0,30}(تیز|پھول|رک|مشکل|نہیں|اکھڑ|کھنچ|اٹک|بند)/,
    /(تیز|مشکل|اکھڑی|اکھڑا|پھولی).{0,20}سانس/,
    /(پسلی|پسلیاں|سینہ).{0,30}(اندر|چل|کھنچ|دھنس)/,
  ]},
  { cat: "breathing_heart", label: "sweating / tiring during feeds", all: [
    [R("\\b(sweat|sweating|sweaty|paseen|pasee?na|pasina|paseenay|pasinay|tired|exhaust|thak|thakk)"), /(پسین|تھک)/],
    [R(FEED), /(دودھ|پیت|پلات|فیڈ)/],
  ]},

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
  { cat: "gut_obstruction", label: "swollen hard belly", any: [
    R("\\b(swollen|bloated|distended|hard|tight)\\b.{0,15}\\b(belly|tummy|stomach|abdomen)"),
    R("\\b(pet|paet|pait|pate)\\b.{0,20}\\b(phool|phul|phula|phoola|sakht|tight|tait)"),
    /پیٹ.{0,20}(پھول|سخت)/,
  ]},
  { cat: "gut_obstruction", label: "newborn not passing stool", all: [
    [
      R("\\b(no|not|hasn'?t|has not|hasnt|without|never)\\b.{0,20}\\b(poo|poop|pooped|stool|bowel|meconium|passed (a )?stool|dirty nappy|dirty diaper)"),
      R("\\b(potty|pakhana|pakhaana|paxana|latrine)\\b.{0,25}\\b(nahi|nai|nahin|nhi)\\b"),
      /(پاخانہ|پوٹی|ٹٹی|اجابت).{0,25}(نہیں|نہ)/,
    ],
    [
      R("\\b(newborn|new born|since birth|born|birth|meconium|48 ?h|24 ?h|(1|2|one|two) days?|paida|peda|janam)\\b"),
      /(پیدائش|پیدا|نومولود|جنم)/,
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
  { cat: "neck_spine", label: "neck pain with weakness / walking change", any: [
    R("\\b(neck)\\b.{0,40}\\b(pain|stiff|tilt|weak|numb|injur|fell|fall)"),
    R("\\b(suddenly|sudden|stopped)\\b.{0,25}\\b(can'?t walk|cannot walk|not walking|limp|weak (arm|leg)|clumsy|lost bladder|wetting again)"),
    R("\\b(gardan|gardn)\\b.{0,30}\\b(dard|akar|akad|tehri|terhi|kamzor|gir)"),
    R("\\b(achanak)\\b.{0,30}\\b(chalna band|chal nahi|kamzor|lang)"),
    /گردن.{0,30}(درد|اکڑ|ٹیڑھی|کمزور|گر)/,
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
  const cats = new Set<EmergencyCategory>();
  const matched: string[] = [];
  for (const rule of RULES) {
    let hit = false;
    if (rule.any) hit = rule.any.some((r) => r.test(t));
    if (!hit && rule.all) hit = rule.all.every((group) => group.some((r) => r.test(t)));
    if (hit) { cats.add(rule.cat); matched.push(rule.label); }
  }
  // Any fever in a registered baby under 3 months is an emergency.
  if (!cats.has("infant_fever") && childAgeMonths != null && childAgeMonths < 3 &&
      (/\b(fever|temperature|bukhar|bukhaar|garam)\b/i.test(t) || /بخار/.test(t))) {
    cats.add("infant_fever"); matched.push("fever under 3 months (from child profile)");
  }
  if (cats.size) return { level: "emergency", categories: [...cats], matched, source: "rules" };
  return { level: "none", categories: [], matched: [], source: "none" };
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
  "difficulty breathing": { roman: "saans tez ya mushkil", ur: "سانس تیز یا مشکل" },
  "sweating / tiring during feeds": { roman: "doodh peetay paseena ya thakan", ur: "دودھ پیتے پسینہ یا تھکن" },
  "green / bile vomiting": { roman: "hari ulti", ur: "ہری الٹی" },
  "swollen hard belly": { roman: "pet phoola ya sakht", ur: "پیٹ پھولا یا سخت" },
  "newborn not passing stool": { roman: "pakhana nahi aaya", ur: "پاخانہ نہیں آیا" },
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
