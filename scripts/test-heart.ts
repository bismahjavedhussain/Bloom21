/** Unit tests for the heart watch: the rules (lib/heart.ts) and what they add up to (lib/heart-facts.ts). Usage: npm run test:heart */
import { assessHeart, HEART_DANGERS, HEART_SIGNS, LIMITS, nextCheck, openConcern, parseWeight, recheckWith, usualRate, weightSurprises, type HeartInput, type HeartLevel, type HeartPast, type HeartReason } from "../lib/heart";
import { aboutHeart, dayList, heartFacts, heartMemory, trend, weightText } from "../lib/heart-facts";

const DAY = 86400000, NOW = new Date("2026-12-24T15:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);
const check = (o: Partial<HeartInput> = {}): HeartInput => ({ at: NOW, ageMonths: 6, asleep: true, bpm: 30, by: "video", signs: [], dangers: [], fever: false, weightKg: null, ...o });
/** Earlier checks, decided by the real rules, oldest first. */
function past(...cs: (Partial<HeartInput> & { days: number; seen?: number })[]): HeartPast[] {
  const h: HeartPast[] = [];
  for (const { days, seen, ...o } of cs) {
    const c = check({ ageMonths: 6 - days / 30.44, ...o, at: ago(days) }), r = assessHeart(c, h, false);
    h.push({ ...c, level: r.level, reasons: r.reasons, seenAt: seen == null ? null : ago(seen) });
  }
  return h;
}
/** Five good weekly counts of 30: the usual is 30. */
const usual30 = past({ days: 35 }, { days: 28 }, { days: 21 }, { days: 14 }, { days: 7 });

let ok = 0, all = 0;
const say = (name: string, got: unknown, want: unknown) => {
  const pass = JSON.stringify(got) === JSON.stringify(want);
  all++; if (pass) ok++;
  console.log(`${pass ? "OK " : "XX "} ${name}: ${JSON.stringify(got)}${pass ? "" : ` (expected ${JSON.stringify(want)})`}`);
};
const codes = (r: { reasons: HeartReason[] }) => r.reasons.map((x) => ("id" in x ? `${x.code}:${x.id}` : x.code));
type Case = [name: string, c: Partial<HeartInput>, history: HeartPast[], heart: boolean, level: HeartLevel, codes: string[], again?: "count" | "film" | null];

const CASES: Case[] = [
  // Emergencies, whatever the count says
  ...HEART_DANGERS.map((id): Case => [`danger sign "${id}" with a usual count`, { dangers: [id] }, usual30, false, "emergency", [`danger:${id}`]]),
  ["danger sign, nothing filmed", { dangers: ["blue"], bpm: null }, [], false, "emergency", ["danger:blue"]],
  ["tires AND sweats in feeds", { signs: ["tires", "sweats"] }, usual30, false, "emergency", ["two_signs", "sign:tires", "sign:sweats"]],
  ["fever at 2 months", { ageMonths: 2, fever: true, bpm: null }, [], false, "emergency", ["fever_young"]],
  ["fever at 3 months is not one by itself", { ageMonths: 3, fever: true, bpm: null }, [], false, "none", []],
  ["60 counted by the parent at 1 month", { ageMonths: 1, bpm: 60, by: "parent" }, [], false, "emergency", ["fast"]],
  ["62 by the video at 1 month with a cold", { ageMonths: 1, bpm: 62, signs: ["cold"] }, [], false, "emergency", ["fast"]],
  ["fast and sweating in feeds at 6 months", { bpm: 52, signs: ["sweats"] }, usual30, false, "emergency", ["fast", "sign:sweats"]],

  // Fast for the age (WHO)
  ["62 by the video at 1 month, once: count now", { ageMonths: 1, bpm: 62 }, [], false, "recheck", ["fast_once"], "count"],
  ["50 at 6 months, once: count now", { bpm: 50 }, usual30, false, "recheck", ["fast_once"], "count"],
  ["50 at 6 months counted by the parent: today", { bpm: 50, by: "parent" }, usual30, false, "today", ["fast"]],
  ["40 at 12 months is at the limit", { ageMonths: 12, bpm: 40 }, usual30, false, "recheck", ["fast_once"], "count"],
  ["39 at 12 months is not", { ageMonths: 12, bpm: 39 }, usual30, false, "recheck", ["faster_once"], "film"],
  ["awake: WHO's limit still counts", { asleep: false, bpm: 55, by: "parent" }, usual30, false, "today", ["fast"]],
  ["fast with a fever at 6 months: today, no second count", { bpm: 54, fever: true }, usual30, false, "today", ["fast"]],

  // Against the child's own usual (30)
  ["36 once: only a note", { bpm: 36 }, usual30, false, "none", ["bit_faster"]],
  ["35 is within the usual", { bpm: 35 }, usual30, false, "none", []],
  ["38 once: film again", { bpm: 38 }, usual30, false, "recheck", ["faster_once"], "film"],
  ["48 once (1.6 times): the video may count double, so count now", { bpm: 48 }, usual30, false, "recheck", ["faster_once"], "count"],
  ["48 counted by the parent: film again later, not 'count'", { bpm: 48, by: "parent" }, usual30, false, "recheck", ["faster_once"], "film"],
  ["36 and the parent is worried: today", { bpm: 36, signs: ["worried"] }, usual30, false, "today", ["faster", "sign:worried"]],
  ["36 with a cold: the cold explains it", { bpm: 36, signs: ["cold"] }, usual30, false, "none", []],
  ["38 with a cold: film again", { bpm: 38, signs: ["cold"] }, usual30, false, "recheck", ["faster_once"], "film"],
  ["awake: not compared with the usual", { bpm: 44, asleep: false }, usual30, false, "none", []],
  ["21 once: slower, noted", { bpm: 21 }, usual30, false, "none", ["slower_once"]],
  ["22 is not slower enough", { bpm: 22 }, usual30, false, "none", []],
  ["still learning: no usual yet", { bpm: 44 }, past({ days: 4 }, { days: 2 }), false, "learning", []],
  ["the very first count", {}, [], false, "learning", []],

  // Twice
  ["36 last week and 36 now: today", { bpm: 36 }, [...usual30.slice(0, 4), ...past({ days: 7 })].slice(0, 4).concat([{ ...check({ bpm: 36, at: ago(7) }), level: "none", reasons: [{ code: "bit_faster", bpm: 36, usual: 30 }], seenAt: null }]), false, "today", ["faster"]],
  ["second film 40 minutes later, still 37: today", { bpm: 37 }, [...usual30, { ...check({ bpm: 39, at: new Date(NOW.getTime() - 40 * 60000) }), level: "recheck", reasons: [{ code: "faster_once", bpm: 39, usual: 30 }], seenAt: null }], false, "today", ["faster"]],
  ["second film back at 31: nothing raised", { bpm: 31 }, [...usual30, { ...check({ bpm: 39, at: new Date(NOW.getTime() - 40 * 60000) }), level: "recheck", reasons: [{ code: "faster_once", bpm: 39, usual: 30 }], seenAt: null }], false, "none", []],
  ["the video said 58, the parent counts 30", { bpm: 30, by: "parent" }, [...usual30, { ...check({ bpm: 58, at: new Date(NOW.getTime() - 5 * 60000) }), level: "recheck", reasons: [{ code: "fast_once", bpm: 58, limit: 50 }], seenAt: null }], false, "none", []],
  ["the video said 61 at 1 month, then 61 again", { ageMonths: 1, bpm: 61 }, [{ ...check({ ageMonths: 1, bpm: 61, at: new Date(NOW.getTime() - 5 * 60000) }), level: "recheck", reasons: [{ code: "fast_once", bpm: 61, limit: 60 }], seenAt: null }], false, "emergency", ["fast"]],
  ["filmed twice the same evening without being asked: once is once", { bpm: 36 }, [...usual30, { ...check({ bpm: 36, at: new Date(NOW.getTime() - 60 * 60000) }), level: "none", reasons: [{ code: "bit_faster", bpm: 36, usual: 30 }], seenAt: null }], false, "none", ["bit_faster"]],
  ["slower on two days: today", { bpm: 20 }, [...usual30, { ...check({ bpm: 21, at: ago(3) }), level: "none", reasons: [{ code: "slower_once", bpm: 21, usual: 30 }], seenAt: null }], false, "today", ["slower"]],

  ["slower yesterday evening and again this evening: today", { bpm: 20 }, [...usual30, { ...check({ bpm: 21, at: ago(0.95) }), level: "none", reasons: [{ code: "slower_once", bpm: 21, usual: 30 }], seenAt: null }], false, "today", ["slower"]],

  // What the parent noticed
  ...HEART_SIGNS.filter((s) => !s.feeding).map((s): Case => [`"${s.id}" alone, no heart condition`, { signs: [s.id] }, usual30, false, s.alone ?? "none", s.alone ? [`sign:${s.id}`] : []]),
  ...HEART_SIGNS.map((s): Case => [`"${s.id}" alone, heart condition on record`, { signs: [s.id] }, usual30, true, s.withHeart, [`sign:${s.id}`]]),
  ["fever with a heart condition: today", { fever: true, bpm: null }, usual30, true, "today", ["fever_heart"]],

  // Weight
  ["no gain in 22 days at 4 months: soon", { ageMonths: 4, weightKg: 5.2 }, past({ days: 22, weightKg: 5.2 }), false, "soon", ["weight_flat"]],
  ["the same with a heart condition: today", { ageMonths: 4, weightKg: 5.2 }, past({ days: 22, weightKg: 5.2 }), true, "today", ["weight_flat"]],
  ["no gain in 10 days: too early to say", { ageMonths: 4, weightKg: 5.2 }, past({ days: 10, weightKg: 5.2 }), false, "learning", []],
  ["no gain in 2 months at 2 years: not a rule", { ageMonths: 24, weightKg: 11 }, past({ days: 60, weightKg: 11 }), false, "learning", []],
  ["6% lost at 2 years", { ageMonths: 24, weightKg: 10.3 }, past({ days: 60, weightKg: 11 }), false, "soon", ["weight_loss"]],
  ["a newborn's first weight isn't compared", { ageMonths: 0.7, weightKg: 2.8 }, past({ days: 18, weightKg: 3 }), false, "learning", []],
  ["36 and no weight gain: two things at once", { ageMonths: 5, bpm: 36, weightKg: 6 }, usual30.map((p, i) => (i === 0 ? { ...p, weightKg: 6 } : p)), false, "today", ["faster", "weight_flat"]],
];
for (const [name, c, history, heart, level, want, again] of CASES) {
  const r = assessHeart(check(c), history, heart);
  say(name, [r.level, ...codes(r)], [level, ...want]);
  if (again !== undefined) say(`   …and asks to ${again}`, r.again, again);
  // Never two answers to "what now": a second count is only asked for when nothing worse was found
  if ((r.again != null) !== (r.level === "recheck")) say(`   ${name}: a second count only for "recheck"`, r.again, null);
}

// The usual rate
say("the usual needs 3 good counts", [usualRate(usual30.slice(0, 2), NOW).bpm, usualRate(usual30.slice(0, 3), NOW).bpm], [null, 30]);
say("counts with a cold, a fever or awake don't make the usual", usualRate(past({ days: 5, signs: ["cold"] }, { days: 4, fever: true }, { days: 3, asleep: false }, { days: 2 }), NOW), { bpm: null, learned: 1 });
say("a very old count doesn't either", usualRate(past({ days: 120 }, { days: 110 }, { days: 100 }, { days: 5 }), NOW).learned, 1);
{ // A rate that climbs by 2 a week: raised, and the usual stays where it was
  const h = [...usual30];
  let raised = 0;
  for (let w = 1; w <= 6 && !raised; w++) {
    const c = check({ at: ago(-7 * w), bpm: 30 + 2 * w }), r = assessHeart(c, h, false);
    h.push({ ...c, level: r.level, reasons: r.reasons, seenAt: null });
    if (r.level === "recheck" || r.level === "today") raised = w;
  }
  say("climbing 2 a week is raised in week 4, with the usual still at 30 to 32", [raised, (usualRate(h, ago(-60)).bpm ?? 0) <= 32], [4, true]);
}
{ // After the doctor
  const flagged: HeartPast = { ...check({ bpm: 41, at: ago(2) }), level: "today", reasons: [{ code: "faster", bpm: 41, usual: 30 }], seenAt: null };
  say("an unseen concern stays open", openConcern([...usual30, flagged], NOW)?.level ?? null, "today");
  say("also after a later check raised nothing", openConcern([...usual30, flagged, { ...check({ at: ago(1) }), level: "none", reasons: [], seenAt: null }], NOW)?.level ?? null, "today");
  say("seen by a doctor: closed, and the usual is learned afresh", [openConcern([...usual30, { ...flagged, seenAt: ago(1) }], NOW), usualRate([...usual30, { ...flagged, seenAt: ago(1) }], NOW)], [null, { bpm: null, learned: 0 }]);
  const sign: HeartPast = { ...check({ signs: ["pale"], at: ago(2) }), level: "today", reasons: [{ code: "sign", id: "pale" }], seenAt: ago(1) };
  say("a concern that wasn't about breathing leaves the usual alone", usualRate([...usual30, sign], NOW).bpm, 30);
  say("a month later it no longer shows", openConcern([{ ...flagged, at: ago(LIMITS.concernDays + 1) }], NOW), null);
  const asked: HeartPast = { ...check({ bpm: 39, at: ago(1) }), level: "recheck", reasons: [{ code: "faster_once", bpm: 39, usual: 30 }], seenAt: null };
  say("a second count that was never done stays open", openConcern([...usual30, asked], NOW)?.level ?? null, "recheck");
  say("a count that stood out yesterday and again today: a doctor", assessHeart(check({ bpm: 38, at: ago(-0.1) }), [...usual30, asked], false).level, "today");
}

// When to film next
const next = (h: HeartPast[]) => { const n = nextCheck(h, NOW); return [n.why, Math.round((n.at.getTime() - NOW.getTime()) / DAY)]; };
say("next: nothing yet", next([]), ["first", 0]);
say("next: while learning, 2 days", next(past({ days: 0.01 })), ["learning", 2]);
say("next: every week", next([...usual30, { ...check({ at: ago(0.01) }), level: "none", reasons: [], seenAt: null }]), ["weekly", 7]);
say("next: a little faster, 3 days", next([...usual30, { ...check({ bpm: 36, at: ago(0.01) }), level: "none", reasons: [{ code: "bit_faster", bpm: 36, usual: 30 }], seenAt: null }]), ["after_change", 3]);
say("next: slower than usual, tomorrow", next([...usual30, { ...check({ bpm: 21, at: ago(0.01) }), level: "none", reasons: [{ code: "slower_once", bpm: 21, usual: 30 }], seenAt: null }]), ["after_change", 1]);
say("next: a second count is due now", next([...usual30, { ...check({ bpm: 39, at: ago(0.01) }), level: "recheck", reasons: [{ code: "faster_once", bpm: 39, usual: 30 }], seenAt: null }]), ["again", 0]);

// A saved "recheck" still knows what settles it (the panel on the child's page)
say("saved recheck: a second film", recheckWith({ by: "video", reasons: [{ code: "faster_once", bpm: 39, usual: 30 }] }), "film");
say("saved recheck: maybe counted double", recheckWith({ by: "video", reasons: [{ code: "faster_once", bpm: 49, usual: 30 }] }), "count");
say("saved recheck: the parent counted, so film", recheckWith({ by: "parent", reasons: [{ code: "faster_once", bpm: 49, usual: 30 }] }), "film");
say("saved recheck: fast for the age", recheckWith({ by: "video", reasons: [{ code: "fast_once", bpm: 52, limit: 50 }] }), "count");

// What a parent types as the weight
for (const [typed, kg] of [["4.2", 4.2], [" 4,2 ", 4.2], ["۴٫۲", 4.2], ["۴.۲ کلو", 4.2], ["٤٫٢", 4.2], ["4.2kg", 4.2], ["4200", 4.2], ["4200 g", 4.2], ["4,200", 4.2], ["950g", 0.95], ["950 گرام", 0.95], ["11", 11], ["4.", null], ["", null], ["four", null], ["0.2", null], ["90", null], ["4.2.1", null], ["-4", null]] as [string, number | null][]) say(`weight "${typed}"`, parseWeight(typed), kg);
const was = (weightKg: number, days: number) => ({ weightKg, at: ago(days) });
say("weight: 5.0 a month after 4.2", weightSurprises(5, was(4.2, 30), NOW), false);
say("weight: 9.3 (pounds) a week after 4.2", weightSurprises(9.3, was(4.2, 7), NOW), true);
say("weight: 42 a week after 4.2", weightSurprises(42, was(4.2, 7), NOW), true);
say("weight: 3.4 a week after 4.2", weightSurprises(3.4, was(4.2, 7), NOW), true);
say("weight: 3.9 a week after 4.2 is asked about by the rules, not here", weightSurprises(3.9, was(4.2, 7), NOW), false);
say("weight: the first one", weightSurprises(42, null, NOW), false);

// ---- what the checks add up to: the chart, the doctor's page, Sage (lib/heart-facts.ts)
const row = (days: number, o: Partial<HeartPast> = {}): HeartPast => ({ ...check({ at: ago(days) }), level: "none", reasons: [], seenAt: null, ...o });
const once = (bpm: number): HeartReason[] => [{ code: "fast_once", bpm, limit: 50 }];
const bpms = (h: HeartPast[]) => trend(h).map((p) => p.bpm);
say("chart: counts in sleep, oldest first", bpms([row(1, { bpm: 31 }), row(8), row(3, { bpm: 44, asleep: false }), row(2, { bpm: null })]), [30, 31]);
say("chart: the parent's count replaces the double one it put right", bpms([row(8), row(1, { bpm: 58, level: "recheck", reasons: once(58) }), row(0.99, { bpm: 29, by: "parent" })]), [30, 29]);
say("chart: a second film doesn't replace the first", bpms([row(8), row(1, { bpm: 39, level: "recheck", reasons: [{ code: "faster_once", bpm: 39, usual: 30 }] }), row(0.97, { bpm: 38, level: "today", reasons: [{ code: "faster", bpm: 38, usual: 30 }] })]), [30, 39, 38]);
say("chart: a parent's count two days later doesn't either", bpms([row(3, { bpm: 58, level: "recheck", reasons: once(58) }), row(1, { bpm: 29, by: "parent" })]), [58, 29]);
{
  const h = [...usual30, row(35, { bpm: null, weightKg: 6.1 }), row(6, { signs: ["tires"], bpm: null, level: "today", reasons: [{ code: "sign", id: "tires" }], seenAt: ago(5) }),
    row(0.1, { bpm: 38, signs: ["tires"], fever: true, weightKg: 6.4, level: "today", reasons: [{ code: "faster", bpm: 38, usual: 30 }, { code: "sign", id: "tires" }] })];
  const f = heartFacts(h, 6, NOW);
  say("facts: the newest count and the usual it was compared with", [f.last?.bpm, f.last?.usual, f.last?.stood, f.usual, f.limit], [38, 30, true, 30, 50]);
  say("facts: weight gained", [f.gain?.grams, f.gain?.days, weightText(f)], [300, 35, "6.4 kg on 24 Dec; 6.1 kg on 19 Nov (+300 g in 35 days, about +9 g a day)"]);
  say("facts: what was ticked, and when", f.ticked.map((t) => [t.what === "fever" ? "fever" : "sign" in t.what ? t.what.sign : t.what.danger, dayList(t.days)]), [["tires", "24 Dec, 18 Dec"], ["fever", "24 Dec"]]);
  say("facts: open concern, seen before", [f.open?.level, f.seenAt?.toISOString().slice(0, 10), f.checks], ["today", "2026-12-19", 8]);
  const m = heartMemory(h, 6, true, NOW)!;
  say("Sage: the numbers, the signs, the weight and the open concern", [/about 30 breaths/, /38 on 24 Dec \(stood out\)/, /\+8 a minute against the usual/, /"Gets tired or breathless in feeds, or feeds take longer" \(one tick box: not known which\) on 24 Dec, 18 Dec/, /300 g in 35 days/, /OPEN CONCERN: on 24 Dec the app told the parent to see a doctor that same day/, /heart condition on record: yes/i].map((re) => re.test(m.lines.join("\n"))), Array(7).fill(true));
  say("Sage: due today, recent", m.due && [m.due.level, m.due.recent], ["today", true]);
  say("Sage: seen by a doctor, nothing due", heartMemory(h.map((p) => ({ ...p, seenAt: NOW })), 6, true, NOW)!.due, null);
  say("Sage: seen by a doctor, no doctor asked for and nothing to look up", (({ doctor, searches, flagged }) => [doctor, searches, flagged])(heartMemory(h.map((p) => ({ ...p, seenAt: NOW })), 6, true, NOW)!), [false, [], null]);
  say("Sage: the heart doctor with a heart condition, else a children's doctor", [m.doctor, m.specialty, heartMemory(h, 6, false, NOW)!.specialty], [true, "pediatric_cardiology", "pediatrics"]);
  const again = heartMemory([...usual30, row(0.1, { bpm: 39, level: "recheck", reasons: [{ code: "faster_once", bpm: 39, usual: 30 }] })], 6, false, NOW)!;
  say("Sage: one count that stood out asks for a second one, not for a doctor", [again.doctor, again.due, /The second count hasn't been made yet/.test(again.lines.join(" "))], [false, null, true]);
  say("Sage: how old the newest count is, once it is older than 10 days", [usual30, usual30.slice(0, 3)].map((x) => heartMemory(x, 6, false, NOW)!.lines.filter((l) => /days old/.test(l))), [[], ["The newest count is 21 days old; one film a week is best."]]);
  say("Sage: no checks, nothing", heartMemory([], 6, true, NOW), null);
  say("Sage: never a word of reassurance", /normal|fine|healthy|okay|good/i.test(heartMemory(usual30, 6, false, NOW)!.lines.join(" ")), false);
}
say("one weighing is no gain", heartFacts([row(1, { weightKg: 6 }), row(3, { weightKg: 5.9 })], 6, NOW).gain, null);
for (const [q, want] of [["Is his heart getting worse?", true], ["She sweats when she drinks milk", true], ["how is he doing?", true], ["wazan nahi barh raha", true], ["bachay ka dil kaisa hai", true], ["دل کی نگرانی کیا کہتی ہے", true], ["دودھ پیتے ہوئے تھک جاتا ہے", true], ["بچے کا رنگ نیلا ہے", true],
  ["How do I register for a CNIC?", false], ["ڈائپر کیسے بدلوں؟", false], ["رنگ سکھانے کا طریقہ", false], ["When will he start talking?", false], ["school admission in Lahore", false],
  ["What should I tell the doctor tomorrow?", true], ["doctor ko kya bataoon?", true], ["ڈاکٹر کو کیا بتاؤں؟", true], ["He sleeps all day", false], ["How much milk does he need?", false], ["bukhar hai", false], ["کھانسی ہو رہی ہے", false]] as [string, boolean][]) say(`about the heart: "${q}"`, aboutHeart(q), want);
for (const [q, want] of [["He sleeps all day", true], ["How much milk does he need?", true], ["bukhar hai", true], ["کھانسی ہو رہی ہے", true], ["When will he start talking?", false], ["ڈائپر کیسے بدلوں؟", false]] as [string, boolean][]) say(`while a concern is open: "${q}"`, aboutHeart(q, true), want);

console.log(`\n${ok}/${all} passed`);
if (ok !== all) process.exit(1);
