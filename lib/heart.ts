/**
 * Heart watch: the rules. Pure (no database, no AI), so the phone and the server decide the same way.
 * Unit tests: scripts/test-heart.ts. How the limits were chosen: scripts/sim-heart.ts.
 *
 * About half of babies with Down syndrome are born with a heart condition, and a heart that is starting to struggle often
 * shows in how the child breathes while asleep. The WHO limits (lib/breathing.ts) are one number for every child of an age: a
 * baby who usually takes 28 breaths a minute can climb to 45 without ever reaching 50. So once a week the parent films their
 * sleeping child for a minute, the video model counts the breaths, and the count is compared with THIS child's own usual rate,
 * together with what the parent has noticed, the weight and a fever.
 *
 * What it is built on:
 *   - CHAT2, the parents' version of the Congenital Heart Assessment Tool (Gaskin, Smith, Wray, Cardiology in the Young,
 *     CC BY 4.0). Green = "usual breathing rate and usual effort for your baby"; amber, contact the heart team = "more
 *     breathless, faster or slower breathing rate", feeding, colour, sleep, weight, a worried parent; red = an emergency.
 *   - Rusconi 1994 (Pediatric Pulmonology): two counts 30 to 60 minutes apart in a sleeping child differ little (SD 1.7
 *     breaths; awake 2.5). So the child is filmed asleep.
 *   - WHO IMCI: the fast-breathing limits, and "repeat the count" before calling a young baby's breathing fast.
 *
 * What it must never do: say that a child is fine. It only raises a concern; everything else is just "saved".
 *   1. A danger sign is an emergency, whatever the count says.
 *   2. One video count alone never sends a family out: the video sometimes counts double (2 of the 87 clear clips in the
 *      final test). A count that stands out is checked again: by the parent's own count when it may be double, else by a
 *      second film. Standing out twice, or together with something else, does.
 *   3. A count that stands out never becomes part of the usual rate, so a slow rise can't turn into the new usual.
 *
 * A HEART DOCTOR HAS TO CONFIRM the numbers in LIMITS and the levels in HEART_SIGNS before families rely on this.
 */
import { DANGER_SIGNS, whoThreshold, type DangerSignId } from "./breathing";

/** Every number a heart doctor may want to change. */
export const LIMITS = {
  /** Offered under this age (months): the video model and WHO's limits are for children under 5. */
  maxAgeMonths: 60,
  /** The video model's own sureness (0 to 1). Below this the clip isn't used: film again. */
  minSure: 0.25,
  /** The usual rate: the middle one of the last `usualOf` good counts in sleep, none older than `usualWeeks`; at least `learnFrom`. */
  learnFrom: 3, usualOf: 8, usualWeeks: 12, usualShare: 0.5,
  /** One count this much above the usual (breaths a minute, or share of the usual, whichever is more) is checked again. */
  bigRise: { breaths: 8, share: 0.25 },
  /** This much above the usual twice in a row, or once together with something else, means a doctor today. A cold or a fever
   *  makes breathing faster by itself (in the simulation colds caused half of all false concerns): then only `bigRise` counts. */
  rise: { breaths: 6, share: 0.2 },
  /** This many times the usual looks like the video counting double: the parent counts, at once. */
  double: 1.6,
  /** Slower than usual counts too (CHAT2): a bigger change, seen on two different days. */
  drop: { breaths: 8, share: 0.3 },
  /** Two weekly counts are "in a row" when no more than this many days apart. */
  inARowDays: 21,
  /** A second count belongs to the first for this many hours. (The parent is asked to film again after about 30 minutes.) */
  recheckHours: 24,
  /** Otherwise two counts can confirm each other when they are at least this many hours apart ("another day"). */
  anotherDayHours: 12,
  /** Fever: 38°C or more. Under this age (months) it is an emergency by itself. */
  feverEmergencyUnderMonths: 3,
  /** Weight that isn't going up: under `underMonths`, no gain over `days` days or more. */
  weightFlat: [{ underMonths: 3, days: 14 }, { underMonths: 6, days: 21 }, { underMonths: 12, days: 28 }],
  /** Weight lost since the last weighing (share). Weighings from the first 2 weeks of life, or older than 90 days, aren't compared. */
  weightLoss: 0.05, weightFromAgeDays: 14, weightMaxDays: 90,
  /** When to film next (days): while learning, after a count that was faster or slower, every week. */
  nextLearning: 2, nextAfterRise: 3, nextAfterDrop: 1, nextWeekly: 7,
  /** A concern nobody has marked as seen by a doctor stays on the child's page this long. */
  concernDays: 30,
};
export type Limits = typeof LIMITS;

