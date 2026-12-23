import { chatText, fallbackModels } from "@/lib/llm/provider";
import { LANG_RULE } from "@/lib/agent/prompts";
import type { Lang, Msg } from "./index";
import { fixScript } from "./script";

/**
 * Faithful translation of a Sage answer (or a community post) into another of the family's languages.
 * A translation is shown only if it passes checks, so a parent never reads a garbled or softened version:
 *   - the right script (Urdu script for ur; no Urdu script for roman/en)
 *   - every [n] citation kept, none invented
 *   - every number kept (doses, phone numbers, ages); Urdu digits are normalised
 *   - no reassurance the original didn't have ("don't worry", "normal"…)
 *   - a sane length
 * One retry with a stricter prompt; then { ok: false } and the screen shows "translation unavailable".
 * Fixed safety text (emergencies, MED_SAFETY, ASK_CITY) is never passed through here: it exists in all 3 languages.
 */
const NAMES: Record<Lang, string> = { en: "English", roman: "Roman Urdu (Urdu written in English letters)", ur: "Urdu (Urdu script)" };
/** Everyday child-care words the small model gets wrong without help (seen in testing: "worried" → "kharid", "sitting" → "bhaat"). */
const GLOSSARY: Partial<Record<Lang, string>> = {
  roman: `Use these words: worried = pareshan; cough = khansi; fever = bukhar; nose = naak; lips = hont; blue = neela; saline drops = saline drops; chest or ribs pulling in = pasliyan andar jana; grunting = kharkharahat; nearest = sab se qareebi; hospital emergency = hospital ki emergency; sitting/sit = baithna; standing = khara hona; walking = chalna; crawling = ghutnon ke bal chalna; rolling over = karwat lena; tummy time = tummy time (pet ke bal litana); feeding = doodh pilana; breathing = saans; milestone = milestone; your baby / your child = aap ka bacha (keep the child's gender exactly as in the original; if it is not given, use "bacha"); doctor, test, therapy, physiotherapy stay in English.`,
  ur: `Use these words: worried = پریشان؛ cough = کھانسی؛ fever = بخار؛ nose = ناک؛ lips = ہونٹ؛ blue = نیلا؛ saline drops = سیلائن ڈراپس؛ chest or ribs pulling in = پسلیاں اندر جانا؛ grunting = کھرکھراہٹ؛ nearest = سب سے قریبی؛ sitting = بیٹھنا؛ standing = کھڑا ہونا؛ walking = چلنا؛ crawling = گھٹنوں کے بل چلنا؛ rolling over = کروٹ لینا؛ tummy time = پیٹ کے بل لٹانا (ٹمی ٹائم)؛ feeding = دودھ پلانا؛ breathing = سانس؛ your baby = آپ کا بچہ (keep the child's gender exactly as in the original; if it is not given, use "بچہ").`,
  en: `Translate Urdu words naturally: bacha = baby or child; pareshan = worried; baithna = sitting. Keep the child's gender as in the original.`,
};
const NEXT: Record<Lang, string> = { en: "Next step:", roman: "Agla qadam:", ur: "اگلا قدم:" };
const URDU = /[؀-ۿ]/g;
const LETTERS = /[A-Za-z؀-ۿ]/g;
const REASSURE: RegExp[] = [/don'?t worry|nothing to worry|no need to worry|(it|this) is (perfectly )?normal|completely normal|perfectly fine/i,
  /fikar na kar|fikr na kar|pareshan na h|bilkul normal|normal hai|ghabrayen nahi|ghabrayein nahi|ghabraiye nahi/i,
  /فکر نہ کر|پریشان نہ ہو|بالکل نارمل|نارمل ہے|گھبرائیں نہیں|گھبرائیے نہیں/];

/**
 * One worked example, given to the model as a previous turn. Small models translate far better from an example
 * than from rules alone. Sage speaks in the feminine form, matching the fixed texts ("bata sakti hoon").
 */
const EXAMPLE: Msg = {
  en: "I understand you're worried about your baby's cough.\n- Give small, frequent feeds and keep the baby upright after feeding [1].\nNext step: If the baby breathes fast or has a fever, go to the nearest hospital emergency right away.",
  roman: "Main samajh sakti hoon ke aap bachay ki khansi ki wajah se pareshan hain.\n- Thora thora aur baar baar doodh pilayein, aur doodh ke baad bachay ko seedha rakhein [1].\nAgla qadam: Agar bacha tez saans le ya bukhar ho, to foran sab se qareebi hospital ki emergency jayein.",
  ur: "میں سمجھ سکتی ہوں کہ آپ بچے کی کھانسی کی وجہ سے پریشان ہیں۔\n- تھوڑا تھوڑا اور بار بار دودھ پلائیں، اور دودھ کے بعد بچے کو سیدھا رکھیں [1]۔\nاگلا قدم: اگر بچہ تیز سانس لے یا بخار ہو تو فوراً سب سے قریبی ہسپتال کی ایمرجنسی جائیں۔",
};

const toLatinDigits = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
// Citations as single sources: "[1, 4, 5]" (Gemini often groups them) counts as [1] [4] [5], so a translation that
// writes them apart (or together) is not "inventing" or "losing" a source (2026-12-11, translations were rejected).
const CITE_GROUP = /\[(\d+(?:\s*[,،]\s*\d+)*)\]/g;
const citations = (s: string) => [...new Set([...toLatinDigits(s).matchAll(CITE_GROUP)].flatMap((m) => m[1].split(/\s*[,،]\s*/).map((n) => `[${n}]`)))].sort();
const numbers = (s: string) => {
  const noCites = toLatinDigits(s).replace(CITE_GROUP, " ");
  return [...new Set((noCites.match(/\d+(?:[.,]\d+)?/g) || []).map((n) => n.replace(",", ".")))].sort();
};

