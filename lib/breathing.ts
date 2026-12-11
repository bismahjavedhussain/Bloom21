/**
 * Breathing check — decision rules (pure, unit-tested in scripts/test-breathing.ts).
 *
 * Measurements: the parent's TAP COUNT (WHO/IMCI method: count breaths for one full minute) and an
 * EXPERIMENTAL video estimate (SAANS M1 model, ml/models/rr_model_card.json). The video model reads LOW on
 * fast breathing (cross-validated sensitivity only ~40% at the WHO threshold), so:
 *   1. Any danger sign → emergency, whatever the counts say.
 *   2. Only the tap count can give a "not fast" result.
 *   3. The video can only ESCALATE: at/above the threshold → fast; within the safety margin → ask for a tap count.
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

/** Safety margin from the model card: flag when video estimate >= threshold - margin (≈92% sensitivity, CV). */
export const VIDEO_ESCALATION_MARGIN = 11;

export interface BreathInput {
  ageMonths: number;
  dangerSigns: DangerSignId[];
  tapBpm: number | null;       // breaths per minute from the parent's tap count (null if not done)
  videoBpm: number | null;     // average of the video clips (null if no video / failed)
  videoQuality?: "good" | "low" | null;
}

export interface BreathDecision {
  result: BreathResult;
  threshold: number;
  nearLimitByVideo: boolean;
  reasons: string[];
}

export function decideBreathing(i: BreathInput): BreathDecision {
  const threshold = whoThreshold(i.ageMonths);
  const young = i.ageMonths < 2;
  const reasons: string[] = [];
  const videoFast = i.videoBpm != null && i.videoBpm >= threshold;
  const nearLimitByVideo = i.videoBpm != null && i.videoBpm >= threshold - VIDEO_ESCALATION_MARGIN;

  if (i.dangerSigns.length) {
    reasons.push(`danger sign(s): ${i.dangerSigns.join(", ")}`);
    return { result: "emergency", threshold, nearLimitByVideo, reasons };
  }
  const tapFast = i.tapBpm != null && i.tapBpm >= threshold;
  if (tapFast || (i.tapBpm == null && videoFast)) {
    reasons.push(tapFast ? `tap count ${i.tapBpm} ≥ ${threshold}` : `video estimate ${i.videoBpm} ≥ ${threshold}`);
    if (young) reasons.push("fast breathing under 2 months is an emergency (WHO IMCI)");
    return { result: young ? "emergency" : "fast", threshold, nearLimitByVideo, reasons };
  }
  if (i.tapBpm != null) {
    if (videoFast) {
      reasons.push(`tap count ${i.tapBpm} < ${threshold} but video estimate ${i.videoBpm} ≥ ${threshold}`);
      return { result: "counts_disagree", threshold, nearLimitByVideo, reasons };
    }
    reasons.push(`tap count ${i.tapBpm} < ${threshold}`);
    return { result: "not_fast_by_count", threshold, nearLimitByVideo, reasons };
  }
  reasons.push(i.videoBpm == null ? "no tap count and no usable video" : nearLimitByVideo ? "video close to the limit" : "video alone cannot rule out fast breathing");
  return { result: "need_tap_count", threshold, nearLimitByVideo, reasons };
}

/** Breaths per minute from a tap count over a measured number of seconds. */
export function tapsToBpm(taps: number, seconds: number): number | null {
  if (seconds < 20 || taps < 3) return null; // too short to be meaningful
  return Math.round((taps * 60) / seconds);
}
