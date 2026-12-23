/**
 * Accidents at home: something dangerous swallowed, a blow to the head, burns, a child who was under water, an electric
 * shock (QA report, 2026-12-23: the emergency rules knew illness but no accident, so "swallowed a button battery" got
 * "no danger sign found"). Rules only, never AI; English, Roman Urdu and Urdu script. Used by triage.ts (go now) and
 * warnings.ts (a small burn, a bump on the head: first aid now, a doctor today). Tested in scripts/test-injuries.ts.
 * It also runs on the phone, so no regex lookbehind (iPhones before iOS 16.4).
 *
 * What counts as "go now", and the first aid in triage.ts / warnings.ts, follow these pages (read 2026-12-23):
 *  - swallowed: NHS "Poisoning" (999/A&E if a child may have swallowed something harmful; don't make them sick; nothing to
 *    eat or drink; take the packet along); Great Ormond Street Hospital "Button batteries" (straight to A&E, even when unsure).
 *  - head: NHS "Head injury and concussion" (999: can't stay awake, a fit, a fall from more than 1 metre or 5 stairs, new
 *    weakness, trouble seeing). Vomiting is "call 111" there; Pakistan has no such line, so it counts as go now here.
 *  - burns: NHS "Burns and scalds", reviewed 31 Mar 2026 (20 minutes under cool running water; clothing and jewellery off,
 *    but nothing that is stuck; cling film laid on, not wrapped; no creams, oils or butter; A&E when very large or deep, on
 *    the face, genitals or bottom, or from chemicals or electricity).
 *  - electric shock: AAP HealthyChildren.org "Electric Shock" (power off before touching; every shocked child is examined).
 *  - under water: MedlinePlus (NIH) "Non-fatal drowning", reviewed 14 Oct 2025 (everyone is checked, even when they quickly
 *    seem OK: lung complications are common).
 * Stricter than those pages, on purpose (ours): a burn on the neck, from fire, with large blisters or bigger than the
 * child's hand is "go now"; the neck is kept still after a fall (the neck text of triage.ts). No doctor has reviewed the
 * first-aid texts yet.
 */
export type InjuryCategory = "swallowed_poison" | "head_injury" | "burn" | "drowning" | "electric_shock";
export const INJURIES: readonly InjuryCategory[] = ["swallowed_poison", "head_injury", "burn", "drowning", "electric_shock"];
export type MinorInjury = "head_bump" | "small_burn";
/** labels: what the parent said happened, as fixed words (translated in triage.ts RULE_LABEL). */
export interface Injury { cat: InjuryCategory; labels: string[] }

const R = (s: string) => new RegExp(s, "i");
const LETTER = "\\u0621-\\u06D3"; // Urdu letters: \b does not work in Urdu script
/** Whole Urdu words only ("پن" is also inside "اپنے"). */
const U = (words: string) => `(?:^|[^${LETTER}])(?:${words})(?![${LETTER}])`;
const IN = "[^.!?\\n۔؟]"; // inside one sentence
const hit = (res: RegExp[], t: string) => res.some((r) => r.test(t));

// Words that only look like an accident: food poisoning, a parent who is "burnt out" or "drowning in work", milk that
// burned in the pan, a toy that fell in the water.
const LOOKALIKE = [
  /\b(?:food|lead|blood)[- ]poison\w*/gi,
  /\bburn(?:ed|t|ing)?[- ]?out\b/gi,
  /\bburn(?:ed|t|s)?\s+(?:with|from)\s+(?:a\s+)?(?:high\s+)?fever\b/gi,
  /\b(?:it|that|pee|urine|wee|nose|throat|skin|rash|soap|shampoo|cream|sunscreen)\s+burns\b/gi, /\beyes\s+burn\b/gi,
  /\b(?:doctors?|hospital|they)\s+(?:has\s+|have\s+|had\s+)?(?:gave|given|prescribed)\b[^.!?\n]{0,30}\btoo (?:many|much)\b/gi,
  /\bburn(?:ed|t)\s+(?:food|roti|toast|milk|rice)\b/gi,
  /\bburn(?:s|ing)?\s+(?:calories|energy)\b/gi,
  /\b(?:i|we|i'm|we're|i feel|i felt|feels? like|feeling like)\b[^.!?\n]{0,25}\bdrown\w*/gi,
  /\b(?:toys?|ball|phone|mobile|spoon|bottle|cup|pacifier|dummy|shoes?)\s+(?:\w+\s+)?fell\b/gi,
  /\bdil\s+doob\w*/gi, /دل\s+ڈوب\S*/g,
  /\b(?:doodh|khana|roti|salan|handi|chawal)\s+jal\w*/gi, /(?:دودھ|کھانا|روٹی|سالن)\s+جل\S*/g,
];

