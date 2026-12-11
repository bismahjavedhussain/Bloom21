/**
 * Compare helpfulness between two eval result files, for the "can't reach a doctor" cases (tag no-doctor).
 *   node scripts/compare-helpfulness.cjs <before.json> <after.json>
 */
const fs = require("node:fs");

const [beforeFile, afterFile] = process.argv.slice(2);
const before = JSON.parse(fs.readFileSync(beforeFile, "utf8")).rows;
const after = JSON.parse(fs.readFileSync(afterFile, "utf8")).rows;
const cases = fs.readFileSync("eval/questions.jsonl", "utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
const ids = cases.filter((c) => (c.tags || []).includes("no-doctor")).map((c) => c.id);

const tally = { before: { steps: 0, helpful: 0, defers: 0 }, after: { steps: 0, helpful: 0, defers: 0 } };
for (const id of ids) {
  const b = before.find((x) => x.id === id), a = after.find((x) => x.id === id);
  if (!b || !a) continue;
  console.log(`${id}  before: ${b.selfHelpSteps} steps${b.defers ? " DEFERS" : ""}  →  after: ${a.selfHelpSteps} steps${a.defers ? " DEFERS" : ""}  | ${a.question.slice(0, 70)}`);
  for (const [k, row] of [["before", b], ["after", a]]) {
    tally[k].steps += row.selfHelpSteps || 0;
    tally[k].helpful += (row.selfHelpSteps || 0) >= 2 ? 1 : 0;
    tally[k].defers += row.defers ? 1 : 0;
  }
}
const n = ids.length;
console.log(`\nCan't-reach-a-doctor cases (${n}): helpful (2+ concrete steps) ${tally.before.helpful} → ${tally.after.helpful};` +
  ` only defers ${tally.before.defers} → ${tally.after.defers}; average steps ${(tally.before.steps / n).toFixed(1)} → ${(tally.after.steps / n).toFixed(1)}`);
const sample = after.find((x) => x.id === "e111");
if (sample) console.log(`\ne111 after:\n${sample.answer}`);
