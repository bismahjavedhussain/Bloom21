/**
 * Breathing check — decision rules (pure, unit-tested in scripts/test-breathing.ts).
 *
 * Measurements: the parent's TAP COUNT (WHO/IMCI method: count breaths for one full minute) and an
 * EXPERIMENTAL video estimate (ml/rr_core.py). On 100 children it had never seen, the video caught 23 of the 26
 * fast breathers and gave 6 false warnings to the other 74 (ml/models/rr_model_card.json). It still misses some, and
 * it hasn't been measured on parents' own recordings or on children with Down syndrome, so:
 *   1. Any danger sign → emergency, whatever the counts say.
 *   2. Only the tap count can give a "not fast" result.
 *   3. The video can only ESCALATE: at/above the threshold → fast, or "count again" when the parent counted fewer;
 *      below it → ask for a tap count, and say so when the model isn't sure of its own answer (videoUnclear).
 *   4. Fast breathing under 2 months is an emergency (IMCI: possible serious bacterial infection).
 * The result is never "normal".
 */

export type BreathResult =
  | "emergency"          // danger sign, or fast breathing under 2 months
  | "fast"               // fast breathing for age → see a doctor today
  | "counts_disagree"    // tap count not fast but video says fast → count again / see doctor today
  | "need_tap_count"     // no tap count; video below threshold or unclear → cannot decide from video alone
  | "not_fast_by_count"; // tap count below threshold (never described as "normal")

export const DANGER_SIGNS = [
  { id: "chest_indrawing", en: "The chest or the skin between the ribs pulls in with each breath", roman: "Har saans ke saath pasliyan/seena andar jata hai", ur: "ہر سانس کے ساتھ پسلیاں یا سینہ اندر جاتا ہے" },
  { id: "grunting", en: "Grunting, wheezing or a noisy sound with each breath", roman: "Har saans ke saath kharkharahat ya awaaz", ur: "ہر سانس کے ساتھ کھرکھراہٹ یا آواز" },
  { id: "blue", en: "Blue or grey lips, tongue or face", roman: "Hont, zuban ya chehra neela ya surmai", ur: "ہونٹ، زبان یا چہرہ نیلا یا سرمئی" },
  { id: "pauses", en: "Stops breathing for a few seconds at a time", roman: "Kuch second ke liye saans ruk jati hai", ur: "چند سیکنڈ کے لیے سانس رک جاتی ہے" },
  { id: "not_feeding", en: "Not feeding, or very sleepy and hard to wake", roman: "Doodh nahi pi raha, ya bohat sust aur jaag nahi raha", ur: "دودھ نہیں پی رہا، یا بہت سست اور جاگ نہیں رہا" },
] as const;
export type DangerSignId = (typeof DANGER_SIGNS)[number]["id"];

/** WHO IMCI fast-breathing thresholds (breaths per minute). */
export function whoThreshold(ageMonths: number): number {
  if (ageMonths < 2) return 60;
  if (ageMonths < 12) return 50;
  return 40;
}

export interface BreathInput {
  ageMonths: number;
  dangerSigns: DangerSignId[];
  tapBpm: number | null;       // breaths per minute from the parent's tap count (null if not done)
  videoBpm: number | null;     // the video estimate (null if no video / failed)
  videoQuality?: "good" | "low" | null; // "low": the model isn't sure of its own estimate
}

export interface BreathDecision {
  result: BreathResult;
  threshold: number;
  videoUnclear: boolean;       // the video check raised nothing, but it isn't sure: say so, never "no warning"
  reasons: string[];
}

export function decideBreathing(i: BreathInput): BreathDecision {
  const threshold = whoThreshold(i.ageMonths);
  const young = i.ageMonths < 2;
  const reasons: string[] = [];
  const videoFast = i.videoBpm != null && i.videoBpm >= threshold;
  const videoUnclear = !videoFast && i.videoQuality === "low";

  if (i.dangerSigns.length) {
    reasons.push(`danger sign(s): ${i.dangerSigns.join(", ")}`);
    return { result: "emergency", threshold, videoUnclear, reasons };
  }
  const tapFast = i.tapBpm != null && i.tapBpm >= threshold;
  if (tapFast || (i.tapBpm == null && videoFast)) {
    reasons.push(tapFast ? `tap count ${i.tapBpm} ≥ ${threshold}` : `video estimate ${i.videoBpm} ≥ ${threshold}`);
    if (young) reasons.push("fast breathing under 2 months is an emergency (WHO IMCI)");
    return { result: young ? "emergency" : "fast", threshold, videoUnclear, reasons };
  }
  if (i.tapBpm != null) {
    if (videoFast) {
      reasons.push(`tap count ${i.tapBpm} < ${threshold} but video estimate ${i.videoBpm} ≥ ${threshold}`);
      return { result: "counts_disagree", threshold, videoUnclear, reasons };
    }
    reasons.push(`tap count ${i.tapBpm} < ${threshold}`);
    return { result: "not_fast_by_count", threshold, videoUnclear, reasons };
  }
  reasons.push(i.videoBpm == null ? "no tap count and no usable video" : videoUnclear ? "video not clear enough" : "video alone cannot rule out fast breathing");
  return { result: "need_tap_count", threshold, videoUnclear, reasons };
}

/** Breaths per minute from a tap count over a measured number of seconds. */
export function tapsToBpm(taps: number, seconds: number): number | null {
  if (seconds < 20 || taps < 3) return null; // too short to be meaningful
  return Math.round((taps * 60) / seconds);
}
