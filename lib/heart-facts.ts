/**
 * Heart watch: what the saved checks add up to, for the trend chart, the page for the heart doctor and Sage.
 * Pure (no database, no AI). It only puts the facts in order; every decision is made in lib/heart.ts.
 */
import { whoThreshold } from "./breathing";
import { HEART_DANGERS, HEART_SIGNS, LIMITS, openConcern, usualRate, type HeartDangerId, type HeartInput, type HeartPast, type HeartReason, type HeartSignId } from "./heart";
import { dangerLabel, reasonMsg, signLabel } from "./i18n/strings/heart";

const DAY = 86400000, HOUR = 3600000;
const newest = (a: { at: Date }, b: { at: Date }) => b.at.getTime() - a.at.getTime();
const STOOD: HeartReason["code"][] = ["fast", "fast_once", "faster", "faster_once", "slower", "slower_once"];

export interface TrendPoint { at: Date; bpm: number; by: HeartInput["by"]; /** faster or slower than usual, or fast for the age */ stood: boolean }

/**
 * The counts in sleep, oldest first (the newest `take`). A video count that the parent then counted themselves is left out:
 * the video may have counted double, and the parent's own count decides. The list of checks still has both.
 */
export function trend(history: HeartPast[], take = 40): TrendPoint[] {
  const counts = history.filter((p) => p.bpm != null).sort(newest);
  return counts
    .filter((p, i) => p.asleep && !(p.by === "video" && p.level === "recheck" && counts[i - 1]?.by === "parent" && counts[i - 1].at.getTime() - p.at.getTime() <= LIMITS.recheckHours * HOUR))
    .slice(0, take).reverse()
    .map((p) => ({ at: p.at, bpm: p.bpm!, by: p.by, stood: p.reasons.some((r) => STOOD.includes(r.code)) }));
}

/** Something the parent ticked, and the days it was ticked (newest first). */
export interface Ticked { what: { danger: HeartDangerId } | { sign: HeartSignId } | "fever"; days: Date[] }

export interface HeartFacts {
  checks: number;
  /** The day of the first check. */
  since: Date | null;
  points: TrendPoint[];
  /** The newest count in sleep, and the usual rate it was compared with (null: still learning then). */
  last: (TrendPoint & { usual: number | null }) | null;
  /** The usual rate now, and from how many counts. */
  usual: number | null; learned: number;
  /** The newest count against the usual rate as it is shown (a whole number), so the numbers on a page add up. */
  change: number | null;
  /** WHO's fast-breathing limit at this age. */
  limit: number;
  /** Newest first. */
  weights: { at: Date; kg: number }[];
  /** From an earlier weighing (at least a week before) to the newest one. */
  gain: { grams: number; days: number; from: { at: Date; kg: number } } | null;
  /** Ticked in the last 90 days, the newest first. */
  ticked: Ticked[];
  /** The concern that no doctor has seen yet. */
  open: HeartPast | null;
  /** The last time the parent marked that a doctor has seen the child. */
  seenAt: Date | null;
}

export function heartFacts(history: HeartPast[], ageMonths: number, now: Date): HeartFacts {
  const all = [...history].sort(newest);
  const points = trend(all);
  const end = points[points.length - 1];
  const usual = usualRate(all, now);
  const weights = all.filter((p) => p.weightKg != null).map((p) => ({ at: p.at, kg: p.weightKg! }));
  const from = weights[0] && weights.find((w) => { const d = (weights[0].at.getTime() - w.at.getTime()) / DAY; return d >= 7 && d <= LIMITS.weightMaxDays; });
  const recent = all.filter((p) => (now.getTime() - p.at.getTime()) / DAY <= LIMITS.weightMaxDays);
  const days = (is: (p: HeartPast) => boolean) => recent.filter(is).map((p) => p.at);
  const ticked: Ticked[] = [
    ...HEART_DANGERS.map((danger) => ({ what: { danger }, days: days((p) => p.dangers.includes(danger)) })),
    ...HEART_SIGNS.map(({ id }) => ({ what: { sign: id }, days: days((p) => p.signs.includes(id)) })),
    { what: "fever" as const, days: days((p) => p.fever) },
  ].filter((t) => t.days.length).sort((a, b) => b.days[0].getTime() - a.days[0].getTime());
  const seen = all.map((p) => p.seenAt?.getTime() ?? 0);
  return {
    checks: all.length, since: all[all.length - 1]?.at ?? null,
    points, last: end ? { ...end, usual: usualRate(all, end.at).bpm } : null,
    usual: usual.bpm, learned: usual.learned, change: end && usual.bpm != null ? end.bpm - Math.round(usual.bpm) : null, limit: whoThreshold(ageMonths),
    weights, gain: from ? { grams: Math.round((weights[0].kg - from.kg) * 1000), days: Math.round((weights[0].at.getTime() - from.at.getTime()) / DAY), from } : null,
    ticked, open: openConcern(all, now), seenAt: Math.max(0, ...seen) ? new Date(Math.max(...seen)) : null,
  };
}

