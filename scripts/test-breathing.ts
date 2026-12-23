/** Unit tests for the breathing-check decision rules. Usage: npm run test:breathing */
import { decideBreathing, tapsToBpm, whoThreshold, type BreathInput, type BreathResult } from "../lib/breathing";

const cases: [string, BreathInput, BreathResult][] = [
  ["danger sign overrides a slow count", { ageMonths: 6, dangerSigns: ["chest_indrawing"], tapBpm: 30, videoBpm: 30 }, "emergency"],
  ["fast tap count under 2 months = emergency", { ageMonths: 1, dangerSigns: [], tapBpm: 64, videoBpm: null }, "emergency"],
  ["fast tap count at 6 months = see doctor today", { ageMonths: 6, dangerSigns: [], tapBpm: 52, videoBpm: 40 }, "fast"],
  ["exactly at threshold counts as fast (>=)", { ageMonths: 18, dangerSigns: [], tapBpm: 40, videoBpm: null }, "fast"],
  ["video fast, no tap, 3 months = fast", { ageMonths: 3, dangerSigns: [], tapBpm: null, videoBpm: 55 }, "fast"],
  ["video fast, no tap, 1 month = emergency", { ageMonths: 1, dangerSigns: [], tapBpm: null, videoBpm: 61 }, "emergency"],
  ["video slow, no tap → never reassures", { ageMonths: 6, dangerSigns: [], tapBpm: null, videoBpm: 30 }, "need_tap_count"],
  ["video near limit, no tap → ask for count", { ageMonths: 6, dangerSigns: [], tapBpm: null, videoBpm: 45 }, "need_tap_count"],
  ["no measurements at all → ask for count", { ageMonths: 6, dangerSigns: [], tapBpm: null, videoBpm: null }, "need_tap_count"],
  ["tap slow but video fast → disagree", { ageMonths: 24, dangerSigns: [], tapBpm: 32, videoBpm: 44 }, "counts_disagree"],
  ["tap slow, video slow → not fast by count", { ageMonths: 24, dangerSigns: [], tapBpm: 30, videoBpm: 31 }, "not_fast_by_count"],
  ["tap slow, video near-limit (not fast) → not fast by count", { ageMonths: 24, dangerSigns: [], tapBpm: 30, videoBpm: 36 }, "not_fast_by_count"],
  ["unsure video that says fast still warns (no tap)", { ageMonths: 6, dangerSigns: [], tapBpm: null, videoBpm: 58, videoQuality: "low" }, "fast"],
  ["unsure video that says fast still warns (tap slow)", { ageMonths: 6, dangerSigns: [], tapBpm: 40, videoBpm: 58, videoQuality: "low" }, "counts_disagree"],
  ["unsure slow video, no tap → never reassures", { ageMonths: 6, dangerSigns: [], tapBpm: null, videoBpm: 30, videoQuality: "low" }, "need_tap_count"],
  ["a sure slow video doesn't lower a fast tap count", { ageMonths: 1, dangerSigns: [], tapBpm: 63, videoBpm: 38, videoQuality: "good" }, "emergency"],
];
// "The video wasn't clear enough" shows only when the check raised nothing AND isn't sure.
const unclear: [string, number | null, "good" | "low" | null, boolean][] = [
  ["unsure, below the limit", 30, "low", true], ["sure, below the limit", 30, "good", false], ["unsure but fast: the warning shows instead", 58, "low", false],
  ["nothing in the video moves like breathing", null, "low", true], ["no video", null, null, false],
];

let ok = 0;
for (const [name, videoBpm, videoQuality, expected] of unclear) {
  const got = decideBreathing({ ageMonths: 6, dangerSigns: [], tapBpm: 40, videoBpm, videoQuality }).videoUnclear;
  if (got === expected) ok++;
  console.log(`${got === expected ? "OK " : "XX "} video unclear, ${name}: ${got}`);
}
for (const [name, input, expected] of cases) {
  const got = decideBreathing(input).result;
  const pass = got === expected;
  if (pass) ok++;
  console.log(`${pass ? "OK " : "XX "} ${name}: ${got}${pass ? "" : ` (expected ${expected})`}`);
}
const tapChecks: [number, number, number | null][] = [[15, 30, 30], [26, 30, 52], [2, 30, null], [10, 10, null]];
for (const [taps, secs, expected] of tapChecks) {
  const got = tapsToBpm(taps, secs);
  const pass = got === expected;
  if (pass) ok++;
  console.log(`${pass ? "OK " : "XX "} tapsToBpm(${taps}, ${secs}s) = ${got}`);
}
const thr: [number, number][] = [[0, 60], [1.9, 60], [2, 50], [11, 50], [12, 40], [59, 40]];
for (const [age, expected] of thr) {
  const pass = whoThreshold(age) === expected;
  if (pass) ok++;
  console.log(`${pass ? "OK " : "XX "} whoThreshold(${age}) = ${whoThreshold(age)}`);
}
const total = cases.length + unclear.length + tapChecks.length + thr.length;
console.log(`\n${ok}/${total} passed`);
if (ok !== total) process.exit(1);