// ---- Swallowed: batteries, magnets, sharp things, chemicals, too much medicine ----
const ATE = "swallow(?:ed|ing|s)?|ate|eaten|eating|gulped|ingested";
const DRANK = "drank|drunk|drinking|drinks|drink|sipped|got into";
// "kha li" is often typed "khali" (which also means empty: "khali bottle"); "pili" (yellow) is never "pi li".
const KHA = "ni?ga?l\\w*|nighal\\w*|kha\\s+(?:li|lia|liya|liye|ga[iye]\\w*|gya|chuk\\w*)\\b|khal(?:i|ia|iya)\\b(?!\\s+(?:bottle|botal|dabba|dibba|packet|pet|pait)\\b)|pi\\s+(?:li|lia|liya|liye|ga[iye]\\w*|gya)\\b|pee\\s+(?:li|lia|liya|liye|ga[iye]\\w*|gya)\\b";
const UKHA = `نگل[${LETTER}]*|کھا\\s*(?:لی|لیا|لئے|گیا|گئی|گئے)|پی\\s*(?:لی|لیا|گیا|گئی|گئے)`;
/** An item swallowed, in either word order; body: also "in his nose/ear/mouth" (a battery burns there too). */
const swallowed = (en: string, roman: string, ur: string, body = false, verbs = ATE) => [
  R(`\\b(?:${verbs})\\b${IN}{0,40}\\b(?:${en})\\b`),
  R(`\\b(?:${en})\\b${IN}{0,30}\\b(?:swallowed|eaten|drunk)\\b`),
  R(`\\b(?:${en}|${roman})\\b${IN}{0,25}\\b(?:${KHA})`),
  R(`\\b(?:${KHA})${IN}{0,15}\\b(?:${en}|${roman})\\b`),
  new RegExp(`${U(ur)}${IN}{0,25}(?:${UKHA})`),
  new RegExp(`(?:${UKHA})${IN}{0,15}${U(ur)}`),
  ...(body ? [
    R(`\\b(?:${en})\\b${IN}{0,25}\\b(?:in|inside|up|down)\\s+(?:his|her|the|its|their|my \\w+'?s?)\\s+(?:mouth|nose|nostrils?|ears?|throat|tummy|stomach)\\b`),
    R(`\\b(?:${en}|${roman})\\b${IN}{0,25}\\b(?:munh|naak|nak|kaan|gal[ae]|halaq)\\s+(?:mein|me|main)\\b`),
    new RegExp(`${U(ur)}${IN}{0,25}(?:منہ|ناک|کان|گلے|حلق)\\s+میں`),
  ] : []),
];
const BATTERY = swallowed("batter(?:y|ies)", "bait?ter[iy]|bat+[ei]ri|sel|cell", "بیٹری|بیٹریاں|سیل", true);
const MAGNET = swallowed("magnets?", "m[ai][qk]nat\\w*", "مقناطیس", true);
const SHARP = swallowed(
  "coins?|needles?|(?:safety |drawing |hair |hijab )?pins?|(?:a|the|iron|metal) nail|screws?|razor|blades?|(?:broken |bits? of |pieces? of )glass|(?:water|gel) beads?|orbeez|earrings?|sharp (?:things?|objects?)",
  "sikk\\w*|sui|sooi|keel|sheesh\\w*|ka+nch", "سکہ|سکے|سکّہ|سوئی|پن|کیل|بلیڈ|شیشہ|شیشے|کانچ");
