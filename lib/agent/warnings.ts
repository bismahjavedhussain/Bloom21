import type { Lang } from "./lang";

/**
 * Signs that are not an emergency on their own but need a check now and a doctor the same day. Rules and fixed text
 * only (never AI), like the danger signs in triage.ts, so they work offline on the phone too. Used by the emergency
 * page's "Describe what you see", by Sage (the answer opens with this text; it is read aloud and shared with it), by
 * Sage offline, and by the daily-limit reply. Added 2026-12-11: "he is shivering" got only "no danger sign found".
 *
 * Sources for the shivering text:
 * - NICE NG143, fever in under 5s (traffic-light table): shivering fits ("rigors") are amber, to be seen by a doctor
 *   the same day; a fever of 38°C or more in a baby under 3 months, and a rash that does not fade, are red.
 * - WHO IMCI, young infants: a low body temperature is a danger sign.
 * - A fit or not: jitters and shivering stop when the arm or leg is gently held; a fit does not, and may come with the
 *   eyes rolling or the child not responding.
 * Never says "normal" or "don't worry". To be reviewed by a pediatrician with the other fixed medical text.
 */
export type WarningSign = "shivering";

export const WARNING_TEXT: Record<WarningSign, Record<Lang, string>> = {
  shivering: {
    en: "Shivering often comes with a fever that is starting, so check your child's temperature if you can.\n"
      + "Go to the hospital now or call 1122 if:\n"
      + "• your baby is under 3 months and has a fever (38°C or more), or stays cold even after you warm them (skin to skin, a blanket)\n"
      + "• the shaking is jerky and doesn't stop when you gently hold the arm or leg, or the eyes roll, or your child doesn't respond: this can be a fit\n"
      + "• your child is very sleepy or floppy, isn't feeding, is breathing fast, or has a rash that doesn't fade when you press a glass on it\n"
      + "Otherwise, see a doctor today: shivering with a fever should be checked the same day. Until then, dress your child in light clothes (don't bundle them up) and keep offering milk feeds, and drinks for an older child.",
    roman: "Kapkapi aksar bukhar shuru hone par aati hai, is liye ho sake to bachay ka temperature check karein.\n"
      + "Abhi hospital jayein ya 1122 par call karein agar:\n"
      + "• bacha teen mahine se chhota hai aur use bukhar hai (38 ya zyada), ya garam karne ke baad bhi (seene se laga kar, kambal mein) us ka jism thanda rehta hai\n"
      + "• kaanpna jhatkon jaisa hai aur baazu ya taang ko narmi se pakarne par bhi nahi rukta, ya aankhein ulat rahi hain, ya bacha jawab nahi de raha: yeh daura ho sakta hai\n"
      + "• bacha bohat sust ya dheela hai, doodh nahi pi raha, saans tez hai, ya aise daane hain jo glass dabane se gayab nahi hote\n"
      + "Warna aaj hi doctor ko dikhayein: bukhar ke saath kapkapi ka muaina usi din hona chahiye. Tab tak bachay ko halke kapray pehnayein (zyada na lapetein) aur doodh pilatay rahein, aur baray bachay ko peenay ki cheezein bhi detay rahein.",
    ur: "کپکپی اکثر بخار شروع ہونے پر آتی ہے، اس لیے ہو سکے تو بچے کا درجہ حرارت (تھرمامیٹر سے) دیکھیں۔\n"
      + "ابھی ہسپتال جائیں یا 1122 پر کال کریں اگر:\n"
      + "• بچہ تین مہینے سے چھوٹا ہے اور اسے بخار ہے (38 یا زیادہ)، یا گرم کرنے کے بعد بھی (سینے سے لگا کر، کمبل میں) اس کا جسم ٹھنڈا رہتا ہے\n"
      + "• کانپنا جھٹکوں جیسا ہے اور بازو یا ٹانگ کو نرمی سے پکڑنے پر بھی نہیں رکتا، یا آنکھیں الٹ رہی ہیں، یا بچہ جواب نہیں دے رہا: یہ دورہ ہو سکتا ہے\n"
      + "• بچہ بہت سست یا ڈھیلا ہے، دودھ نہیں پی رہا، سانس تیز ہے، یا ایسے دانے ہیں جو گلاس دبانے سے غائب نہیں ہوتے\n"
      + "ورنہ آج ہی ڈاکٹر کو دکھائیں: بخار کے ساتھ کپکپی کا معائنہ اسی دن ہونا چاہیے۔ تب تک بچے کو ہلکے کپڑے پہنائیں (زیادہ نہ لپیٹیں) اور دودھ پلاتے رہیں، اور بڑے بچے کو پینے کی چیزیں بھی دیتے رہیں۔",
  },
};

/**
 * For Sage's model: what the fixed note already says, so its own words neither repeat nor contradict it (the local
 * model answered "keep warm" and "if it's just mild, watch closely" under the shivering note, 2026-12-11).
 */
export const WARNING_PROMPT: Record<WarningSign, string> = {
  shivering: "Your words are shown right after a fixed note that already says: check the child's temperature; go to the hospital now or call 1122 if the baby is under 3 months with a fever or stays cold after warming, if the shaking looks like a fit (jerky, does not stop when the arm or leg is held, eyes rolling, not responding), or if the child is very sleepy, floppy, not feeding, breathing fast or has a rash that does not fade; otherwise see a doctor today; until then light clothes (do not bundle up) and keep offering feeds. Do not repeat any of this and do not contradict it: never advise wrapping up or warming a shivering child, never call the shivering mild, and never say to wait and watch. Do not write a 'Next step' line: a fixed one is added after your words. In 3-5 short sentences, say what usually causes it (often a fever starting with an infection) and what to tell the doctor: when it started, the temperature, how feeding is going, and that the child has Down syndrome.",
};

