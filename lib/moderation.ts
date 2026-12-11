import { chatJSON } from "@/lib/llm/provider";
import { triageRules } from "@/lib/agent/triage";
import { MOD_NOTES } from "@/lib/moderation-notes";

/**
 * Community moderation agent.
 * 1) Rules: dangerous health advice, scams, personal data, abuse (deterministic).
 * 2) LLM review for subtler misinformation; produces a gentle correction.
 * Posts are never silently deleted for misinformation — a kind note is attached instead, so parents learn.
 * Notes are stored as {code, en, roman, ur}; fixed notes come from MOD_NOTES, so every language is hand-written.
 */
export interface ModNote { code: string; en: string; roman: string; ur: string }
export interface ModResult { status: "visible" | "flagged" | "hidden"; reason: string | null; note: ModNote | null; maskedContent: string }

const fixed = (code: keyof typeof MOD_NOTES): ModNote => ({ code, ...MOD_NOTES[code] });

/** The JSON stored in Post.modNote. */
export const noteJSON = (n: ModNote | null) => (n ? JSON.stringify(n) : null);

const DANGEROUS: { re: RegExp; reason: string; code: string }[] = [
  { re: /(honey|shehad|shahad|شہد|ghutti|گھٹی)/i, reason: "honey/ghutti for infants", code: "honey" },
  { re: /(stop|band kar|chor d|چھوڑ د|بند کر).{0,30}(medicine|dawa|dawai|دوا|lasix|furosemide|thyroxine|tablet)/i, reason: "stopping prescribed medicine", code: "stop_medicine" },
  { re: /(cure|ilaj ho gaya|theek ho jata|ٹھیک ہو جات|علاج ہو گیا|stem ?cell|miracle|mojza|معجزہ).{0,40}(down|syndrome|سنڈروم)?/i, reason: "cure claim", code: "cure" },
  { re: /(taweez|tawiz|تعویذ|dam karwa|دم کروا|hakeem|hakim|حکیم|jhaar phoonk|جھاڑ پھونک).{0,40}(instead|bajaye|بجائے|operation|surgery|آپریشن|doctor|ڈاکٹر)/i, reason: "replacing medical care", code: "replace_care" },
  { re: /(mother'?s fault|maa ki ghalti|ماں کی غلطی|curse|azab|عذاب|gunah ki saza|گناہ کی سزا)/i, reason: "blame/stigma", code: "blame" },
];

const ABUSE = /\b(stupid|idiot|pagal|paagal|bewakoof|kutta|kutti|harami|gaali)\b|پاگل|بیوقوف|حرامی/i;

export function maskPII(text: string) {
  return text
    .replace(/(\+?92|0)3\d{2}[\s-]?\d{7}/g, (m) => m.slice(0, 4) + "•••••" + m.slice(-2))
    .replace(/\b\d{5}-?\d{7}-?\d\b/g, "•••••-•••••••-•"); // CNIC
}

export async function moderate(content: string): Promise<ModResult> {
  const masked = maskPII(content);
  if (ABUSE.test(content)) return { status: "hidden", reason: "abusive language", note: fixed("abuse"), maskedContent: masked };
  // Emergency in a community post: point them to emergency care, don't wait for replies.
  const tri = triageRules(content);
  if (tri.level === "emergency") return { status: "visible", reason: "possible emergency", note: fixed("emergency"), maskedContent: masked };
  for (const d of DANGEROUS) {
    if (d.re.test(content)) {
      // Quick LLM sanity check to avoid false alarms (e.g. "I was told NOT to give honey").
      const v = await chatJSON<{ harmful: boolean }>([
        { role: "system", content: "You check parent-forum posts about babies with Down syndrome. Return JSON {\"harmful\": true|false}. harmful=true only if the post RECOMMENDS or ENDORSES the risky practice: " + d.reason + ". If the post warns against it or just asks a question, harmful=false." },
        { role: "user", content },
      ], { maxTokens: 40, light: true });
      if (v && v.harmful === false) return { status: "visible", reason: null, note: fixed(d.code), maskedContent: masked }; // still attach helpful info
      return { status: "flagged", reason: d.reason, note: fixed(d.code), maskedContent: masked };
    }
  }
  // LLM review for anything else that looks like medical advice.
  if (/(dawa|dawai|medicine|dose|mg|tablet|syrup|injection|دوا|شربت|انجکشن|ilaj|علاج|treatment)/i.test(content)) {
    const v = await chatJSON<{ harmful: boolean; reason: string; note_en: string; note_roman: string; note_ur: string }>([
      { role: "system", content: "You moderate a support forum for parents of children with Down syndrome in Pakistan. Return JSON {\"harmful\":bool,\"reason\":\"short\",\"note_en\":\"one kind sentence correcting it, or empty\",\"note_roman\":\"the same sentence in Roman Urdu (Urdu written in English letters), or empty\",\"note_ur\":\"the same sentence in Urdu script, or empty\"}. harmful=true only for advice that could hurt a child (wrong doses, stopping medicine, unproven cures, delaying emergency care). Sharing experiences or asking questions is NOT harmful." },
      { role: "user", content },
    ], { maxTokens: 300 });
    if (v?.harmful) {
      const ownNote = v.note_en?.trim();
      const note: ModNote = ownNote
        ? { code: "ai", en: ownNote, roman: v.note_roman?.trim() || MOD_NOTES.medicine_check.roman, ur: v.note_ur?.trim() || MOD_NOTES.medicine_check.ur }
        : fixed("medicine_check");
      return { status: "flagged", reason: v.reason || "possible unsafe advice", note, maskedContent: masked };
    }
  }
  return { status: "visible", reason: null, note: null, maskedContent: masked };
}