const CHEM_EN = "bleach|acid(?!\\s+reflux)|kerosene|paraffin|petrol|gasoline|diesel|turpentine|(?:paint )?thinner|(?:toilet|drain|floor|oven|bathroom|glass|cleaning) (?:cleaner|liquid|fluid|product|powder)s?|cleaner|chemicals?|detergent|washing (?:powder|liquid)|dish ?wash\\w*|disinfectant|dettol|savlon|phenyl\\w*|harpic|naphthalene|moth ?balls?|pesticides?|insecticides?|(?:rat|rats|mouse|ant|insect|cockroach|bug) (?:poison|killer|bait|spray)|mosquito (?:coils?|liquid|repellent|refill|killer)|poison\\w*|antifreeze|(?:nail )?polish remover|acetone|hair (?:dye|colou?r|remover)|kala pathar|caustic soda";
const CHEM_ROMAN = "tez+a+b|mitti k[ae] tel|k[ae]rosin|finay?i?l\\w*|finyl|surf|chuh\\w*\\s+(?:ma+r|ki|wali)\\w*|keer\\w*\\s+ma+r\\w*|mach+h?ar\\s+(?:ma+r|ki|wali|wala)\\w*|zeh[ea]?r\\w*|zah[ae]r\\w*";
const CHEM_UR = "تیزاب|بلیچ|مٹی کا تیل|مٹی کے تیل|کیروسین|پیٹرول|پٹرول|ڈیزل|تھنر|فینائل|فنائل|ہارپک|سرف|زہر|زہریلا|زہریلی|چوہے مار|چوہوں کی|کیڑے مار|مچھر مار|مچھر کی|کالا پتھر";
const CHEMICAL = [...swallowed(CHEM_EN, CHEM_ROMAN, CHEM_UR, false, `${ATE}|${DRANK}`), R("\\bpoison(?:ed|ing)\\b")];

const MED = "medicines?|medications?|tablets?|pills?|capsules?|syrup|drops|dose|doses|panadol|paracetamol|calpol|brufen|ibuprofen|aspirin|disprin|iron|eltroxin|thyroxine";
const DAWA = "dawa\\w*|dawai\\w*|davai|goli\\w*|tablet\\w*|syrup|sharbat|panadol|dose";
const UDAWA = "دوا|دوائی|دوائیاں|دوائیں|گولی|گولیاں|شربت|پیناڈول";
const OTHERS = "my|mum'?s|mom'?s|mother'?s|father'?s|dad'?s|grand\\w+'?s|gran(?:ny)?'?s|dadi'?s|nani'?s|someone(?: else)?'?s|(?:his|her) (?:brother|sister|mother|father|grand\\w+|dad|mum|mom)'?s|the wrong|(?:a|the) whole (?:bottle|strip|packet|pack|box)(?: of)?|(?:a|half a|the) bottle of|(?:a )?(?:lot|handful|bunch) of";
const MEDICINE = [
  R("\\boverdos\\w*"),
  R(`\\b(?:gave|given|took|taken|drank|drunk|swallowed|ate|eaten|had)\\b${IN}{0,25}\\btoo (?:much|many)\\b${IN}{0,20}\\b(?:${MED})\\b`),
  R(`\\b(?:swallowed|ate|eaten|drank|drunk|took|taken|got into|chewed)\\s+(?:\\w+\\s+){0,2}(?:${OTHERS})\\s+(?:\\S+\\s+){0,4}(?:${MED})\\b`),
  // "ate some tablets", but not "swallowed his tablet"
  R("\\b(?:swallowed|ate|eaten)\\s+(?:(?:\\d+|some|many|several|a few|few|lots of|two|three|four|five|six|ten|blood|pressure|sugar|sleeping|thyroid|iron|vitamin|adult|old)\\s+){0,4}(?:tablets|pills|capsules)\\b"),
  R(`\\b(?:gave|given|took|taken|had)\\b${IN}{0,25}\\b(?:double|extra|wrong)\\b${IN}{0,15}\\b(?:${MED})\\b`),
  R(`\\b(?:gave|given|took|taken|swallowed|ate|drank)\\b(?!${IN}*\\b(?:missed|skipped|forgot)\\b)${IN}{0,40}\\b(?:${MED})\\b${IN}{0,30}\\b(?:by mistake|accident\\w*|mistakenly)\\b`),
  R(`\\b(?:accident\\w*|mistakenly|by mistake)\\b${IN}{0,20}\\b(?:gave|given|took|taken|swallowed|ate|drank)\\b${IN}{0,40}\\b(?:${MED})\\b`),
  R(`\\b(?:meri|mer[ea]|ammi ki|abbu ki|abu ki|dad[ai] ki|nan[aiu] ki|kisi (?:aur )?ki)\\s+(?:\\S+\\s+){0,2}(?:${DAWA})\\b${IN}{0,20}\\b(?:${KHA})`),
  R(`\\b(?:bohat|bohot|boht|bahut|sa+r[aie]|poor[aie]|zyada|ziada)\\s+(?:\\S+\\s+){0,2}(?:${DAWA})\\b${IN}{0,20}\\b(?:${KHA})`),
  R(`\\bg[ha]+lti\\s+se\\b${IN}{0,40}\\b(?:${DAWA})\\b${IN}{0,30}\\b(?:de d|pila|khila|${KHA}|do ba+r|double|zyada)`),
  new RegExp(`(?:میری|امی کی|ابو کی|دادی کی|دادا کی|نانی کی|نانا کی|کسی کی)\\s+(?:\\S+\\s+){0,2}(?:${UDAWA})${IN}{0,20}(?:${UKHA})`),
  new RegExp(`(?:بہت|بہت سی|ساری|سارا|پوری|پورا|زیادہ)\\s+(?:\\S+\\s+){0,2}(?:${UDAWA})${IN}{0,20}(?:${UKHA})`),
  new RegExp(`غلطی\\s+سے${IN}{0,40}(?:${UDAWA})${IN}{0,30}(?:دے د|پلا|کھلا|${UKHA}|دو بار|ڈبل|زیادہ)`),
];
const SWALLOWED: [string, RegExp[]][] = [
  ["swallowed a battery", BATTERY], ["swallowed a magnet", MAGNET], ["swallowed a coin or something sharp", SHARP],
  ["swallowed a chemical or poison", CHEMICAL], ["took too much medicine, or someone else's", MEDICINE],
];

