import { visionJSON } from "@/lib/llm/provider";
import { VISION_SIGNS, type VisionSign } from "./vision-signs";
export { VISION_SIGNS, type VisionSign };

/**
 * Photo questions. A vision model reports ONLY what is visible, using a fixed vocabulary of signs.
 * Safety design (mirrors the text triage):
 *  - Findings can RAISE urgency, never lower it. "No signs seen" is never used as reassurance.
 *  - Blue/grey colour or chest pulling in → emergency (false alarms are the safe failure).
 *  - Everything the model says is labelled to the parent as "AI view of the photo — may be wrong".
 *  - Photos are analysed in memory and never stored.
 */


export interface VisionFindings {
  description: string;            // short, plain description of what is visible
  signs: VisionSign[];            // only from VISION_SIGNS
  quality: "good" | "poor";       // blur / dark / too far
  is_child_photo: boolean;
  level: "emergency" | "urgent" | "none";
}

const PROMPT = (question: string) => `You are helping a parent of a baby or child with Down syndrome. Look at the photo and report ONLY what is clearly visible.
Parent's question: "${question.slice(0, 400)}"
Return ONLY JSON:
{"description":"1-2 short plain English sentences describing what is visible (body part, colour, marks). Do NOT diagnose.",
 "signs":[zero or more of: ${Object.keys(VISION_SIGNS).map((k) => `"${k}"`).join(", ")}],
 "quality":"good" or "poor" (poor = blurry, dark, too far, or the relevant body part not visible),
 "is_child_photo": true or false}
Rules: list a sign only if you can actually see it. Describe colours and marks factually WITHOUT judging them — never use words like normal, healthy, fine, okay, or "no signs of distress". Write only what IS there, never what is missing ("no marks", "no rash"). If unsure about a colour (lighting), still list it.`;

// Small models still slip in reassurance: "the skin appears normal", "no obvious marks", "not blue".
const BETWEEN = String.raw`(?:(?!(?:and|but|with|on|in)\b)[a-z'’-]+\s+)`; // "no [visible chest] marks"
const SIGN = String.raw`(?:signs?|marks?|markings?|spots?|rash\w*|bruis\w*|swelling|lesions?|redness|discolou?ration|abnormalit\w*|injur\w*|wounds?|scars?|cuts?|burns?|bleeding|irritation|discharge|distress|pain|problems?|concerns?|issues?|retractions?|in-?drawing|pulling|cyanosis|pallor|paleness|jaundice|yellowing|difficult\w*)`;
const NONE_SEEN = String.raw`\b(?:no|without(?: any)?|free of)\s+${BETWEEN}{0,3}?${SIGN}\b`;
const REASSURING = new RegExp(
  String.raw`\b(?:normal|normally|healthy|fine|okay|ok|well|good colou?r)\b|${NONE_SEEN}` +
  String.raw`|\bnot (?:look |appear |seem |visibly )?(?:blue|bluish|gr[ae]y|pale|yellow|red|swollen|labou?red)\b` +
  String.raw`|appears? (?:to be )?(?:comfortable|calm and well)|nothing (?:wrong|unusual|concerning)`, "i");
/** "Nothing seen" as the end of a sentence: "The chest is bare, [with no marks or rash visible on the skin]". */
const NONE_SEEN_END = new RegExp(
  String.raw`[\s,;]*(?:\b(?:and|with|has|have|shows?|showing|there (?:is|are))\s+)*${NONE_SEEN}` +
  String.raw`(?:(?:\s*,\s*|\s+)(?:(?:or|and|nor)\s+)?${BETWEEN}{0,2}?${SIGN}\b)*` +
  String.raw`(?:\s+(?:is|are|can be))?(?:\s+(?:visible|present|seen|noted|apparent|evident))?` +
  String.raw`(?:\s+(?:on|in|around|across)(?:\s+(?!(?:and|but|with)\b)[a-z'’-]+){1,5})?[\s.!?]*$`, "i");

/** Takes the reassurance out before anyone reads it (the parent, the planner, Sage). What the photo does show stays. */
export function stripReassurance(text: string): string {
  return text.split(/(?<=[.!?])\s+/).map((sentence) => {
    if (!REASSURING.test(sentence)) return sentence;
    // "The skin looks normal, but the lips are bluish": each side is judged by itself
    return sentence.split(/[\s,;]+(?:but|however|although|though|except(?: for| that)?|other than|apart from)[\s,]+/i)
      .map((part) => {
        if (!REASSURING.test(part)) return part;
        const facts = part.replace(NONE_SEEN_END, "");
        return facts.trim().split(/\s+/).length > 2 && !REASSURING.test(facts) ? facts : "";
      })
      .map((part) => part.trim().replace(/[\s,;.!?]+$/, "")).filter(Boolean)
      .map((part) => `${part[0].toUpperCase()}${part.slice(1)}.`).join(" ");
  }).filter((s) => s.trim()).join(" ").trim();
}

export async function analyzePhoto(imageDataUrl: string, question: string): Promise<VisionFindings | null> {
  const raw = await visionJSON<{ description?: unknown; signs?: unknown; quality?: unknown; is_child_photo?: unknown }>(PROMPT(question), imageDataUrl, { maxTokens: 400 });
  if (!raw) return null;
  const signs = (Array.isArray(raw.signs) ? raw.signs : [])
    .map(String)
    .filter((s): s is VisionSign => s in VISION_SIGNS);
  const uniq = [...new Set(signs)];
  const level = uniq.some((s) => VISION_SIGNS[s].level === "emergency")
    ? "emergency"
    : uniq.some((s) => VISION_SIGNS[s].level === "urgent")
      ? "urgent"
      : "none";
  return {
    description: typeof raw.description === "string" ? stripReassurance(raw.description.slice(0, 400)) : "",
    signs: uniq,
    quality: raw.quality === "poor" ? "poor" : "good",
    is_child_photo: raw.is_child_photo !== false,
    level,
  };
}

/** Context block for the answer model. */
export function findingsContext(f: VisionFindings): string {
  return (
    `PHOTO OBSERVATIONS (from an AI vision model — may be wrong; never use them to reassure):\n` +
    `- Visible: ${f.description || "not described"}\n` +
    `- Signs flagged: ${f.signs.length ? f.signs.map((s) => VISION_SIGNS[s].en).join(", ") : "none flagged (this does NOT mean the child is fine)"}\n` +
    `- Photo quality: ${f.quality}${f.is_child_photo ? "" : " — this may not be a photo of the child"}\n` +
    `RULES FOR PHOTOS: Near the start, say in one sentence what the photo seems to show, and in one sentence that a photo can't show whether the child is well. ` +
    `If they ask about breathing, a photo can't show how fast or how hard a child breathes: watch and count for a full minute. ` +
    `Never say the child looks normal, healthy or fine, or that the photo shows no marks or signs. ` +
    `Explain which signs need a doctor and how urgently. If quality is poor, ask for a clearer photo in daylight.`
  );
}