/**
 * A small model can get stuck repeating itself ("khaali khaali khaali…" hundreds of times, seen in testing).
 * True when one word repeats 6+ times in a row, or one word is over a quarter of a longer text.
 */
export function looksRepetitive(s: string): boolean {
  const words = s.toLowerCase().match(/[\p{L}\p{N}']+/gu) || [];
  if (words.length < 12) return false;
  let run = 1;
  for (let i = 1; i < words.length; i++) {
    run = words[i] === words[i - 1] ? run + 1 : 1;
    if (run >= 6) return true;
  }
  if (words.length < 40) return false;
  const counts = new Map<string, number>();
  for (const w of words) if (w.length > 2) counts.set(w, (counts.get(w) || 0) + 1);
  return Math.max(0, ...counts.values()) / words.length > 0.25;
}

export function checkTranslation(source: string, out: string, to: Lang, sourceCount: number): string | null {
  const t = out.trim();
  if (!t) return "empty";
  if (looksRepetitive(t) && !looksRepetitive(source)) return "repeats itself";
  const letters = (t.match(LETTERS) || []).length || 1;
  const urdu = (t.match(URDU) || []).length / letters;
  if (to === "ur" && urdu < 0.5) return "not in Urdu script";
  if (to !== "ur" && urdu > 0.05) return "contains Urdu script";
  const srcC = citations(source), outC = citations(t);
  if (srcC.some((c) => !outC.includes(c))) return "lost a citation";
  if (outC.some((c) => !srcC.includes(c) || Number(c.slice(1, -1)) > sourceCount)) return "invented a citation";
  const srcN = numbers(source), outN = numbers(t);
  if (srcN.some((n) => !outN.includes(n))) return "lost a number";
  for (const re of REASSURE) if (re.test(t) && !REASSURE.some((r) => r.test(source))) return "added reassurance";
  const ratio = t.length / Math.max(1, source.length);
  // Short texts change length a lot ("AoA" → "Assalam o alaikum"), so they get a wider band.
  const short = source.trim().length < 40;
  if (ratio < (short ? 0.2 : 0.35) || ratio > (short ? 8 : 3.2)) return "length looks wrong";
  return null;
}

/**
 * A parent's question in each language, for "question" translations (Roman Urdu typed to Sage → Urdu script). The
 * answer-style example made small models ANSWER the question instead of rewriting it (2026-12-11: the live
 * conversion was always rejected, as an answer is far longer than the question).
 */
const QUESTION_EXAMPLE: Record<Lang, string> = {
  en: "My son is 3 months old and doesn't feed well. What should I do?",
  roman: "Mera beta 3 mahine ka hai aur doodh theek se nahi peeta. Kya karun?",
  ur: "میرا بیٹا 3 مہینے کا ہے اور دودھ ٹھیک سے نہیں پیتا۔ کیا کروں؟",
};

export async function translate(text: string, from: Lang, to: Lang, opts: { sourceCount?: number; kind?: "answer" | "post" | "question" } = {}): Promise<{ ok: boolean; text: string; why?: string }> {
  if (!text.trim() || from === to) return { ok: true, text };
  const question = opts.kind === "question";
  const kind = opts.kind === "post" ? "a message a parent wrote in a support group" : "a health answer for parents of a child with Down syndrome";
  const intro = question
    ? `You rewrite a question a parent typed to a health assistant, from ${NAMES[from]} into ${NAMES[to]}. Do NOT answer it, explain it, or add anything: write the very same question in ${NAMES[to]}, as the parent would have typed it.`
    : `You translate ${kind}. Translate the user's text faithfully from ${NAMES[from]} into ${NAMES[to]}.`;
  const example = question ? QUESTION_EXAMPLE : EXAMPLE;
  const base = `${intro}
Rules:
- Keep the meaning exactly. Do not add, remove, soften or strengthen anything. Do not add advice or reassurance.
- Keep every citation marker such as [1] or [2] exactly, in the same places.
- Keep every number, dose, age and phone number exactly as written.
- Keep the same line breaks, "- " bullets and numbered lines, and **bold** markers.
- A line starting with "${NEXT[from]}" must start with "${NEXT[to]}".
- ${LANG_RULE[to]}
- ${GLOSSARY[to] ?? ""}
Output ONLY the translation, with no notes.`;
  let why = "";
  // Two tries on the light model, then one on the first backup model (a model can fail the checks again and again,
  // e.g. by answering instead of translating; another model usually doesn't).
  const backup = fallbackModels()[0];
  const tries = backup ? 3 : 2;
  for (let attempt = 0; attempt < tries; attempt++) {
    const system = attempt === 0 ? base : `${base}\nYour previous translation was rejected because it ${why}. Follow every rule exactly this time.`;
    let out = "";
    try {
      out = (await chatText([
        { role: "system", content: system },
        { role: "user", content: example[from] },
        { role: "assistant", content: example[to] },
        { role: "user", content: text },
      ], { maxTokens: 1600, temperature: attempt === 0 ? 0.2 : 0, light: true, ...(attempt === 2 ? { model: backup } : {}) })).trim();
      // The same script guard as Sage's answers (stray accents or Urdu letters in Roman Urdu, and so on).
      if (process.env.SCRIPT_GUARD !== "off") out = fixScript(out, to);
    } catch (e) {
      why = `failed (${(e as Error).message})`;
      continue;
    }
    const problem = checkTranslation(text, out, to, opts.sourceCount ?? 99);
    if (!problem) return { ok: true, text: out };
    why = problem;
  }
  return { ok: false, text: "", why };
}