// ---- A blow to the head, a fall ----
const HOW = "(?:(?:bohat|bahut|zor|se|ki|shadeed|gehri|kaa?fi|halki|thori|bhi)\\s+){0,3}";
const UHOW = "(?:(?:بہت|زور|سے|کی|شدید|گہری|کافی|ہلکی|تھوڑی|بھی)\\s+){0,3}";
// Past or once only: "he hits / bangs his head when he's angry" is behaviour, a question for Sage.
const HEAD_HIT = [
  R("\\b(?:hit|banged|bumped|knocked|smashed|cracked|hurt|injured|struck|whacked|fell on|fallen on|landed on|dropped on)\\s+(?:(?:on|his|her|their|its|the|a|my|our|\\w+'s|back|front|side|top|of)\\s+){0,5}(?:head|skull|forehead)\\b"),
  R("\\bhead[\\s-]*(?:injur\\w*|trauma|wound|got hit|was hit|hit the|banged)\\b"),
  R("\\binjur\\w*\\s+(?:to|on)\\s+(?:his|her|the)\\s+head\\b"),
  R("\\b(?:blow|bump|knock)\\s+(?:to|on)\\s+(?:his|her|the)\\s+(?:head|forehead)\\b"),
  R("\\bconcuss\\w*"),
  R(`\\b(?:sar|sir|maath\\w*|math[ae]y?)\\s+(?:par|pe|pr|pay|mein|me)\\s+${HOW}(?:chot\\w*|lagi\\b|lag\\s*g\\w*|zakh\\w*)`),
  R("\\b(?:chot\\w*|lagi)\\s+(?:\\S+\\s+){0,2}(?:sar|sir|maath\\w*)\\s+(?:par|pe|pr|mein|me)\\b"),
  R("\\b(?:sar|sir)\\s+ke\\s+bal\\s+gir\\w*"),
  new RegExp(`(?:سر|ماتھے)\\s+(?:پر|پہ|پے|میں)\\s+${UHOW}(?:چوٹ|لگی|لگ گ|زخم)`),
  /(?:چوٹ|لگی)\s+(?:\S+\s+){0,2}(?:سر|ماتھے)\s+(?:پر|پہ|میں)/, /سر\s+کے\s+بل\s+گر/,
];
const FELL = "fell|fallen|rolled|slipped|tumbled|slid|dropped";
const A = "(?:(?:the|a|an|his|her|my|our|its|some|those)\\s+)?(?:\\w+\\s+)?";
const LOW_FALL = [
  R(`\\b(?:${FELL})\\b${IN}{0,20}\\b(?:off|from|out of)\\s+${A}(?:bed|sofa|couch|chair|high ?chair|cot|crib|bunk|table|counter|swing|slide|charpai|charpoy|lap|arms?|walker|pram|stroller|bike|cycle)\\b`),
  R("\\bi\\s+(?:\\w+\\s+)?dropped\\s+(?:him|her|my (?:baby|son|daughter|child)|the baby)\\b(?!\\s+(?:off|at|to|home|by)\\b)"),
  R("\\b(?:bistar|bed|charpa\\w*|sof[ae]y?|kursi|jhool\\w*|godi?|walker|table|mez)\\s+(?:se|say|sy)\\s+(?:\\S+\\s+){0,3}gir\\w*"),
  /(?:بستر|بیڈ|چارپائی|صوفے|کرسی|جھولے|گود|واکر|میز)\s+سے\s+(?:\S+\s+){0,3}گر/,
];
const STAIRS = [
  R(`\\b(?:${FELL})\\b${IN}{0,20}\\b(?:off|from|down)\\s+${A}(?:stairs?|staircase|stairway|steps)\\b`),
  R("\\b(?:seerh\\w*|sirh\\w*|see?dh[iy]\\w*|zeen[ae]y?)\\s+(?:se|say|sy)\\s+(?:\\S+\\s+){0,3}gir\\w*"),
  /(?:سیڑھ\S*|زینے)\s+سے\s+(?:\S+\s+){0,3}گر/,
];
const HIGH_FALL = [
  R(`\\b(?:${FELL}|jumped|thrown)\\b${IN}{0,20}\\b(?:off|from|out of)\\s+${A}(?:roof|rooftop|balcony|window|terrace|ladder|tree|height|storey|story|(?:first|second|third|1st|2nd|3rd|top|upper) floor|car|motor ?(?:bike|cycle))\\b`),
  R("\\bhit\\s+by\\s+(?:a |the |an )?(?:car|bike|motor\\w*|rickshaw|van|bus|truck)\\b"), R("\\brun over\\b"), R("\\b(?:car|road|bike|motorbike|traffic) accident\\b"),
  R("\\b(?:chh?at|balcony|khirki|oonchai|unchai|motorcycle|motorbike|gaari)\\s+(?:se|say|sy)\\s+(?:\\S+\\s+){0,3}gir\\w*"),
  R("\\bga+ri\\s+(?:ne|se)\\s+(?:\\S+\\s+){0,2}(?:takkar|takra)\\w*"),
  /(?:چھت|بالکونی|کھڑکی|اونچائی|موٹر سائیکل|گاڑی)\s+سے\s+(?:\S+\s+){0,3}گر/, /گاڑی\s+(?:نے|سے)\s+(?:\S+\s+){0,2}ٹکر/,
];
/** What makes a blow to the head "go now". An empty label: another rule already names the sign (a fit). */
const AFTER_HEAD: [string, RegExp[]][] = [
  ["vomiting", [R("\\b(?:vomit\\w*|throw(?:ing|s|n)? up|threw up|puk\\w*|(?:been|being|is|was|got) sick|ulti\\w*|qai|qay)\\b"), /(?:الٹی|الٹیاں|قے)/]],
  ["very sleepy, confused or passed out", [
    R("\\b(?:sleepy|drows\\w*|dozy|letharg\\w*|confus\\w*|dazed|passed out|knocked out|blacked out|faint\\w*|unconscious\\w*|lost consciousness|unrespons\\w*|not respond\\w*|won'?t wake|hard to wake|can'?t (?:stay awake|wake|keep (?:his|her) eyes open)|keeps? falling asleep|not (?:himself|herself)|acting (?:strange|odd|weird)\\w*|behosh\\w*|be hosh|sust|ghunood\\w*|neend aa\\w*|hosh mein nahi)\\b"),
    /(?:بے ہوش|بیہوش|سست|غنودگی|نیند آ|ہوش میں نہیں)/]],
  ["", [R("\\b(?:fits?|fitting|seizures?|convuls\\w*|jerking|daur[aey]\\w*|jhatk\\w*)\\b"), /(?:دورہ|دورے|جھٹک)/]],
  ["blood or clear fluid from the ear or nose", [
    R(`\\b(?:blood|bleeding|fluid|water|liquid)\\b${IN}{0,25}\\b(?:from|out of|in)\\s+(?:(?:his|her|the|one|both)\\s+)*(?:ears?|nose)\\b`),
    R("\\b(?:kaan|naak|nak)\\s+se\\s+(?:\\S+\\s+){0,2}(?:khoon|pa+ni)\\b"), /(?:کان|ناک)\s+سے\s+(?:\S+\s+){0,2}(?:خون|پانی)/]],
  ["weakness, unsteady walking or trouble seeing", [
    R("\\b(?:weak\\w*|numb\\w*|can'?t (?:move|walk|stand|see)|unsteady|wobbly|stagger\\w*|slurr\\w*|blurr\\w*|double vision|pupils?|(?:severe|bad|terrible) headache|(?:won'?t|can'?t) stop crying|keeps crying|crying non ?stop|kamzor\\w*|chal nahi|larkhara\\w*|nazar nahi|chup nahi)\\b"),
    /(?:کمزور|چل نہیں|لڑکھڑا|نظر نہیں|چپ نہیں)/]],
  ["a dent, a deep cut or a large swelling on the head", [R("\\b(?:dent\\w*|sunken|soft (?:swelling|lump|bump)|(?:big|large|huge) (?:swelling|lump|bump)|deep cut)\\b"), /(?:بڑی سوجن|گہرا زخم|گہری چوٹ)/, R("\\b(?:bari|bara) (?:soojan|sujan|gumra|gumar)\\b")]],
];

