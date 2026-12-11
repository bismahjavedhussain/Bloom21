/**
 * The model layer's pure parts (lib/llm/provider.ts): reasoning blocks never reach a parent, in one piece or streamed.
 *   npx tsx scripts/test-llm.ts
 * Gemma 4 writes "<thought>…</thought>" into its answer unless thinking is turned down (seen 2026-12-11); Qwen writes
 * "<think>…</think>".
 */
import { stripThink, ThinkFilter } from "../lib/llm/provider";

let pass = 0, fail = 0;
function check(label: string, got: string, want: string) {
  const ok = got === want;
  if (ok) pass++; else fail++;
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${ok ? "" : `\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`}`);
}
const stream = (text: string, size: number) => {
  const f = new ThinkFilter();
  let out = "";
  for (let i = 0; i < text.length; i += size) out += f.push(text.slice(i, i + size));
  return out + f.flush();
};

const gemma = "<thought>* User: parent. * Answer in Urdu.</thought>بچے کو سیدھا پکڑیں [1]۔";
const qwen = "<think>reasoning here</think>Hold the baby upright [1].";
check("stripThink removes Gemma's <thought> block", stripThink(gemma), "بچے کو سیدھا پکڑیں [1]۔");
check("stripThink removes Qwen's <think> block", stripThink(qwen), "Hold the baby upright [1].");
check("stripThink: a block cut off mid-thought leaves nothing (no half-thought shown)", stripThink("<thought>* User: parent. * Lang"), "");
check("stripThink: text before an unclosed block is kept", stripThink("Answer first. <thought>later notes"), "Answer first.");
check("stripThink: a closing tag without its opening one", stripThink("notes</thought>The answer."), "The answer.");
check("stripThink: JSON after a <thought> block (Gemma in JSON mode)", stripThink('<thought>plan</thought>{"intent":"question"}'), '{"intent":"question"}');
check("stripThink: ordinary text is untouched", stripThink("No tags at all [2]."), "No tags at all [2].");
for (const size of [1, 2, 3, 5, 8, 13]) {
  check(`ThinkFilter, ${size}-character pieces: Gemma's block is removed`, stream(gemma, size), "بچے کو سیدھا پکڑیں [1]۔");
  check(`ThinkFilter, ${size}-character pieces: Qwen's block is removed`, stream(qwen, size), "Hold the baby upright [1].");
}
check("ThinkFilter: a block that never closes is dropped", stream("<thought>* thinking forever", 4), "");
check("ThinkFilter: a '<' that isn't a tag is kept", stream("Temperature < 38°C is fine to watch at home.", 3), "Temperature < 38°C is fine to watch at home.");
check("ThinkFilter: two blocks, both removed", stream("<think>a</think>One. <thought>b</thought>Two.", 2), "One. Two.");

console.log(`\nModel layer: ${pass}/${pass + fail} checks passed`);
if (fail) process.exitCode = 1;
