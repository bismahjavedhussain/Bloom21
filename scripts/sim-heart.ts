/**
 * Heart watch: how the limits in lib/heart.ts were chosen.   npx tsx scripts/sim-heart.ts [--compare]
 *
 * SIMULATED children, not real ones. Nobody has yet filmed a group of children with Down syndrome every week, so this only
 * answers: IF breathing behaves as below, how often would the real rules (assessHeart) raise a false concern about the
 * breathing, and how soon would they notice a rate that climbs? A heart doctor and a real pilot have to confirm the answer.
 *
 * What goes in:
 *   - The usual rate in quiet sleep by age: 37.2 (SD 5.4) at 6 weeks, 30.1 (4.9) at 6 months, 24.1 (1.8) at 1 year
 *     (https://pubmed.ncbi.nlm.nih.gov/8350591/), sloping to about 20 at 5 years (assumed).
 *   - Two counts the same evening differ by SD 1.7 (Rusconi 1994, https://pubmed.ncbi.nlm.nih.gov/8065862/).
 *   - From week to week a child varies more than that. Nobody has published by how much, so it is tried at three sizes.
 *   - The video model's own mistakes: drawn from its errors on the 87 clear clips of the final test (100 children it had
 *     never seen), 2 of which counted double. A second film the same evening repeats the first one's mistake half the time
 *     (assumed). A parent's own count is off by SD 2 (assumed) and never counts double.
 *   - Colds: 8 a year, a week each, 4 breaths faster (assumed); 4 in 5 parents tick them.
 */
import { assessHeart, LIMITS, type HeartInput, type HeartPast, type Limits } from "../lib/heart";
import { whoThreshold } from "../lib/breathing";

const ERRORS = [27.2, 0.5, 1.1, 0.6, -3, -0.7, 4.8, 0.4, 0.7, 0, 2.8, -1.3, -0.8, -1.1, 0.9, 1.2, -0.8, -0.8, 0.8, -0.5, -0.8, 3.6, 2, -0.1, 5.9, 0.5, 6.4, 0.8,
  -0.9, 1.5, 0.5, -0.3, -0.4, 0.1, -0.3, -0.2, 0.2, 3.2, -0.6, -0.7, 0.4, 1.3, 3.8, 0, 3.2, 2.3, -0.2, 6.1, -0.6, 2.7, 0.6, 0.1, -1.2, 0.1, 22.6, -1.5, -0.3, -1.1,
  -0.9, 0.3, 0.1, 2.4, 2.8, 0.3, 3.8, 1.3, 0.5, -0.4, 0.4, -0.6, 0.7, -0.8, 7.5, 3.2, -0.2, 1.2, 1.8, -0.6, -0.1, 0.2, -0.1, 0.2, 1.9, 0.8, 1.3, -0.8, -0.2];

// A fixed seed, so the numbers are the same every time
let seed = 1;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const normal = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());

const AGES: [number, number, number][] = [[0.5, 39, 5.4], [1.4, 37.2, 5.4], [6, 30.1, 4.9], [12, 24.1, 1.8], [24, 23, 1.8], [60, 20, 1.8]]; // months, mean, SD
function typical(age: number): [number, number] {
  let i = 0;
  while (i < AGES.length - 2 && age > AGES[i + 1][0]) i++;
  const [a, m1, s1] = AGES[i], [b, m2, s2] = AGES[i + 1], f = Math.min(1, Math.max(0, (age - a) / (b - a)));
  return [m1 + f * (m2 - m1), s1 + f * (s2 - s1)];
}

const DAY = 86400000, START = Date.UTC(2026, 0, 1);
interface Child { age: number; z: number; higher: number; vary: number }
interface Rise { fromDay: number; perWeek: number }

/** One child filmed as the app asks (every 2 days while learning, then weekly, again when a count stands out). */
function follow(ch: Child, forDays: number, limits: Limits, rise: Rise | null, untilConcern: boolean) {
  const history: HeartPast[] = [];
  const why: Record<string, number> = {};
  let films = 0, again = 0, wrong = 0, foundDay: number | null = null, whoDay: number | null = null, cold = 0;
  for (let day = 0; day < forDays;) {
    const age = ch.age + day / 30.44;
    if (age >= limits.maxAgeMonths) break;
    const [mean, sd] = typical(age);
    if (cold <= 0 && rnd() < 8 / 52 * 0.9) cold = 1; else cold = 0;
    const ticked = cold > 0 && rnd() < 0.8;
    const climb = rise && day > rise.fromDay ? Math.min(25, ((day - rise.fromDay) / 7) * rise.perWeek) : 0;
    const evening = Math.sqrt(Math.max(0, ch.vary ** 2 - 1.2 ** 2)) * normal();
    const truth = mean + ch.z * sd + ch.higher + climb + evening + (cold ? 4 : 0);
    let mistake = ERRORS[Math.floor(rnd() * ERRORS.length)];
    let wait = limits.nextWeekly, byParent = false;
    for (let film = 0; film < 2; film++) {
      if (byParent) mistake = 2 * normal();
      else if (film && rnd() >= 0.5) mistake = ERRORS[Math.floor(rnd() * ERRORS.length)];
      const c: HeartInput = {
        at: new Date(START + day * DAY + film * 40 * 60000), ageMonths: age, asleep: true, bpm: Math.max(8, Math.round(truth + 1.2 * normal() + mistake)),
        by: byParent ? "parent" : "video", signs: ticked ? ["cold"] : [], dangers: [], fever: false, weightKg: null,
      };
      const r = assessHeart(c, history, false, limits);
      history.push({ ...c, level: r.level, reasons: r.reasons, seenAt: null });
      films++;
      if (r.level === "recheck") { again++; byParent = r.again === "count"; if (film === 0) continue; }
      if (r.level === "today" || r.level === "emergency") {
        if (rise && day > rise.fromDay) { foundDay ??= day; } else { wrong++; const k = r.reasons.filter((x) => x.code !== "sign").map((x) => x.code).join("+") + (ticked ? " (cold ticked)" : cold ? " (cold, not ticked)" : mistake > 15 ? " (video counted double)" : ""); why[k] = (why[k] ?? 0) + 1; }
        history[history.length - 1].seenAt = new Date(START + day * DAY + 3600000 * 20); // a doctor saw the child: learned afresh
      }
      wait = r.usual == null ? limits.nextLearning : r.reasons.length ? limits.nextAfterRise : limits.nextWeekly;
      break;
    }
    // WHO's limit alone, on the same first film, asked for twice in the same way
    if (rise && day > rise.fromDay && whoDay == null) {
      const counts = history.filter((p) => p.at.getTime() >= START + day * DAY).map((p) => p.bpm!);
      if (counts[0] >= whoThreshold(age) && truth + 1.2 * normal() + mistake >= whoThreshold(age)) whoDay = day;
    }
    if (untilConcern && foundDay != null && whoDay != null) break;
    day += wait;
  }
  return { films, again, wrong, foundDay, whoDay, why };
}

