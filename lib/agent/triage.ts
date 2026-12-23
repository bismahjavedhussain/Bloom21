import type { Lang } from "./lang";
import { formatAge } from "../care/schedule";
import {
  BELLY_SWOLLEN, BREATH_FAST, CHOKE_SEVERE, FEED_CHOKE, FEED_RE, FEED_SWEAT, FEED_TIRED, NO_STOOL,
  ageWords, breathCount, floppy, forRules, isInfoQuestion, isWhetherQuestion, matchesAny, notFeeding, statedAge,
} from "./signs";
import { asksToPrevent, dropElectricJolt, injuriesIn, INJURIES, type InjuryCategory } from "./injuries";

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
 *      vomiting, no poo or pain, fever under 3 months, very hard to wake, not feeding at all, newly floppy, a rash that
 *      doesn't fade; and accidents (injuries.ts): something dangerous swallowed, a head injury with vomiting or
 *      drowsiness, a large, deep or facial burn, a child who was under water, an electric shock.
 *   2. CHECK NOW, DOCTOR TODAY (lib/agent/warnings.ts, fixed text + a helpful answer): signs a parent can check or
 *      ease at home first: "fast" breathing or "is it too fast?" (count for a minute), sweating OR tiring during
 *      feeds, a tight or swollen tummy alone, coughing or choking on milk, a small burn, a bump on the head.
 *   3. A QUESTION ABOUT a danger sign ("what do infantile spasms look like?", "are babies with Down syndrome more
 *      likely to have seizures?"): a normal, helpful answer that opens with one fixed line, "if this is happening
 *      right now, go to the hospital or call 1122" (TriageResult.asked, ifNowMessage). "How do I help a choking
 *      baby?" asks for help, not about signs: it keeps the fixed first aid. "She's floppy, how do I help her sit?" is
 *      about the low muscle tone of Down syndrome: an answer too, with the same fixed line.
 * One rule names ONE sign: its label is what "Tell the doctor" says and what staff see, so it must be true (QA report,
 * 2026-12-23: "hard to wake / unresponsive / not feeding" was told to a doctor about a baby who was only not feeding).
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
  | "sepsis_signs"
  | InjuryCategory;

export interface TriageResult {
  level: "emergency" | "urgent" | "none";
  categories: EmergencyCategory[];
  matched: string[];
  source: "rules" | "llm" | "vision" | "none";
  /** A question ABOUT these danger signs, not a report (tier 3 above): the answer opens with ifNowMessage. */
  asked?: EmergencyCategory[];
}

/** any: one pattern is enough; all: one from every group; when: a reading that needs more than a pattern (signs.ts). */
type Rule = { cat: EmergencyCategory; any?: RegExp[]; all?: RegExp[][]; when?: (t: string, ageMonths: number | null) => boolean; label: string };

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
    R("\\b(not|isn'?t|is not|wasn'?t|was not|stopped|stops|has stopped|had stopped|no longer)\\s+(really\\s+|properly\\s+)?breath(e|es|ing)?\\b(?!\\s+(fast|quickly|rapidly|so fast|that fast|too fast|hard|heavily|noisily|through)(?!\\s+(help|please|pls|come|call)))"),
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
  { cat: "gut_obstruction", label: "green vomit", any: [
    R("\\b(green|bile|bilious|yellow-green|dark green)\\b.{0,25}\\b(vomit|throw|spit|sick|puke)"),
    R("\\b(vomit|vomited|vomiting|throwing up|threw up|thrown up|spit up|spitting up|brought up)\\b.{0,25}\\b(green|bile|bilious)"),
    R("\\b(hari|hara|sabz|sabaz|hare)\\b.{0,20}\\b(ulti|ultee|qai|qay|qey|ultiyan)"),
    R("\\b(ulti|ultee|qai|qay|ultiyan)\\b.{0,20}\\b(hari|hara|sabz|hare)"),
    /(ہری|ہرا|سبز).{0,20}(الٹی|قے|قئے)/,
    /(الٹی|قے|قئے).{0,20}(ہری|ہرا|سبز)/,
  ]},
  { cat: "gut_obstruction", label: "forceful vomiting", any: [R("\\b(projectile|forceful|every feed)\\b.{0,20}\\b(vomit)")] },
  // A swollen or hard belly WITH vomiting, no poo, pain or not feeding. A tight or swollen tummy alone is tier 2
  // (warnings.ts "tummy": wind and constipation are the usual causes, and the fixed text says when to go now).
  { cat: "gut_obstruction", label: "swollen or hard belly with vomiting", all: [BELLY_SWOLLEN, [
    R("\\b(vomit\\w*|throw\\w* up|threw up|thrown up|being sick|puk\\w*|ulti\\w*|qai|qay)\\b"), /(الٹی|قے)/,
  ]]},
  { cat: "gut_obstruction", label: "swollen or hard belly with crying or pain", all: [BELLY_SWOLLEN, [
    R("\\b(cry\\w*|scream\\w*|in pain|painful|pain|ro raha|ro rahi|rota|roti|cheekh\\w*|dard)\\b"), /(رو رہا|رو رہی|روتا|روتی|درد)/,
  ]]},
  { cat: "gut_obstruction", label: "swollen or hard belly, not feeding or very sleepy", all: [BELLY_SWOLLEN, [
    R("\\b(won'?t feed|not feeding|refus\\w*|very sleepy|doodh nahi)\\b"), /دودھ نہیں/,
  ]]},
  { cat: "gut_obstruction", label: "swollen or hard belly and no stool", all: [BELLY_SWOLLEN, NO_STOOL] },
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
      R("\\b(under|below|less than) (3|three) months?\\b"), R("\\b(3|teen|tin) (mahin\\w*|maah?) se (kam|chh?ot\\w*)"), /(3|تین)\s*(ماہ|مہینے|مہینوں) سے (کم|چھوٹ)/,
      /(نومولود|پیدا|(\d|ایک|دو|تین|چار).{0,3}(دن|ہفت|مہین|ماہ).{0,3}(کا|کی|کے))/,
    ],
  ]},
  { cat: "infant_fever", label: "very high fever", any: [
    R("\\b(10[4-9]|4[0-2](\\.\\d)?\\s*(c|°c|degree))"),
    R("\\b(bohat|bahut|bht|tez|shadeed)\\b.{0,10}\\b(bukhar|bukhaar)\\b.{0,30}\\b(nahi utar|nai utar|kam nahi)"),
  ]},

  // ---- Seizure ----
  { cat: "seizure", label: "a fit (seizure)", any: [
    R("\\b(seizure|seizing|convuls|epilep)"),
    R("\\b(having|had|has|a|getting|gets) (a )?(fits?|fitting)\\b"),
    R("\\bdo fits\\b"), // "what do fits look like?": always a question, so she gets help and the fixed 1122 line
    R("\\b(daura|dora|dauray|mirgi)"), /(دورہ|دورے|مرگی)/,
  ]},
  { cat: "seizure", label: "jerking or spasms", any: [R("\\b(spasms?\\b|jerking|jerks|twitching|jhatk|jhatkay|jhatke|jhatkey)"), /جھٹک/] },
  { cat: "seizure", label: "the body stiffening", any: [R("\\b(stiffen|akar|akad)"), /اکڑ/] },
  { cat: "seizure", label: "eyes rolling", any: [R("\\beyes (are )?(rolling|rolled)|\\baankh\\w*\\s+(ghoom|ulat)"), /آنکھیں (الٹ|گھوم)/] },

  // ---- Neck / spine (atlanto-axial instability) ----
  // A "weak neck" in a baby is low muscle tone (head control: "when will he hold his head up?"), not this; the new
  // weakness that matters is in the arms or legs (the second pattern).
  { cat: "neck_spine", label: "neck pain or injury", any: [
    R("\\b(neck)\\b.{0,40}\\b(pain|stiff|tilt|numb|injur|fell|fall|hurt)"),
    R("\\b(stiff|sore|painful|injured|twisted|hurt)\\s+(his |her |the )?neck\\b"),
    R("\\b(gardan|gardn)\\b.{0,30}\\b(dard|akar|akad|tehri|terhi|gir)"),
    /گردن.{0,30}(درد|اکڑ|ٹیڑھی|گر)/,
  ]},
  { cat: "neck_spine", label: "sudden weakness or change in walking", any: [
    R("\\b(suddenly|sudden|stopped)\\b.{0,25}\\b(can'?t walk|cannot walk|not walking|limp|weak (arm|leg)|clumsy|lost bladder|wetting again)"),
    R("\\blimping\\b"),
    R("\\b(achanak)\\b.{0,30}\\b(chalna band|chal nahi|kamzor|lang)"),
    /اچانک.{0,30}(چلنا بند|چل نہیں|کمزور)/,
  ]},

  // ---- Bleeding / blood disorders (TAM / leukemia) ----
  { cat: "bleeding_blood", label: "unusual bruises, spots or bleeding", any: [
    R("\\b(unexplained|unusual|lots of|many|strange)\\b.{0,15}\\b(bruis|bleed|red spots|purple spots|petechi)"),
    R("\\b(neel|neelay)\\b.{0,15}\\b(nishan|nishaan|daag|dhabbe|par)"), /نیل.{0,15}(نشان|داغ|دھبے)/,
  ]},
  { cat: "bleeding_blood", label: "bleeding", any: [
    R("\\b(bleeding)\\b.{0,25}\\b(won'?t stop|not stopping|from (nose|gums)|a lot)"),
    R("\\b(blood)\\b.{0,20}\\b(in (vomit|stool|poo|urine)|vomit)"),
    R("\\b(khoon)\\b.{0,25}\\b(ruk nahi|band nahi|ulti|pakhane|nikal)"), /خون.{0,25}(رک نہیں|بند نہیں|الٹی|نکل)/,
  ]},
  { cat: "bleeding_blood", label: "very pale", any: [R("\\b(very|extremely)\\s+pale\\b"), R("\\brang\\b.{0,10}\\bzard\\b"), /رنگ.{0,10}زرد/] },

  // ---- Unresponsive / not feeding / dehydration ----
  { cat: "unresponsive_dehydration", label: "very hard to wake", any: [
    R("\\b(won'?t|will not|can'?t|cannot|not|hard to|difficult to|hardly|barely)\\b.{0,10}\\b(wake|waking)"),
    R("\\b(uth|uthta|uthti|jaagta|jagta|jaagti|jagti)\\b\\s*(bhi)?\\s*(nahi|nai|nahin)\\b"),
    R("\\b(uthta nahi|uthti nahi|jaag nahi|jagta nahi|jagti nahi)"), R("\\bmushkil se (uth|ja+g)"),
    /نہیں\s*(جاگ|اٹھ)/, /(اٹھتا|اٹھتی|جاگتا|جاگتی) نہیں/, /مشکل سے (جاگ|اٹھ)/,
  ]},
  { cat: "unresponsive_dehydration", label: "not responding or not moving", any: [
    R("\\b(won'?t|will not|can'?t|cannot|not|hard to|difficult to|hardly|barely)\\b.{0,10}\\brespond"),
    R("\\b(unconscious|unresponsive|lifeless|passed out|fainted|not moving)"),
    R("\\b(behosh|behoshi|be hosh|hil nahi|hilta nahi)"), /(بے ہوش|بیہوش|ہلتا نہیں)/,
  ]},
  { cat: "unresponsive_dehydration", label: "very drowsy or weak", any: [R("\\bbilkul sust"), /بالکل سست/] },
  // Newly floppy, or said on its own; the low muscle tone of Down syndrome is a question for Sage (signs.ts floppy)
  { cat: "unresponsive_dehydration", label: "floppy or limp", any: [R("\\blimp\\b(?!ing)")], when: (t) => floppy(t) === "now" },
  { cat: "unresponsive_dehydration", label: "not feeding", any: [
    R("\\b(not|hasn'?t|has not|didn'?t)\\b.{0,15}\\b(fed|feed|feeding|drunk|drank|taken milk)\\b.{0,30}\\b(yesterday|since|all day|hours|day)"),
    R("\\b(not|isn'?t|hasn'?t|refus\\w*|stopped)\\b.{0,15}\\b(feed|feeding|drinking|eating|taking milk)\\b.{0,40}\\b(day|hours|hrs|since|all day)"),
    R("\\b(kal|subah|raat|\\d+\\s*ghant\\w*)\\s*se\\b.{0,30}\\b(doodh|dudh|feed)\\b.{0,15}\\b(nahi|nai|nahin)\\b"),
    R("\\b(doodh|dudh|feed)\\b.{0,25}\\b(nahi|nai|nahin|band)\\b.{0,25}\\b(pi|pee|pita|peeta|piti|peeti|le|leta|leti|raha|rahi)\\b.{0,30}\\b(din|ghant|subah|kal|raat)"),
    /(کل|صبح|رات|گھنٹ\S*)\s*سے.{0,25}دودھ.{0,10}نہیں/, /دودھ.{0,25}(نہیں|بند).{0,40}(دن|گھنٹ|صبح|کل|رات)/,
  ], when: notFeeding },
  { cat: "unresponsive_dehydration", label: "no urine", any: [
    R("\\b(no|not)\\b.{0,10}\\b(wet (nappy|nappies|diaper|diapers)|urine|pee|peed)\\b"),
    R("\\b(peshab|pishab|susu)\\b.{0,20}\\b(nahi|nai|nahin|band)"), /پیشاب.{0,20}(نہیں|بند)/,
  ]},

  // ---- Choking ----
  { cat: "choking", label: "choking", any: [
    R("\\b(chok|choking|choked|something stuck in (his|her|the) throat)"),
    // "a grape is stuck in his throat", "he can't cough" (missed until 2026-12-23); "food gets stuck" is a habit, not now
    R("(^|[.,;!?]\\s*|\\b(?!(gets?|getting|always|sometimes)\\s)\\w+\\s+)stuck in (his|her|the|my \\w+'?s?) (throat|windpipe|airway)"),
    R("\\b(can'?t|cannot|can not|unable to) cough\\b"),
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
  { cat: "sepsis_signs", label: "a rash that does not fade", any: [
    R("\\brash\\b.{0,40}\\b(doesn'?t|does not|won'?t|not) (fade|go away when pressed|disappear)"), R("\\b(glass test|tumbler test)\\b"),
  ]},
  { cat: "sepsis_signs", label: "cold, clammy or blotchy skin", any: [
    R("\\b(cold|clammy|icy)\\b.{0,20}\\b(clammy|mottled|blotchy|floppy|limp)\\b"),
    R("\\b(thanda|thandi|thanday)\\b.{0,25}\\b(dheela|dheeli|sust|neela|neeli|paseena)\\b"), /(ٹھنڈا|ٹھنڈی).{0,25}(ڈھیلا|ڈھیلی|سست|نیلا|پسینہ)/,
  ]},
  { cat: "sepsis_signs", label: "low temperature", any: [
    R("\\btemperature\\b.{0,20}\\b(below|under|less than)\\s*36\\b"), R("\\b3[45](\\.\\d)?\\s*(°\\s*c|c|degrees?)\\b"),
  ]},
];

/** Known from the child's profile, not from the message: "Tell the doctor" then gives the profile's age. */
const PROFILE_FEVER = "fever in a baby under 3 months";

export function triageRules(text: string, childAgeMonths?: number | null): TriageResult {
  // Curly apostrophes evened out; the parent's own tiredness, "I can't tell" and "no, not blue" taken out (signs.ts).
  const t = forRules(text);
  const age = statedAge(text)?.months ?? childAgeMonths ?? null;
  const hits: { cat: EmergencyCategory; label: string }[] = [];
  for (const rule of RULES) {
    const s = rule.cat === "seizure" ? dropElectricJolt(t) : t; // "bijli ka jhatka" is an electric shock, not a fit
    const hit = !!rule.any?.some((r) => r.test(s)) || !!rule.all?.every((group) => group.some((r) => r.test(s))) || !!rule.when?.(s, age);
    if (hit) hits.push({ cat: rule.cat, label: rule.label });
  }
  // Accidents (injuries.ts). Asking how to prevent one is a question (tier 3), like asking about a sign.
  const accidents = injuriesIn(t).now;
  if (!hits.length && accidents.length && asksToPrevent(t)) return { level: "none", categories: [], matched: [], source: "none", asked: accidents.map((a) => a.cat) };
  for (const a of accidents) for (const label of a.labels) hits.push({ cat: a.cat, label });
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
    hits.push({ cat: "infant_fever", label: PROFILE_FEVER });
  }
  // No poo in a registered baby in the first week: a newborn not passing stool.
  if (!hits.some((h) => h.label === "newborn not passing stool") && childAgeMonths != null && childAgeMonths < 0.25 && matchesAny(NO_STOOL, t)) {
    hits.push({ cat: "gut_obstruction", label: "newborn not passing stool" });
  }
  // A question ABOUT danger signs, with nothing saying they are happening to this child now: a helpful answer that
  // opens with the fixed "if this is happening right now" line (tier 3). ("How do I help a choking baby?" is not such a
  // question: asking for help is not in signs.ts's list, so it keeps the fixed first aid.)
  if (hits.length && isInfoQuestion(t)) return { level: "none", categories: [], matched: [], source: "none", asked: [...new Set(hits.map((h) => h.cat))] };
  if (!hits.length && floppy(t) === "tone") return { level: "none", categories: [], matched: [], source: "none", asked: ["unresponsive_dehydration"] };
  if (hits.length) return { level: "emergency", categories: [...new Set(hits.map((h) => h.cat))], matched: [...new Set(hits.map((h) => h.label))], source: "rules" };
  return { level: "none", categories: [], matched: [], source: "none" };
}

