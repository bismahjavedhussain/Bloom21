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
  const nums = [...text.matchAll(/(?<![\d.])(\d{2,3})(?![\d.])(?!\s*(?:days?|weeks?|months?|years?|din|hafte|haftay|mahine|mahinay|saal|°|degrees?|c\b|دن|ہفت|مہین|سال))/gi)]
    .map((m) => Number(m[1]))
    .filter((n) => n >= 15 && n <= 150);
  return nums.length ? Math.max(...nums) : null;
}
