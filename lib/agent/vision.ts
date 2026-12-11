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
Rules: list a sign only if you can actually see it. Describe colours and marks factually WITHOUT judging them — never use words like normal, healthy, fine, okay, or "no signs of distress". If unsure about a colour (lighting), still list it.`;

/** Small models still slip in reassurance ("skin appears normal"). Drop any such sentence before the parent sees it. */
const REASSURING = /\b(normal|normally|healthy|fine|okay|ok|well|good colou?r|no (obvious |visible |apparent )?(signs?|distress|problems?|concerns?|issues?|abnormalit\w*))\b|appears? (to be )?(comfortable|calm and well)|nothing (wrong|unusual|concerning)/i;
export function stripReassurance(text: string): string {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s.trim() && !REASSURING.test(s))
    .join(" ")
    .trim();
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
    `RULES FOR PHOTOS: Say what the photo seems to show and what it cannot show. Never say the child looks normal, healthy or fine. ` +
    `Explain which signs need a doctor and how urgently. If quality is poor, ask for a clearer photo in daylight.`
  );
}