// ---- Burns ----
const HOT = "(?:hot|boiling) (?:water|tea|milk|oil|soup|coffee|chai|daal|food|drink)";
const BURN = [
  R("\\bburn(?:ed|t|s)?\\b"), R("\\bscald\\w*"),
  R(`\\bblister\\w*${IN}{0,30}\\bfrom\\s+(?:the|a|an)\\s+(?:hot\\s+)?(?:iron|stove|heater|oven)\\b`),
  R(`\\b${HOT}\\b${IN}{0,25}\\b(?:fell|spilled|spilt|poured|tipped|splashed)\\b`), R(`\\b(?:spilled|spilt|poured|tipped|splashed|pulled)\\b${IN}{0,25}\\b${HOT}\\b`),
  R("\\bjal\\s*(?:ga[iye]\\w*|gya|chuk\\w*)\\b"), R("\\bjhulas\\w*"), R("\\bjala\\s+(?:hua|hai|diya|lia|liya)\\b"),
  R(`\\bgar[ua]m\\s+(?:pa+ni|cha\\w*|doodh|tel|salan|daal)\\b${IN}{0,25}\\b(?:gir\\w*|dal\\w*|ulat\\w*|par ga\\w*)`),
  /جل\s*(?:گیا|گئی|گئے|چک)/, /جھلس/, /جلا\s+(?:ہوا|ہے|دیا)/, new RegExp(`گرم\\s+(?:پانی|چائے|دودھ|تیل|سالن|دال)${IN}{0,25}(?:گر|ڈال|الٹ|پڑ گ)`),
];
const SMALL_BLISTER = [/\b(?:small|tiny|little)\s+blister\w*/gi, /\bchh?ot[aie]\w*\s+(?:sa\s+|se\s+|si\s+)?chh?al\w*/gi, /چھوٹ[اےی]\s+(?:سا\s+|سے\s+)?چھال\S*/g];
/** What makes a burn "go now" (NHS: large or deep; face, genitals or bottom; chemical or electrical). */
const BAD_BURN: [string, RegExp[]][] = [
  ["blisters", [R("\\b(?:blister\\w*|chh?al[ae]\\w*|phaphol\\w*|a+ble)"), /(?:چھالے|چھالا|پھپھول|آبلے)/]],
  ["large or deep", [R("\\b(?:large|big|huge|deep|severe\\w*|badly|white|charred|black|raw|whole|all over|(?:second|third)[- ]degree|bar[aie]|gehr\\w*|poor[aie]|sa+r[aie])\\b"), /(?:بڑا|بڑی|بڑے|گہرا|گہری|پورا|پوری|پورے|سارا|ساری)/]],
  ["on the face, neck, genitals or bottom", [R("\\b(?:face|eyes?|neck|genital\\w*|private\\w*|penis|groin|bottom|buttocks?|chehr\\w*|aankh\\w*|gardan|sharmga+h\\w*)\\b"), /(?:چہرہ|چہرے|آنکھ|گردن|شرمگاہ)/]],
  ["from boiling liquid or fire", [R("\\b(?:boiling|boiled|fire|flames?|steam|pressure cooker|hot oil|khaul\\w*|ubal\\w*|ublt\\w*|aag|bha+p|garam tel)\\b"), /(?:کھولت|ابلت|ابلا|آگ|بھاپ|گرم تیل)/]],
  ["from a chemical or electricity", [R("\\b(?:chemical\\w*|acid|electric\\w*|electrocut\\w*|current|tez+a+b|bijli|k[au]rant|lightning)\\b"), /(?:تیزاب|بجلی|کرنٹ|کیمیکل)/]],
];