// ---------------------------------------------------------------- in English, for the doctor's page and Sage's prompt

/** "24 Dec", in Pakistan's time; with the year when asked. */
export const day = (d: Date, year = false) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) }).format(d);
/** The same day only once: two films on one day are one day for a sign. */
export const dayList = (days: Date[], max = 5) => { const all = [...new Set(days.map((d) => day(d)))]; return all.slice(0, max).join(", ") + (all.length > max ? ` and ${all.length - max} more` : ""); };
export const tickedText = (t: Ticked, ageMonths: number) => (t.what === "fever" ? "Fever (38°C or more)" : "danger" in t.what ? dangerLabel(t.what.danger).en : signLabel(t.what.sign, ageMonths).en);
/** "the app advised the family …" */
const ADVICE: Partial<Record<HeartPast["level"], string>> = {
  emergency: "to go to the hospital at once", today: "to see a doctor that same day", soon: "to see a doctor within a day or two", recheck: "to check again (one count can be off)",
};
export const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n)}`;
export const weightText = (f: HeartFacts) => (!f.weights.length ? null : `${f.weights[0].kg} kg on ${day(f.weights[0].at)}`
  + (f.gain ? `; ${f.gain.from.kg} kg on ${day(f.gain.from.at)} (${signed(f.gain.grams)} g in ${f.gain.days} days, about ${signed(Math.round(f.gain.grams / f.gain.days))} g a day)` : ""));

// ---------------------------------------------------------------- the page for the heart doctor

/** Short names for its table of checks: [under a year, from the first birthday] where the parent's words differ. */
const SHORT: Record<HeartDangerId | HeartSignId, string | [string, string]> = {
  chest_indrawing: "chest pulling in", grunting: "grunting or wheezing", blue: "blue or grey lips", pauses: "pauses in breathing", not_feeding: "not feeding or hard to wake",
  pale_cold: "very pale, grey or cold", puffy: "very puffy", floppy: "floppy or not responding as usual",
  tires: ["tired or breathless in feeds", "tired or breathless eating or playing"], sweats: ["sweats in feeds", "sweats eating or resting"],
  less_milk: ["less milk or vomiting", "eats less or vomiting"], pale: "paler, or cool sweaty hands", sleepy: "sleepier or harder to settle", cold: "a cold or cough", worried: "parent worried",
};
/** What the parent ticked at one check, in a few words each. */
export const shortSigns = (p: HeartPast): string[] => [...[...p.dangers, ...p.signs].map((id) => { const s = SHORT[id]; return typeof s === "string" ? s : s[p.ageMonths < 12 ? 0 : 1]; }), ...(p.fever ? ["fever"] : [])];

export interface DoctorSummary {
  /** The open concern, or that there is none (which never means that the heart is well). */
  concern: string; why: string[];
  seen: string | null;
  numbers: [label: string, value: string][];
  /** Ticked in the last 90 days, in the words the parent saw, with the days. */
  ticked: string[];
  /** How the numbers are made and which limits are used; the numbers come from LIMITS, so the page can't disagree with the rules. */
  method: string[];
}

const pct = (share: number) => `${Math.round(share * 100)}%`;

/** What the page says about the child, for the printed sheet and for the text that is shared. */
export function doctorSummary(f: HeartFacts, ageMonths: number, trial: boolean): DoctorSummary {
  const o = f.open;
  const by = { video: "counted by the video model", parent: "counted by the parent" };
  return {
    concern: o ? `On ${day(o.at, true)} the app advised the family ${ADVICE[o.level]}, because:` : "The app has no open concern. That does not mean the heart is well.",
    why: o ? o.reasons.filter((r) => r.code !== "two_signs" && r.code !== "bit_faster" && r.code !== "slower_once").map((r) => reasonMsg(r, o.ageMonths).en) : [],
    seen: f.seenAt ? `The family marked on ${day(f.seenAt, true)} that a doctor saw the child about an earlier concern.` : null,
    numbers: [
      ["Latest count asleep", f.last ? `${f.last.bpm} a minute on ${day(f.last.at)} (${by[f.last.by]})` : "none yet"],
      ["Usual for this child", f.usual != null ? `about ${Math.round(f.usual)} a minute (the middle of ${f.learned} counts)` : `still being learned (${Math.min(f.learned, LIMITS.learnFrom)} of ${LIMITS.learnFrom} counts)`],
      ...(f.change != null ? [["Difference", f.change ? `${signed(f.change)} a minute (${signed(Math.round((100 * f.change) / Math.round(f.usual!)))}%)` : "none"] as [string, string]] : []),
      ["Fast for this age (WHO)", `${f.limit} or more`],
      ["Weight", weightText(f) ?? "not given"],
    ],
    ticked: f.ticked.map((t) => `${tickedText(t, ageMonths)}: ${dayList(t.days)}`),
    method: [
      `About once a week a parent films the child asleep for one minute and a video model counts the breaths. When a count stands out, the parent counts from the video or films again. "Usual" is the middle of the last ${LIMITS.usualOf} counts asleep (at least ${LIMITS.learnFrom}, none older than ${LIMITS.usualWeeks} weeks), without those that stood out or were made with a cold or fever.`,
      `Hospital at once: a danger sign, tiring and sweating in feeds together, or a fever under ${LIMITS.feverEmergencyUnderMonths} months. A doctor the same day: worse feeding, sweating, colour or sleepiness; WHO's limit reached twice or in the parent's own count; asleep, at least ${LIMITS.rise.breaths} a minute and ${pct(LIMITS.rise.share)} above usual, or ${LIMITS.drop.breaths} and ${pct(LIMITS.drop.share)} below, twice or with another change; with a heart condition also a fever or poor weight gain.`,
      `On 100 children it had never seen, the video model was off by about 2 breaths a minute on average; it sometimes counts double. It has not been tested on home videos or on children with Down syndrome.${trial ? " No heart doctor has confirmed these limits yet." : ""} This is not a diagnosis.`,
    ],
  };
}

/** Whose work it is built on (all CC BY 4.0, or WHO's guideline). */
export const CREDITS = "Built on CHAT2, the heart assessment tool for parents (Gaskin, Smith and Wray, Cardiology in the Young, CC BY 4.0) and WHO's fast-breathing limits (IMCI). Video model trained on the \"Video Dataset for Respiratory Rate Counting in Children\" (CC BY 4.0, doi.org/10.17632/72dd3rkttf.2).";

// ---------------------------------------------------------------- Sage

/** What Sage gets about the heart watch each time a parent asks about this child. */
export interface HeartMemory {
  /** For the answer: one fact a line. */
  lines: string[];
  /** For the planner, while a concern is open: the change in a few words. */
  flagged: string | null;
  /** The app asked for a doctor (soon, the same day or at once), and nobody has marked that one has seen the child since. */
  doctor: boolean;
  /** … and it was for the same day or at once: the answer then also carries a fixed line (S.heart.sageToday, sageNow). */
  due: { level: "today" | "emergency"; at: Date; /** in the last week */ recent: boolean } | null;
  /** The right doctor: the heart doctor, when a heart condition is on record. */
  specialty: "pediatric_cardiology" | "pediatrics";
  /** While a concern is open: what to look up, so that the answer rests on the right articles. */
  searches: string[];
}

export function heartMemory(history: HeartPast[], ageMonths: number, heart: boolean, now: Date): HeartMemory | null {
  if (!history.length) return null;
  const f = heartFacts(history, ageMonths, now);
  // In quotes: one tick box can hold several things ("drinks less milk, keeps vomiting, or has fewer wet nappies"), and Sage
  // told a parent that all three had happened (2026-12-24).
  const box = (label: string) => (/ or /.test(label) ? `"${label}" (one tick box: not known which)` : `"${label}"`);
  const why = (p: HeartPast) => p.reasons.map((r) => (r.code === "sign" || r.code === "danger" ? box(reasonMsg(r, p.ageMonths).en) : reasonMsg(r, p.ageMonths).en)).join("; ");
  const filmDays = f.last ? Math.floor((now.getTime() - f.last.at.getTime()) / DAY) : 0;
  const lines = [
    `Usual breathing in sleep: ${f.usual != null ? `about ${Math.round(f.usual)} breaths a minute (from ${f.learned} films)` : `still being learned (${Math.min(f.learned, LIMITS.learnFrom)} of ${LIMITS.learnFrom} films)`}. Fast for this age (WHO): ${f.limit} or more.`,
    f.points.length ? `Counts in sleep, newest first: ${[...f.points].reverse().slice(0, 6).map((p) => `${p.bpm} on ${day(p.at)}${p.stood ? " (stood out)" : ""}`).join(", ")}.` : "No count in sleep yet.",
    ...(f.last?.stood && f.change != null ? [`The newest count is ${signed(f.change)} a minute against the usual.`] : []),
    ...(filmDays > 10 ? [`The newest count is ${filmDays} days old; one film a week is best.`] : []),
    ...(f.ticked.length ? [`Ticked by the parent: ${f.ticked.map((t) => `${box(tickedText(t, ageMonths))} on ${dayList(t.days, 3)}`).join("; ")}.`] : []),
    ...(f.weights.length ? [`Weight: ${weightText(f)}.`] : []),
    `Heart condition on record: ${heart ? "yes" : "none"}.`,
    ...(f.open ? [`OPEN CONCERN: on ${day(f.open.at)} the app told the parent ${ADVICE[f.open.level]}, because: ${why(f.open)}. ${f.open.level === "recheck" ? "The second count hasn't been made yet." : "Nobody has marked that a doctor has seen the child since."}`] : []),
    ...(f.seenAt ? [`A doctor saw the child about an earlier concern (marked on ${day(f.seenAt)}).`] : []),
  ];
  return {
    lines,
    flagged: f.open ? `the weekly heart watch: ${why(f.open)} (${day(f.open.at)})${heart ? ", and a heart condition on record" : ""}` : null,
    doctor: !!f.open && f.open.level !== "recheck",
    specialty: heart ? "pediatric_cardiology" : "pediatrics",
    searches: f.open ? ["signs that a baby's heart is struggling: fast breathing, sweating and tiring in feeds, poor weight gain", heart ? "home care while waiting for heart treatment" : "echocardiogram for every baby with Down syndrome"] : [],
    due: f.open && (f.open.level === "today" || f.open.level === "emergency") ? { level: f.open.level, at: f.open.at, recent: now.getTime() - f.open.at.getTime() <= 7 * DAY } : null,
  };
}

/**
 * Does the question have to do with what the heart watch sees: the heart, breathing, sweating, tiredness, colour, weight, what
 * to tell the doctor, "how is he doing"? While a concern is open, also feeds, sleep, a cold, a fever, vomiting: then every
 * change counts. (Without one, "no count stood out" under "he sleeps so much" would sound like "nothing is wrong".)
 */
const ABOUT = [
  /\b(?:heart|cardi\w*|echo|breath\w*|sweat\w*|tired|tires|tiring|weigh\w*|gain(?:ing|ed)?|pale\w*|blue|puffy|swell\w*|swollen|surgery|operation)\b/i,
  /\b(?:dil|saans\w*|paseen\w*|thak\w*|wazan|soojan|rang (?:ur|neel|peel|pheek|safed|zard|badal)\w*|(?:hont|haath|paon) neel\w*)\b/i,
  // دل needs its edges: it is also inside بدل ("change")
  /(?:^|[^؀-ۿ])دل(?![؀-ۿ])|سانس|پسین|تھک|وزن|رنگ (?:اڑ|نیل|پیل|پھیک|سفید|زرد|بدل)|نیل[ےای]|سوجن|آپریشن|ایکو|سرجری/,
  /\bhow(?:'s| is| are)\b[^.?!\n]{0,30}\bdoing\b|\bkais[aei]\b[^.?!\n]{0,20}\bhai\b|کیس[ایے] (?:ہے|ہیں)/i,
  /\bwhat\b[^.?!\n]{0,30}\b(?:tell|show|ask|say|bring)\b[^.?!\n]{0,30}\b(?:doctors?|specialist|appointment)\b|\bdoctor\b[^.?!\n]{0,15}\bkya\b[^.?!\n]{0,15}\b(?:bata|pooch|dikha|kah|keh)\w*|ڈاکٹر[^۔؟!\n]{0,20}کیا[^۔؟!\n]{0,15}(?:بتا|پوچھ|دکھا|کہ)/i,
];
const WITH_CONCERN = [
  /\b(?:feed(?:s|ing)?|milk|bottle|nurs(?:es|ing)|sleep\w*|letharg\w*|weak\w*|energy|gr[ea]y|floppy|fever|cough\w*|a cold|vomit\w*|appetite|eat(?:s|ing)?)\b/i,
  /\b(?:doodh|sust\w*|neend|kamzor\w*|bukhar|khansi|nazl\w*|zukam|ulti\w*|bhook|khana)\b/i,
  /دودھ|سست|نیند|کمزور|بخار|کھانسی|نزل[ہے]|زکام|الٹی|بھوک|کھانا/,
];
export const aboutHeart = (t: string, concern = false) => ABOUT.some((re) => re.test(t)) || (concern && WITH_CONCERN.some((re) => re.test(t)));