/**
 * The answer's highlighted "Next step" line for each sign: fixed, because the model's own one under the shivering note
 * said "keep the baby warm and watch closely" (local model, 2026-12-11). Sage drops the model's line from the stream.
 */
export const WARNING_NEXT: Record<WarningSign, Record<Lang, string>> = {
  shivering: {
    en: "Next step: see a doctor today, and go to the hospital now if any sign in the list above appears.",
    roman: "Agla qadam: aaj hi doctor ko dikhayein, aur upar di gayi koi bhi alamat ho to abhi hospital jayein.",
    ur: "«اگلا قدم:» آج ہی ڈاکٹر کو دکھائیں، اور اوپر دی گئی کوئی بھی علامت ہو تو ابھی ہسپتال جائیں۔",
  },
};

/**
 * Drops the model's own "Next step" line from Sage's answer stream (a warning sign's next step is WARNING_NEXT). The
 * start of each line is held back only while it could still become that line.
 */
const NEXT_MARKERS = ["next step", "agla qadam", "اگلا قدم"];
export class DropNextStep {
  private line = "";
  private mode: "hold" | "pass" | "drop" = "hold";
  push(s: string): string {
    let out = "";
    for (const ch of s) {
      if (ch === "\n") {
        if (this.mode === "hold") out += this.line;
        if (this.mode !== "drop") out += ch;
        this.line = ""; this.mode = "hold";
        continue;
      }
      if (this.mode === "pass") { out += ch; continue; }
      if (this.mode === "drop") continue;
      this.line += ch;
      const head = this.line.replace(/^[\s*_«»"'•\-–—]+/, "").toLowerCase();
      if (!head) continue;
      if (NEXT_MARKERS.some((k) => head.startsWith(k))) { this.mode = "drop"; this.line = ""; }
      else if (!NEXT_MARKERS.some((k) => k.startsWith(head))) { out += this.line; this.line = ""; this.mode = "pass"; }
    }
    return out;
  }
  flush(): string {
    const s = this.mode === "hold" ? this.line : "";
    this.line = ""; this.mode = "hold";
    return s;
  }
}

/** The doctors to show for each sign (hospital cards): a general children's doctor, not the planner's guess. */
export const WARNING_SPECIALTY: Record<WarningSign, string> = { shivering: "pediatrics" };

type Rule = { id: WarningSign; label: string; any: RegExp[] };

const RULES: Rule[] = [
  { id: "shivering", label: "shivering / shaking", any: [
    /\b(shiver\w*|rigou?rs?|chills|trembl\w*|tremors?|jitter\w*|quiver\w*)\b/i,
    // "he keeps shaking", "shaking all over", "his body shook" — but not shaking something: his head, hands, it, the
    // bottle, a rattle
    /\b(shaking|shakes|shook|shaky)\b(?!\s+(his|her|their|my|the|it|them|this|that|him|hands?|head)\b)(?![^.!?\n]{0,12}\b(toys?|rattle|bottle|cot|crib)\b)/i,
    /\b(kaanp|kanp|kaamp)\w*/i, // kaanp raha hai, kanpta hai, kaampna
    /\bkap\s?kap\w*/i, // kapkapi, kap kapi, kapkapa raha
    /\bthar\s?thar\w*/i,
    /\blara?z\w*/i, // larz raha, laraz, larzish
    /(کانپ|کپکپ|تھرتھر|تھر تھر|لرز)/,
  ]},
];

// A parent describing themselves ("I'm shaking, I'm so scared", "main kaanp rahi hoon") is not the child's sign: those
// words are taken out before the rules run (the child's own signs in the same message still count).
const FIRST_PERSON = [
  /\b(i|i'm|im|i am|i was|i keep|i've been|i have been)\s+(still\s+|just\s+|so\s+|really\s+)?(shiver\w*|shaking|shaky|shook|trembl\w*|jitter\w*|quiver\w*)/gi,
  /\b(main|mein|mai)\s+(bhi\s+|khud\s+)?(\S+\s+){0,2}(kaanp|kanp|kaamp|lara?z)\w*(\s+\S+){0,2}\s+(hoon|hun|hu)\b/gi,
  /میں\s+(بھی\s+|خود\s+)?(\S+\s+){0,2}(کانپ|لرز)\S*(\s+\S+){0,2}\s+ہوں/g,
];

/** The warning signs in a message (none when nothing matches). Emergencies are triage.ts's: check that first. */
export function warningSigns(text: string): { signs: WarningSign[]; matched: string[] } {
  // Phone keyboards insert curly apostrophes ("doesn’t"): normalised as in triage.ts.
  const t = FIRST_PERSON.reduce((s, re) => s.replace(re, " "), text.normalize("NFC").replace(/[‘’ʼ`]/g, "'"));
  const signs: WarningSign[] = [];
  const matched: string[] = [];
  for (const r of RULES) if (r.any.some((re) => re.test(t))) { signs.push(r.id); matched.push(r.label); }
  return { signs, matched };
}