const IF_NOW = {
  en: (signs: string) => `If your child has any of these signs right now (${signs}), go to the hospital now or call 1122.`,
  roman: (signs: string) => `Agar bachay mein yeh alamaat abhi hain (${signs}), to abhi hospital jayein ya 1122 par call karein.`,
  ur: (signs: string) => `اگر بچے میں یہ علامات ابھی ہیں (${signs})، تو ابھی ہسپتال جائیں یا 1122 پر کال کریں۔`,
};

const IF_HAPPENED = {
  en: (what: string) => `If this has happened to your child (${what}), go to the hospital now or call 1122.`,
  roman: (what: string) => `Agar bachay ke saath yeh ho chuka hai (${what}), to abhi hospital jayein ya 1122 par call karein.`,
  ur: (what: string) => `اگر بچے کے ساتھ یہ ہو چکا ہے (${what})، تو ابھی ہسپتال جائیں یا 1122 پر کال کریں۔`,
};
const isInjury = (c: EmergencyCategory) => (INJURIES as readonly string[]).includes(c);

/** The fixed line for a question about danger signs or accidents (TriageResult.asked): when it is happening, go now. */
export function ifNowMessage(asked: EmergencyCategory[], lang: Lang): string {
  return (asked.every(isInjury) ? IF_HAPPENED : IF_NOW)[lang](asked.map((c) => SIGN_LABEL[c][lang]).join(lang === "ur" ? "؛ " : "; "));
}