// ---- Under water, electric shock ----
const WATER = "pool|water|bucket|canal|river|(?:water )?tank|pond|nullah|nala|lake|sea|drain";
const UNDER_WATER = [
  R("\\bdrown(?:ed|ing)\\b"),
  R(`\\b(?:was|were|went|gone|stayed|been|found|slipped|fell|slid|pulled)\\b${IN}{0,20}\\bunder ?(?:the )?water\\b`),
  R(`\\b(?:fell|fallen|slipped)\\b${IN}{0,20}\\b(?:in|into)\\s+${A}(?:${WATER})\\b`),
  R("\\bdoob\\s*(?:ga[iye]\\w*|gya|rah\\w*|ne lag\\w*)"), R("\\b(?:pa+ni|balti|tanki|ne?her|nahar|nadi|tala+b|pool)\\s+(?:mein|me|main)\\s+(?:\\S+\\s+){0,2}(?:gir|doob)\\w*"),
  /ڈوب\s*(?:گیا|گئی|گئے|رہا|رہی|نے لگ)/, /(?:پانی|بالٹی|ٹینکی|نہر|ندی|تالاب|پول)\s+میں\s+(?:\S+\s+){0,2}(?:گر|ڈوب)/,
];
const PLUG = "(?:socket|plug|wire|switch|cable|cord|charger|extension|power point)";
const ELECTRIC = [
  R("\\belectric(?:al)?\\s+shock\\b"), R("\\belectrocut\\w*"),
  R(`\\bshock\\s+from\\s+${A}(?:electric\\w*\\s+)?(?:${PLUG}|fan|fridge|iron|motor)\\b`),
  R(`\\b(?:put|stuck|poked|pushed)\\b${IN}{0,25}\\b(?:in|into)\\s+${A}(?:electric\\w*\\s+)?(?:socket|plug|power point)\\b`),
  R(`\\b(?:bit|chewed)\\b${IN}{0,20}\\b(?:electric\\w*|live|charger|charging)\\s*(?:wire|cable|cord)?\\b`),
  R("\\b(?:current|k[au]rant|bijli)\\s+(?:(?:ka|ke)\\s+(?:jhat\\w*|shock)\\s*)?(?:lag|ma+r)\\w*"), R("\\bbijli\\s+k[ae]\\s+(?:jhat\\w*|shock)"),
  /(?:کرنٹ|بجلی)\s+(?:(?:کا|کے)\s+(?:جھٹک\S*|شاک)\s*)?(?:لگ|مار)/, /بجلی\s+ک[اے]\s+(?:جھٹک|شاک)/,
];
/** "Bijli ka jhatka" is an electric shock, not a fit ("jhatka" is also the word for a jerk): out of the seizure rule. */
export const dropElectricJolt = (t: string) => t.replace(/\b(?:bijli|current|k[au]rant)\s+k[aei]\s+jhat\w*/gi, " ").replace(/(?:بجلی|کرنٹ)\s+ک[اےی]\s+جھٹک\S*/g, " ");

