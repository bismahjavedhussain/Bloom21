/**
 * Which of the child's saved results matter for what the parent is asking right now.
 *
 * Fixed links between everyday worries and tests, so a small model doesn't miss them: a high TSH when the parent
 * says the baby is always sleepy or constipated; a low haemoglobin when the child looks pale or tired; low
 * platelets with bruising. Each link also adds a knowledge-base search, so Sage can explain the connection from a
 * cited source instead of from memory. Only results the lab marked (or a heart / hearing / eye report's written
 * conclusion) are linked: Sage is never pointed at an unmarked result to say it is fine.
 * THE LINKS SHOULD BE REVIEWED BY A PEDIATRICIAN. Pure module (shared with the tests).
 */
export interface MemoryItem {
  when: string;
  kind: string;
  title: string | null;
  impression: string | null;
  findings: { code: string | null; name: string; value: string; unit: string | null; refRange: string | null; flag: string }[];
}

interface Link { topic: string; codes?: string[]; kinds?: string[]; worry: RegExp; search: string }

const LINKS: Link[] = [
  {
    topic: "thyroid", codes: ["tsh", "ft4", "t4", "ft3", "t3"],
    worry: /sleepy|sleeps? (a lot|too much|all day)|always sleep|hard to wake|drows|letharg|tired|thak|sust\b|bohat sot|sota reh|soya reh|neend (bohat|zyada)|constipat|qabz|potty (nahi|hard|sakht)|weight|wazan|grow|qad\b|dry skin|khushk|puffy|soojan|feels? cold|thanda|slow|dheem|سست|تھک|بہت سوت|سوتا رہ|نیند|قبض|وزن|قد|خشک|سوجن|ٹھنڈ/i,
    search: "underactive thyroid hypothyroidism signs tiredness constipation Down syndrome",
  },
  {
    topic: "anaemia", codes: ["hb", "ferritin", "iron", "mcv", "hct"],
    worry: /pale|peela|zard|pallor|tired|thak|weak|kamzor|breathless|saans phool|anaem|anem|khoon ki kami|eats? (mud|soil|chalk)|mitti|پیلا|زرد|تھک|کمزور|خون کی کمی|مٹی/i,
    search: "anaemia low haemoglobin iron child signs",
  },
  {
    topic: "platelets", codes: ["platelets"],
    worry: /bruis|neel|bleed|khoon (aa|beh|nikal)|nose ?bleed|naak se khoon|red (spots|dots)|laal (daane|nishan)|petechi|نیل|خون آ|خون بہ|ناک سے خون|سرخ (دانے|نشان)/i,
    search: "bruising bleeding low platelets leukaemia signs Down syndrome",
  },
  {
    topic: "white cells", codes: ["wbc", "neutrophils", "blasts"],
    worry: /fever|bukhar|infection|keeps? getting (ill|sick)|bimar|bone pain|haddi|lump|gilti|bruis|neel|بخار|انفیکشن|بیمار|ہڈی|گلٹی|نیل/i,
    search: "leukaemia signs child Down syndrome fever bruising bone pain",
  },
  {
    topic: "jaundice", codes: ["bilirubin", "bilirubin_direct"],
    worry: /yellow|jaundice|yarqan|peeli? (aankh|jild)|zard|یرقان|پیلی|زرد/i,
    search: "newborn jaundice yellow skin bilirubin when to go to hospital",
  },
  {
    topic: "heart", kinds: ["heart"],
    // Not plain "tired": tiredness points to the thyroid / haemoglobin; for the heart it is tiring during feeds ("feed").
    worry: /breath|saans|sweat|paseena|feed|doodh|blue|neel|heart|dil\b|surgery|operation|سانس|پسینہ|دودھ|دل|آپریشن/i,
    search: "heart defect Down syndrome feeding sweating fast breathing",
  },
  {
    topic: "hearing", kinds: ["hearing"],
    worry: /hear|sunt|sun(ta|ti|ne)|speech|bol(ta|ti|na)|talk|words|ear|kaan|respond|awaaz|سن|بول|کان|آواز/i,
    search: "hearing loss Down syndrome speech delay ear infections",
  },
  {
    topic: "eyes", kinds: ["eyes"],
    worry: /eye|aankh|see|dekh|squint|bhenga|vision|nazar|آنکھ|دیکھ|بھینگا|نظر/i,
    search: "eye problems Down syndrome squint cataract glasses",
  },
];

const FLAG_TEXT: Record<string, string> = { high: "above the lab's range", low: "below the lab's range", abnormal: "marked by the lab" };

/** The saved results that relate to the question, as lines for Sage, plus knowledge searches to explain them. */
export function relevantResults(question: string, items: MemoryItem[]): { lines: string[]; searches: string[]; topics: string[] } {
  const lines: string[] = [], searches: string[] = [], topics: string[] = [];
  for (const link of LINKS) {
    if (!link.worry.test(question)) continue;
    const hits: string[] = [];
    for (const it of items) {
      if (link.codes) {
        for (const f of it.findings) {
          if (f.code && link.codes.includes(f.code) && FLAG_TEXT[f.flag]) {
            hits.push(`${f.name} ${f.value}${f.unit ? " " + f.unit : ""}${f.refRange ? ` (lab range ${f.refRange})` : ""}, ${FLAG_TEXT[f.flag]}, on the ${it.when} report`);
          }
        }
      }
      if (link.kinds?.includes(it.kind) && it.impression) hits.push(`the ${it.title || it.kind} report (${it.when}) says: "${it.impression.slice(0, 160)}"`);
    }
    if (!hits.length) continue;
    topics.push(link.topic);
    lines.push(`${link.topic}: ${hits.slice(0, 3).join("; ")}`);
    searches.push(link.search);
  }
  return { lines, searches, topics };
}