/** Any one of these is an emergency: the 5 of the breathing check, and 3 more from CHAT2's red list. */
export const HEART_DANGERS = [...DANGER_SIGNS.map((d) => d.id), "pale_cold", "puffy", "floppy"] as const;
export type HeartDangerId = DangerSignId | "pale_cold" | "puffy" | "floppy";

export type HeartLevel = "emergency" | "today" | "soon" | "recheck" | "learning" | "none";
const RANK: Record<HeartLevel, number> = { none: 0, learning: 1, recheck: 2, soon: 3, today: 4, emergency: 5 };

/**
 * What the parent ticks when it is new or worse since last time (CHAT2's amber list), and what ONE of them means, for a child
 * without and with a heart condition on record. null: it only counts together with a change in the breathing.
 */
export const HEART_SIGNS = [
  { id: "tires", feeding: true, alone: "today", withHeart: "today" }, //      tired or breathless in feeds, feeds take longer
  { id: "sweats", feeding: true, alone: "today", withHeart: "today" }, //     sweats in feeds
  { id: "less_milk", feeding: false, alone: "today", withHeart: "today" }, // takes less, keeps vomiting, fewer wet nappies
  { id: "pale", feeding: false, alone: "today", withHeart: "today" }, //      paler, or cool and sweaty hands and feet
  { id: "sleepy", feeding: false, alone: "today", withHeart: "today" }, //    sleepier, quieter, harder to settle
  { id: "cold", feeding: false, alone: null, withHeart: "soon" }, //          a cold, a cough, noisier breathing
  { id: "worried", feeding: false, alone: "soon", withHeart: "today" }, //    "I'm worried, even if I can't say why"
] as const;
export type HeartSignId = (typeof HEART_SIGNS)[number]["id"];

/** Why a check got its level. The words for each code are in lib/i18n/strings/heart.ts. */
export type HeartReason =
  | { code: "danger"; id: HeartDangerId }
  | { code: "fever_young" }
  | { code: "two_signs" } //                                      tires AND sweats in feeds
  | { code: "fast" | "fast_once"; bpm: number; limit: number } //  at or over WHO's limit: certain enough, or once by the video
  | { code: "faster" | "faster_once" | "bit_faster" | "slower" | "slower_once"; bpm: number; usual: number }
  | { code: "sign"; id: HeartSignId }
  | { code: "fever_heart" }
  | { code: "weight_flat"; days: number }
  | { code: "weight_loss"; from: number; to: number };
type Code = HeartReason["code"];

/** Said on the result, but not a concern: awake; a fever or a cold makes breathing faster; the second count was back down. */
export type HeartNote = "awake" | "fever" | "cold" | "second_lower";

export interface HeartInput {
  at: Date;
  ageMonths: number;
  asleep: boolean;
  /** Breaths a minute; null when nothing was counted (or the video wasn't clear). */
  bpm: number | null;
  /** Who counted: the video model, or the parent tapping along with each breath. */
  by: "video" | "parent";
  signs: HeartSignId[];
  dangers: HeartDangerId[];
  fever: boolean;
  weightKg: number | null;
}

/** An earlier check, as saved. `seenAt`: when the parent said that a doctor has seen the child about it. */
export interface HeartPast extends HeartInput { level: HeartLevel; reasons: HeartReason[]; seenAt: Date | null }

export interface HeartResult {
  level: HeartLevel;
  reasons: HeartReason[];
  notes: HeartNote[];
  /** The usual rate this count was compared with (null: still learning, or filmed awake). */
  usual: number | null;
  /** Good counts in sleep so far, this one included ("2 of 3"). */
  learned: number;
  /** WHO's fast-breathing limit at this age. */
  limit: number;
  /** Only for "recheck": the parent counts at once (the video may be wrong), or films again in about half an hour. */
  again: "count" | "film" | null;
}

const DAY = 86400000;
const daysBetween = (later: Date, earlier: Date) => (later.getTime() - earlier.getTime()) / DAY;
const newestFirst = (a: { at: Date }, b: { at: Date }) => b.at.getTime() - a.at.getTime();
const beyond = (diff: number, usual: number, l: { breaths: number; share: number }) => diff >= Math.max(l.breaths, l.share * usual);

const UP: Code[] = ["fast", "fast_once", "faster", "faster_once", "bit_faster"];
const DOWN: Code[] = ["slower", "slower_once"];
const has = (p: { reasons: HeartReason[] }, codes: Code[]) => p.reasons.some((r) => codes.includes(r.code));

/** May this count be part of the usual rate? Filmed asleep, the child well, and not standing out itself. */
export function countsForUsual(p: Omit<HeartPast, "seenAt">): boolean {
  return p.asleep && p.bpm != null && !p.fever && !p.dangers.length && p.signs.every((s) => s === "worried") && !has(p, [...UP, ...DOWN]);
}