// A fever said of the child. ("hot" or "garam" alone may be the weather, the milk or the bath.)
const FEVER_SAID = [
  R("\\b(fever|feverish|bukhar|bukhaar|bukhr)\\b"), /بخار/,
  R("\\b(he|she|baby|son|daughter|child|kid|body|head|forehead|skin)\\b.{0,12}\\b(is|feels?|felt|gets|got|was)\\s+(very |so |really |quite |too |a bit )?(hot|burning)\\b"),
  R("\\b(jism|badan|matha|sar)\\b.{0,12}\\bgaram\\b"), /(جسم|بدن|ماتھا|پیشانی|سر).{0,12}گرم/,
];
const FEVER_NO_AGE: Record<Lang, string> = {
  en: "If your baby is under 3 months old, any fever of 38°C or more is an emergency: go to the hospital now or call 1122.",
  roman: "Agar bacha 3 mahine se chhota hai to 38°C ya is se zyada bukhar emergency hai: abhi hospital jayein ya 1122 par call karein.",
  ur: "اگر بچہ 3 ماہ سے چھوٹا ہے تو 38°C یا اس سے زیادہ بخار ایمرجنسی ہے: ابھی ہسپتال جائیں یا 1122 پر کال کریں۔",
};

/** The same lines, for followup.ts: they can come after a question of Sage's, which is still the last thing she asked. */
export const FEVER_LINES = Object.values(FEVER_NO_AGE);