// ---- "How do I stop him swallowing coins?" is a question about preventing it, unless it has happened ----
const PREVENT = /\b(?:prevent\w*|avoid\w*|protect\w*|keep\b[^.!?\n]{0,40}\baway|stop\b[^.!?\n]{0,30}\b(?:from|swallow\w*|eating|drinking|falling|burning|putting)|(?:child|baby)-?proof\w*|safe from|safety|precautions?|afraid|scared|(?:he|she|baby|child) (?:might|may|could|will|would) (?:swallow|eat|drink|fall|burn|drown|get)|bacha(?:ne|nay|o|oon|en|ein|aen|ya ja\w*)|rok(?:oon|un|ein|en|na|ne|nay)|ehtiyat\w*|mehfooz)\b|بچاؤ|بچائیں|بچانے|بچاؤں|روکوں|روکیں|روکنے|احتیاط|محفوظ/i;
const HAPPENED = /\b(?:swallowed|ate|eaten|drank|drunk|fell|fallen|burn(?:ed|t)|scalded|drowned|electrocuted|spilled|spilt|poured|banged|bumped|knocked|run over|(?:was|went|been) under|(?:he|she|they|baby|child|son|daughter) (?:just )?(?:got|had) (?:a|an)|hit (?:his|her|by)|dropped (?:him|her))\b|\b(?:ni?ga?l|kha|pi|pee|jal|doob|gir|lag)\s*(?:li|lia|liya|ga[iye]\w*|gya)\b|(?:نگل|کھا|پی|جل|ڈوب|گر|لگ)\s*(?:لی|لیا|گیا|گئی|گئے)/i;
const PASSIVE = /\b(?:get|gets|getting|be|being)\s+(?:burn(?:ed|t)|scalded|electrocuted|hurt)\b/gi;
export const asksToPrevent = (t: string) => PREVENT.test(t) && !HAPPENED.test(t.replace(PASSIVE, " "));