/**
 * The child's usual breathing rate in sleep, from the good counts before `at` (null: still learning), and how many there are.
 * After a doctor has seen the child about their breathing, it is learned afresh: a new medicine or an operation changes it.
 */
export function usualRate(history: HeartPast[], at: Date, limits: Limits = LIMITS): { bpm: number | null; learned: number } {
  const restarts = history.filter((p) => p.seenAt && has(p, [...UP, ...DOWN])).map((p) => p.seenAt!.getTime());
  const from = Math.max(at.getTime() - limits.usualWeeks * 7 * DAY, ...restarts);
  const good = history.filter((p) => p.at < at && p.at.getTime() >= from && countsForUsual(p)).sort(newestFirst).slice(0, limits.usualOf);
  if (good.length < limits.learnFrom) return { bpm: null, learned: good.length };
  const sorted = good.map((p) => p.bpm!).sort((a, b) => a - b), i = (sorted.length - 1) * limits.usualShare;
  return { bpm: (sorted[Math.floor(i)] + sorted[Math.ceil(i)]) / 2, learned: good.length };
}

/** A weight that went down, or that should have gone up by now. */
function weightReason(c: HeartInput, history: HeartPast[], limits: Limits): HeartReason | null {
  if (c.weightKg == null) return null;
  const ageDays = c.ageMonths * 30.44;
  const earlier = history.filter((p) => {
    const ago = daysBetween(c.at, p.at);
    return p.weightKg != null && ago > 0 && ago <= limits.weightMaxDays && ageDays - ago >= limits.weightFromAgeDays;
  }).sort(newestFirst);
  if (earlier.length && c.weightKg <= earlier[0].weightKg! * (1 - limits.weightLoss)) return { code: "weight_loss", from: earlier[0].weightKg!, to: c.weightKg };
  const rule = limits.weightFlat.find((w) => c.ageMonths < w.underMonths);
  const before = rule && earlier.find((p) => daysBetween(c.at, p.at) >= rule.days);
  return before && c.weightKg <= before.weightKg! ? { code: "weight_flat", days: Math.round(daysBetween(c.at, before.at)) } : null;
}

/** What settles a "recheck": the parent's own count, when the video may have counted double, or else a second film. */
export function recheckWith(p: { by: HeartInput["by"]; reasons: HeartReason[] }, limits: Limits = LIMITS): "count" | "film" {
  return p.reasons.some((r) => r.code === "fast_once" || (r.code === "faster_once" && p.by === "video" && r.bpm >= limits.double * r.usual)) ? "count" : "film";
}

/** The decision for one check. `heart`: a heart condition is on record, repaired or not. */
export function assessHeart(c: HeartInput, history: HeartPast[], heart: boolean, limits: Limits = LIMITS): HeartResult {
  const past = history.filter((p) => p.at < c.at).sort(newestFirst);
  const limit = whoThreshold(c.ageMonths);
  const reasons: HeartReason[] = [], notes: HeartNote[] = [];
  let level = "none" as HeartLevel; // (`as`: it is set inside raise())
  const raise = (l: HeartLevel, r: HeartReason) => { reasons.push(r); if (RANK[l] > RANK[level]) level = l; };

  // 1. Emergencies that need no count
  for (const id of c.dangers) raise("emergency", { code: "danger", id });
  if (c.fever && c.ageMonths < limits.feverEmergencyUnderMonths) raise("emergency", { code: "fever_young" });
  const feeding = HEART_SIGNS.filter((s) => s.feeding && c.signs.includes(s.id)).length;
  if (feeding > 1) raise("emergency", { code: "two_signs" });

  // 2. The count: against WHO's limit, then (asleep only) against the child's own usual
  const { bpm: usual, learned } = usualRate(past, c.at, limits);
  const weight = weightReason(c, past, limits);
  const last = past.find((p) => p.bpm != null);
  const gap = last ? daysBetween(c.at, last.at) : Infinity;
  /** This is the second film that the app asked for, because the first one stood out. */
  const second = last?.level === "recheck" && gap * 24 <= limits.recheckHours;
  /** The count before this one, when the two can confirm each other: that second film, or an earlier day. */
  const before = last && (second || (gap * 24 >= limits.anotherDayHours && gap <= limits.inARowDays)) ? last : null;
  if (c.bpm != null) {
    const bpm = c.bpm, diff = usual != null && c.asleep ? bpm - usual : 0;
    const warm = c.fever || c.signs.includes("cold"), other = c.signs.some((x) => x !== "cold") || !!weight;
    const big = usual != null && beyond(diff, usual, limits.bigRise);
    if (bpm >= limit) {
      // Certain enough: the parent's own count, a sign or a fever with it, or a second time. Under 2 months this is an
      // emergency (WHO), and with sweating or tiring in feeds it is one at any age (triage.ts).
      if (c.by === "parent" || warm || other || (before && has(before, UP))) raise(c.ageMonths < 2 || feeding ? "emergency" : "today", { code: "fast", bpm, limit });
      else raise("recheck", { code: "fast_once", bpm, limit });
    } else if (usual != null && (big || ((second || !warm) && beyond(diff, usual, limits.rise)))) {
      if (other || (before && has(before, UP))) raise("today", { code: "faster", bpm, usual });
      else if (big) raise("recheck", { code: "faster_once", bpm, usual });
      else reasons.push({ code: "bit_faster", bpm, usual });
    } else if (usual != null && beyond(-diff, usual, limits.drop)) {
      if (other || (before && has(before, DOWN))) raise("today", { code: "slower", bpm, usual });
      else reasons.push({ code: "slower_once", bpm, usual });
    } else if (second) notes.push("second_lower");
    if (!c.asleep) notes.push("awake");
  }

  // 3. What the parent noticed, a fever, the weight
  for (const s of HEART_SIGNS) if (c.signs.includes(s.id)) {
    const l = heart ? s.withHeart : s.alone;
    if (l) raise(l, { code: "sign", id: s.id });
  }
  if (c.fever && heart && c.ageMonths >= limits.feverEmergencyUnderMonths) raise("today", { code: "fever_heart" });
  if (weight) raise(heart ? "today" : "soon", weight);

  if (c.fever && level !== "emergency") notes.push("fever");
  if (c.signs.includes("cold") && RANK[level] < RANK.today) notes.push("cold");
  const counted = countsForUsual({ ...c, level, reasons });
  if (level === "none" && usual == null && counted) level = "learning";
  return { level, reasons, notes, usual: c.asleep ? usual : null, learned: learned + (counted ? 1 : 0), limit, again: level === "recheck" ? recheckWith({ by: c.by, reasons }, limits) : null };
}