/**
 * A fever when nobody has said how old the child is (no age in the message, no registered child): the fixed line about
 * babies under 3 months, else "". The model gave good fever advice and asked the age, but left this out (2026-12-23).
 */
export function feverLine(text: string, ageMonths: number | null | undefined, lang: Lang): string {
  return ageMonths == null && !statedAge(text) && matchesAny(FEVER_SAID, forRules(text)) ? FEVER_NO_AGE[lang] : "";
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
  // Accidents: the first aid follows the pages named in injuries.ts (NHS, Great Ormond Street, AAP). To be reviewed by a doctor.
  swallowed_poison: {
    en: "A child who has swallowed, or may have swallowed, a battery, magnet, medicine, bleach, kerosene or poison needs the hospital NOW, even with no sign yet. Do not make the child vomit, and give nothing to eat or drink. Take the packet or bottle, or another one like it, with you.",
    roman: "Bachay ne battery (cell), magnet, dawai, bleach, mitti ka tel ya koi zeher nigal liya ho, ya sirf shak ho, to ABHI hospital le jayein, chahe abhi koi alamat nazar na aaye. Ulti na karwayein, aur khane peene ko kuch na dein. Us cheez ka packet ya bottle, ya waisi hi doosri cheez, saath le jayein.",
    ur: "بچے نے بیٹری (سیل)، مقناطیس، دوا، بلیچ، مٹی کا تیل یا کوئی زہر نگل لیا ہو، یا صرف شک ہو، تو ابھی ہسپتال لے جائیں، چاہے ابھی کوئی علامت نظر نہ آئے۔ الٹی نہ کروائیں، اور کھانے پینے کو کچھ نہ دیں۔ اس چیز کا پیکٹ یا بوتل، یا ویسی ہی دوسری چیز، ساتھ لے جائیں۔",
  },
  head_injury: {
    en: "After a blow to the head or a fall, vomiting, drowsiness, confusion, a fit, new weakness, trouble seeing, or a fall from more than 1 metre or 5 stairs can mean a serious injury. Keep the child still with the neck straight (the neck bones can be less steady in Down syndrome) and get emergency care NOW.",
    roman: "Sar par chot ya girne ke baad ulti, ghunoodgi, uljhan, daura, nayi kamzori, dekhne mein mushkil, ya 1 meter ya 5 seerhiyon se zyada oonchai se girna shadeed chot ki nishani ho sakti hai. Bachay ko hilne na dein aur gardan seedhi rakhein (Down syndrome mein gardan ki haddiyan kam mazboot ho sakti hain), aur ABHI emergency ilaj karwayein.",
    ur: "سر پر چوٹ یا گرنے کے بعد الٹی، غنودگی، الجھن، دورہ، نئی کمزوری، دیکھنے میں مشکل، یا 1 میٹر یا 5 سیڑھیوں سے زیادہ اونچائی سے گرنا شدید چوٹ کی نشانی ہو سکتی ہے۔ بچے کو ہلنے نہ دیں اور گردن سیدھی رکھیں (ڈاؤن سنڈروم میں گردن کی ہڈیاں کم مضبوط ہو سکتی ہیں)، اور ابھی ایمرجنسی علاج کروائیں۔",
  },
  burn: {
    en: "A large, deep or blistered burn, a burn on the face, neck, genitals or bottom, or one from fire, chemicals or electricity needs the hospital. First hold the burn under cool running water for 20 minutes, then go NOW. Put nothing on it: no ice, toothpaste, oil, butter or cream. Don't burst blisters. Take off clothing or jewellery near it, but nothing that is stuck to the skin. Lay clean cling film over it, not wrapped tight.",
    roman: "Bara, gehra ya chhalon wala jalna, chehre, gardan, sharmgah ya kulhon par jalna, ya aag, chemical ya bijli se jalna: is ke liye hospital zaroori hai. Pehle jali hui jagah 20 minute thanday behte paani ke neeche rakhein, phir ABHI jayein. Us par kuch na lagayein: baraf, toothpaste, tel, makhan ya cream nahi. Chhalay na phorein. Us ke aas paas se kapray ya zewar utaar dein, lekin jo jild se chipka ho use na kheenchein. Upar saaf plastic wrap rakhein, kas kar na lapetein.",
    ur: "بڑا، گہرا یا چھالوں والا جلنا، چہرے، گردن، شرمگاہ یا کولہوں پر جلنا، یا آگ، کیمیکل یا بجلی سے جلنا: اس کے لیے ہسپتال ضروری ہے۔ پہلے جلی ہوئی جگہ 20 منٹ ٹھنڈے بہتے پانی کے نیچے رکھیں، پھر ابھی جائیں۔ اس پر کچھ نہ لگائیں: برف، ٹوتھ پیسٹ، تیل، مکھن یا کریم نہیں۔ چھالے نہ پھوڑیں۔ اس کے آس پاس سے کپڑے یا زیور اتار دیں، لیکن جو جلد سے چپکا ہو اسے نہ کھینچیں۔ اوپر صاف پلاسٹک ریپ رکھیں، کس کر نہ لپیٹیں۔",
  },
  drowning: {
    en: "A child who was under water needs the hospital NOW, even if they seem well again: breathing trouble can start later. If the child is not breathing, call 1122 and start CPR if you know how.",
    roman: "Jo bacha paani mein dooba ho use ABHI hospital le jayein, chahe ab koi alamat nazar na aaye: saans ki takleef baad mein bhi shuru ho sakti hai. Agar bacha saans nahi le raha to 1122 par call karein, aur aata ho to CPR shuru karein.",
    ur: "جو بچہ پانی میں ڈوبا ہو اسے ابھی ہسپتال لے جائیں، چاہے اب کوئی علامت نظر نہ آئے: سانس کی تکلیف بعد میں بھی شروع ہو سکتی ہے۔ اگر بچہ سانس نہیں لے رہا تو 1122 پر کال کریں، اور آتا ہو تو سی پی آر شروع کریں۔",
  },
  electric_shock: {
    en: "If the child is still touching the wire or socket, switch off the power at the main switch first: don't touch the child before that. Every child who had an electric shock must be examined NOW, because harm inside the body may not show. Move the child as little as you can. If the child is not breathing, call 1122 and start CPR if you know how.",
    roman: "Agar bacha ab bhi taar ya socket ko chhoo raha hai to pehle main switch se bijli band karein: us se pehle bachay ko haath na lagayein. Jis bachay ko current laga ho use ABHI doctor ko dikhana zaroori hai, kyun ke jism ke andar ka nuqsan nazar nahi aata. Bachay ko kam se kam hilayein. Agar bacha saans nahi le raha to 1122 par call karein, aur aata ho to CPR shuru karein.",
    ur: "اگر بچہ اب بھی تار یا ساکٹ کو چھو رہا ہے تو پہلے مین سوئچ سے بجلی بند کریں: اس سے پہلے بچے کو ہاتھ نہ لگائیں۔ جس بچے کو کرنٹ لگا ہو اسے ابھی ڈاکٹر کو دکھانا ضروری ہے، کیونکہ جسم کے اندر کا نقصان نظر نہیں آتا۔ بچے کو کم سے کم ہلائیں۔ اگر بچہ سانس نہیں لے رہا تو 1122 پر کال کریں، اور آتا ہو تو سی پی آر شروع کریں۔",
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
  unresponsive_dehydration: { en: "suddenly floppy / hard to wake / not feeding / no urine", roman: "achanak dheela par gaya / jaag nahi raha / doodh nahi pi raha / peshab nahi", ur: "اچانک ڈھیلا پڑ گیا / جاگ نہیں رہا / دودھ نہیں پی رہا / پیشاب نہیں" },
  choking: { en: "choking", roman: "gala phansna", ur: "گلا پھنسنا" },
  newborn_jaundice: { en: "yellow skin/eyes in the first day", roman: "pehle din peela rang", ur: "پہلے دن پیلا رنگ" },
  sepsis_signs: { en: "rash that does not fade / cold clammy skin / low temperature", roman: "na mitne wale daane / thandi jild / kam temperature", ur: "نہ مٹنے والے دانے / ٹھنڈی جلد / کم درجہ حرارت" },
  swallowed_poison: { en: "swallowed a battery, magnet, medicine, chemical or poison", roman: "battery, magnet, dawai, chemical ya zeher nigalna", ur: "بیٹری، مقناطیس، دوا، کیمیکل یا زہر نگلنا" },
  head_injury: { en: "a blow to the head with vomiting, drowsiness or a fit", roman: "sar par chot ke baad ulti, ghunoodgi ya daura", ur: "سر پر چوٹ کے بعد الٹی، غنودگی یا دورہ" },
  burn: { en: "a large or deep burn, or a burn on the face", roman: "bara ya gehra jalna, ya chehre par jalna", ur: "بڑا یا گہرا جلنا، یا چہرے پر جلنا" },
  drowning: { en: "was under water", roman: "paani mein doobna", ur: "پانی میں ڈوبنا" },
  electric_shock: { en: "an electric shock", roman: "current lagna", ur: "کرنٹ لگنا" },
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
  "green vomit": { roman: "hari ulti", ur: "ہری الٹی" },
  "forceful vomiting": { roman: "zor se ulti", ur: "زور سے الٹی" },
  "swollen or hard belly with vomiting": { roman: "pet phoola ya sakht, saath ulti", ur: "پیٹ پھولا یا سخت، ساتھ الٹی" },
  "swollen or hard belly with crying or pain": { roman: "pet phoola ya sakht, saath rona ya dard", ur: "پیٹ پھولا یا سخت، ساتھ رونا یا درد" },
  "swollen or hard belly, not feeding or very sleepy": { roman: "pet phoola ya sakht, doodh nahi pi raha ya bohat sust", ur: "پیٹ پھولا یا سخت، دودھ نہیں پی رہا یا بہت سست" },
  "swollen or hard belly and no stool": { roman: "pet phoola ya sakht, pakhana nahi", ur: "پیٹ پھولا یا سخت، پاخانہ نہیں" },
  "newborn not passing stool": { roman: "naye bachay ne pakhana nahi kiya", ur: "نومولود نے پاخانہ نہیں کیا" },
  "fever in a young baby": { roman: "chhotay bachay ko bukhar", ur: "چھوٹے بچے کو بخار" },
  "very high fever": { roman: "bohat tez bukhar", ur: "بہت تیز بخار" },
  [PROFILE_FEVER]: { roman: "3 mahine se kam umar mein bukhar", ur: "تین مہینے سے کم عمر میں بخار" },
  "a fit (seizure)": { roman: "daura", ur: "دورہ" },
  "jerking or spasms": { roman: "jhatke", ur: "جھٹکے" },
  "the body stiffening": { roman: "jism akarna", ur: "جسم اکڑنا" },
  "eyes rolling": { roman: "aankhein ghoomna", ur: "آنکھیں گھومنا" },
  "neck pain or injury": { roman: "gardan mein dard ya chot", ur: "گردن میں درد یا چوٹ" },
  "sudden weakness or change in walking": { roman: "achanak kamzori ya chalne mein farq", ur: "اچانک کمزوری یا چلنے میں فرق" },
  "unusual bruises, spots or bleeding": { roman: "bila wajah neelay nishan, dhabbe ya khoon", ur: "بلاوجہ نیلے نشان، دھبے یا خون" },
  "bleeding": { roman: "khoon behna", ur: "خون بہنا" },
  "very pale": { roman: "rang bohat zard", ur: "رنگ بہت زرد" },
  "very hard to wake": { roman: "bohat mushkil se jaagta hai", ur: "بہت مشکل سے جاگتا ہے" },
  "not responding or not moving": { roman: "jawab nahi de raha ya hil nahi raha", ur: "جواب نہیں دے رہا یا ہل نہیں رہا" },
  "very drowsy or weak": { roman: "bohat sust", ur: "بہت سست" },
  "floppy or limp": { roman: "jism dheela", ur: "جسم ڈھیلا" },
  "not feeding": { roman: "doodh nahi pi raha", ur: "دودھ نہیں پی رہا" },
  "no urine": { roman: "peshab nahi aa raha", ur: "پیشاب نہیں آ رہا" },
  "choking": { roman: "gala phansna", ur: "گلا پھنسنا" },
  "yellow skin/eyes in the first day": { roman: "pehle din peela rang", ur: "پہلے دن پیلا رنگ" },
  "a rash that does not fade": { roman: "na mitne wale daane", ur: "نہ مٹنے والے دانے" },
  "cold, clammy or blotchy skin": { roman: "thandi, chipchipi ya dhabbedar jild", ur: "ٹھنڈی، چپچپی یا دھبے دار جلد" },
  "low temperature": { roman: "kam temperature", ur: "کم درجہ حرارت" },
  // Accidents (injuries.ts)
  "swallowed a battery": { roman: "battery nigal li", ur: "بیٹری نگل لی" },
  "swallowed a magnet": { roman: "magnet nigal liya", ur: "مقناطیس نگل لیا" },
  "swallowed a coin or something sharp": { roman: "sikka ya koi nukeeli cheez nigal li", ur: "سکہ یا کوئی نوکیلی چیز نگل لی" },
  "swallowed a chemical or poison": { roman: "chemical ya zeher pi ya kha liya", ur: "کیمیکل یا زہر پی یا کھا لیا" },
  "took too much medicine, or someone else's": { roman: "zyada dawai, ya kisi aur ki dawai le li", ur: "زیادہ دوا، یا کسی اور کی دوا لے لی" },
  "a blow to the head": { roman: "sar par chot", ur: "سر پر چوٹ" },
  "a fall": { roman: "gir gaya", ur: "گر گیا" },
  "down the stairs": { roman: "seerhiyon se", ur: "سیڑھیوں سے" },
  "from a height, or a road accident": { roman: "oonchai se, ya sarak ka haadsa", ur: "اونچائی سے، یا سڑک کا حادثہ" },
  "vomiting": { roman: "ulti", ur: "الٹی" },
  "very sleepy, confused or passed out": { roman: "bohat ghunoodgi, uljhan ya behoshi", ur: "بہت غنودگی، الجھن یا بے ہوشی" },
  "blood or clear fluid from the ear or nose": { roman: "kaan ya naak se khoon ya paani", ur: "کان یا ناک سے خون یا پانی" },
  "weakness, unsteady walking or trouble seeing": { roman: "kamzori, larkharana ya dekhne mein mushkil", ur: "کمزوری، لڑکھڑانا یا دیکھنے میں مشکل" },
  "a dent, a deep cut or a large swelling on the head": { roman: "sar par garha, gehra zakhm ya bari soojan", ur: "سر پر گڑھا، گہرا زخم یا بڑی سوجن" },
  "a burn": { roman: "jal gaya", ur: "جل گیا" },
  "blisters": { roman: "chhalay", ur: "چھالے" },
  "large or deep": { roman: "bara ya gehra", ur: "بڑا یا گہرا" },
  "on the face, neck, genitals or bottom": { roman: "chehre, gardan, sharmgah ya kulhon par", ur: "چہرے، گردن، شرمگاہ یا کولہوں پر" },
  "from boiling liquid or fire": { roman: "khaulte paani ya aag se", ur: "کھولتے پانی یا آگ سے" },
  "from a chemical or electricity": { roman: "chemical ya bijli se", ur: "کیمیکل یا بجلی سے" },
  "was under water": { roman: "paani mein dooba", ur: "پانی میں ڈوبا" },
  "an electric shock": { roman: "current laga", ur: "کرنٹ لگا" },
  // Photo findings that can raise an emergency (see lib/agent/vision.ts)
  "photo (AI): blue or grey colour of lips/face": { roman: "photo mein hont/chehra neela lag raha hai (AI ne dekha)", ur: "تصویر میں ہونٹ یا چہرہ نیلا لگ رہا ہے (اے آئی نے دیکھا)" },
  "photo (AI): chest or ribs pulling in with breaths": { roman: "photo mein saans ke saath pasliyan andar ja rahi hain (AI ne dekha)", ur: "تصویر میں سانس کے ساتھ پسلیاں اندر جا رہی ہیں (اے آئی نے دیکھا)" },
};

/** said: the parent's message (its age wins: they may ask about another child); ageMonths: the child's profile. */
export function doctorBriefing(result: TriageResult, lang: Lang, o: { said?: string; ageMonths?: number | null } = {}): string {
  const labels = result.matched.length ? result.matched : result.categories.map((c) => SIGN_LABEL[c].en);
  const signs = [...new Set(labels.map((l) => (lang === "en" ? l : RULE_LABEL[l]?.[lang] || l)))].join(lang === "ur" ? "، " : ", ");
  const stated = o.said && !result.matched.includes(PROFILE_FEVER) ? statedAge(o.said) : null;
  const months = stated?.months ?? o.ageMonths ?? null;
  const age = stated ? ageWords(stated, lang) : months != null ? formatAge(new Date(Date.now() - (months * 30.44 + 0.05) * 86400000), lang) : null;
  const accident = result.categories.length > 0 && result.categories.every(isInjury);
  if (lang === "ur") {
    return `ڈاکٹر کو یہ بتائیں: «میرے بچے کو ڈاؤن سنڈروم ہے${age ? `، عمر ${age}` : ""}۔ ${accident ? "کیا ہوا" : "علامات"}: ${signs}۔ یہ کب ${accident ? "ہوا" : "شروع ہوئیں"}: …»\nاگر پہلے دل کا اسکین (Echo) یا کوئی رپورٹ ہوئی ہے تو ساتھ لے جائیں۔${accident ? "" : " راستے میں بچے کو گرم رکھیں اور کچھ زبردستی نہ کھلائیں۔"}`;
  }
  if (lang === "roman") {
    return `Doctor ko yeh batayein: "Mere bachay ko Down syndrome hai${age ? `, umar ${age}` : ""}. ${accident ? "Kya hua" : "Alamaat"}: ${signs}. Yeh kab ${accident ? "hua" : "shuru huin"}: …"\nAgar pehle Echo ya koi report hui hai to saath le jayein.${accident ? "" : " Raste mein bachay ko garam rakhein aur zabardasti kuch na khilayein."}`;
  }
  return `Tell the doctor: "My ${months != null && months >= 24 ? "child" : "baby"} has Down syndrome${age ? `, age ${age}` : ""}. ${accident ? "What happened" : "Signs"}: ${signs}. ${accident ? "When" : "They started"}: …"\nBring any heart scan (echo) or other reports if you have them.${accident ? "" : " Keep the baby warm on the way and do not force feeds."}`;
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
  swallowed_poison: "pediatrics",
  head_injury: "pediatrics",
  burn: "pediatric_surgery",
  drowning: "pediatrics",
  electric_shock: "pediatrics",
};