const pct = (x: number) => `${Math.round(100 * x)}%`;
const at = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];
const GROUPS: { name: string; age: number; higher: number; vary: number[] }[] = [
  { name: "from 3 weeks", age: 0.7, higher: 0, vary: [2, 3, 4] },
  { name: "from 3 months", age: 3, higher: 0, vary: [2, 3, 4] },
  { name: "from 1 year", age: 12, higher: 0, vary: [1.5, 2, 3] },
  { name: "from 3 months, usually 8 faster (as with a heart condition)", age: 3, higher: 8, vary: [2, 3, 4] },
];

function run(limits: Limits, n: number) {
  const rows: string[] = [];
  for (const g of GROUPS) for (const vary of g.vary) {
    seed = 7;
    const kids = Array.from({ length: n }, () => ({ age: g.age, z: Math.max(-1.5, Math.min(1.5, normal())), higher: g.higher, vary }));
    const well = kids.map((k) => follow(k, 365, limits, null, false));
    const cell = [2, 4].map((perWeek) => {
      const found = kids.map((k) => follow(k, 63 + 26 * 7, limits, { fromDay: 56, perWeek }, true));
      const weeks = found.map((f) => (f.foundDay == null ? 99 : (f.foundDay - 56) / 7)), who = found.map((f) => (f.whoDay == null ? 99 : (f.whoDay - 56) / 7));
      const w = (x: number) => (x > 26 ? "26+" : x.toFixed(1));
      return `${w(at(weeks, 0.5))} (9 in 10: ${w(at(weeks, 0.9))}) | ${w(at(who, 0.5))} (${w(at(who, 0.9))})`;
    });
    rows.push([g.name, `±${vary}`, (well.reduce((s, x) => s + x.wrong, 0) / n).toFixed(2), pct(well.filter((x) => x.wrong > 0).length / n), (well.reduce((s, x) => s + x.again, 0) / n).toFixed(1), ...cell].join(" | "));
  }
  return rows;
}

if (process.argv.includes("--why")) {
  for (const g of GROUPS) {
    seed = 7;
    const kids = Array.from({ length: 1000 }, () => ({ age: g.age, z: Math.max(-1.5, Math.min(1.5, normal())), higher: g.higher, vary: g.vary[1] }));
    const all: Record<string, number> = {};
    for (const k of kids) for (const [w, x] of Object.entries(follow(k, 365, LIMITS, null, false).why)) all[w] = (all[w] ?? 0) + x / kids.length;
    console.log(`${g.name}, ±${g.vary[1]}: false concerns a year by cause\n   ${Object.entries(all).sort((a, b) => b[1] - a[1]).map(([w, x]) => `${w} ${x.toFixed(2)}`).join("\n   ")}`);
  }
  process.exit(0);
}

const n = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 1000);
console.log("SIMULATED children (see the header).\n");
console.log("children | week to week | false 'doctor today' a year | children with one | films asked for again, a year | climbs 2 a week: weeks to notice | WHO limit alone | climbs 4 a week | WHO alone");
if (!process.argv.includes("--compare")) {
  for (const r of run(LIMITS, n)) console.log(r);
} else {
  const v = (name: string, o: Partial<Limits>) => { console.log(`\n--- ${name}`); for (const r of run({ ...LIMITS, ...o }, n)) console.log(r); };
  v("as in lib/heart.ts", {});
  v("rise 5 or 15%", { rise: { breaths: 5, share: 0.15 } });
  v("rise 7 or 25%, big 10 or 30%", { rise: { breaths: 7, share: 0.25 }, bigRise: { breaths: 10, share: 0.3 } });
  v("usual from the last 5", { usualOf: 5 });
  v("filmed twice a week", { nextWeekly: 3.5 });
}