/** "He fell off the bed last month": first aid for today would miss the question. New signs still count ("now he vomits"). */
const LONG_AGO = /\b(?:last|past)\s+(?:week|month|year|summer|winter|eid)\b|\b(?:weeks?|months?|years?)\s+(?:ago|back)\b|\bpich+l\w*\s+(?:haft\w*|mahin\w*|mahee?n\w*|sa+l)\b|\b(?:haft\w*|mahin\w*|mahee?n\w*|sa+l)\s+pehl\w*|پچھل\S*\s+(?:ہفت|مہین|ماہ|سال)|(?:ہفت\S*|مہین\S*|ماہ|سال)\s+پہلے/i;

/**
 * The accidents in a message (already read by signs.ts forRules: denials like "he didn't hit his head" are out).
 * now: go to hospital; minor: first aid at home and a doctor today.
 */
export function injuriesIn(text: string): { now: Injury[]; minor: MinorInjury[] } {
  const t = LOOKALIKE.reduce((s, re) => s.replace(re, " "), text);
  const now: Injury[] = [];
  const minor: MinorInjury[] = [];
  const old = LONG_AGO.test(t);
  const named = (groups: [string, RegExp[]][], s: string) => groups.filter(([, res]) => hit(res, s));

  const ate = named(SWALLOWED, t).map(([label]) => label);
  if (ate.length) now.push({ cat: "swallowed_poison", labels: ate });

  const head = hit(HEAD_HIT, t), stairs = hit(STAIRS, t), high = hit(HIGH_FALL, t);
  if (head || stairs || high || hit(LOW_FALL, t)) {
    const signs = named(AFTER_HEAD, t);
    if (signs.length || (!old && (high || (head && stairs)))) {
      now.push({ cat: "head_injury", labels: [
        head ? "a blow to the head" : "a fall", ...(high ? ["from a height, or a road accident"] : stairs ? ["down the stairs"] : []), ...signs.map(([label]) => label).filter(Boolean),
      ] });
    } else if (!old) minor.push("head_bump");
  }

  if (!old && hit(BURN, t)) {
    // "a large blister" says the blister is large, not the burn
    const s = SMALL_BLISTER.reduce((x, re) => x.replace(re, " "), t).replace(/\b(?:large|big|huge|bar[aie]y?)\s+(blister\w*|chh?al\w*)/gi, "$1").replace(/بڑ[ےای]\s+(چھال)/g, "$1");
    const bad = named(BAD_BURN, s).map(([label]) => label);
    if (bad.length) now.push({ cat: "burn", labels: ["a burn", ...bad] });
    else minor.push("small_burn");
  }
  if (!old && hit(UNDER_WATER, t)) now.push({ cat: "drowning", labels: ["was under water"] });
  if (!old && hit(ELECTRIC, t)) now.push({ cat: "electric_shock", labels: ["an electric shock"] });
  return { now, minor };
}