/** The concern that is still open: the most serious one that no doctor has seen yet, from the last 30 days. */
export function openConcern(history: HeartPast[], now: Date, limits: Limits = LIMITS): HeartPast | null {
  const lastCount = [...history].sort(newestFirst).find((p) => p.bpm != null);
  const open = history.filter((p) => !p.seenAt && daysBetween(now, p.at) <= limits.concernDays
    && (RANK[p.level] >= RANK.soon || (p.level === "recheck" && p === lastCount))); // a second film answers the first
  return open.sort((a, b) => RANK[b.level] - RANK[a.level] || newestFirst(a, b))[0] ?? null;
}

/** When to film next, and why. */
export function nextCheck(history: HeartPast[], now: Date, limits: Limits = LIMITS): { at: Date; why: "first" | "again" | "learning" | "after_change" | "weekly" } {
  const last = [...history].sort(newestFirst).find((p) => p.bpm != null);
  if (!last) return { at: now, why: "first" };
  const plus = (d: number) => new Date(last.at.getTime() + d * DAY);
  if (last.level === "recheck" && !last.seenAt) return { at: last.at, why: "again" };
  if (has(last, [...UP, ...DOWN]) && !last.seenAt) return { at: plus(has(last, DOWN) ? limits.nextAfterDrop : limits.nextAfterRise), why: "after_change" };
  if (usualRate(history, new Date(Math.max(now.getTime(), last.at.getTime() + 1)), limits).bpm == null) return { at: plus(limits.nextLearning), why: "learning" };
  return { at: plus(limits.nextWeekly), why: "weekly" };
}

/**
 * The weight a parent typed, in kg: Urdu or Arabic digits, a comma for the point, "kg" or "g" after it. A number too big for
 * kilos ("4200") is grams. null when it isn't a weight.
 */
export function parseWeight(text: string): number | null {
  const t = text.trim().toLowerCase()
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[,٫]/g, ".").replace(/\s+/g, "");
  const m = /^(\d{1,5}(?:\.\d{1,3})?)(kgs?|kilo|کلو|gm?|grams?|گرام)?$/.exec(t);
  if (!m) return null;
  const n = Number(m[1]), grams = m[2] ? /^(g|گ)/.test(m[2]) : n >= 400;
  const kg = grams ? n / 1000 : n;
  return kg >= 0.4 && kg <= 60 ? Math.round(kg * 1000) / 1000 : null;
}

/** Is this weight surprising after the last one (a slip of the finger, or pounds)? A small baby can gain about 1% a day. */
export function weightSurprises(kg: number, last: { weightKg: number; at: Date } | null, now: Date): boolean {
  return !!last && (kg < last.weightKg * 0.85 || kg > last.weightKg * (1.25 + 0.012 * Math.max(0, daysBetween(now, last.at))));
}
