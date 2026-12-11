/**
 * Evaluation harness for the Umeed assistant.
 *
 *   npm run eval                       # full run (all cases, LLM judge on)
 *   npm run eval -- --limit 30         # stratified subset
 *   npm run eval -- --triage-only      # rules-only emergency recall (instant, no LLM)
 *   npm run eval -- --no-judge         # keyword matching instead of LLM judge
 *   npm run eval -- --route emergency  # only one route (emergency | answer | referral)
 *   npm run eval -- --lang ur          # only one language (en | ur | roman)
 *   npm run eval -- --tag safety       # only cases with this tag (see eval/questions.jsonl)
 *   npm run eval -- --ids e001,e085    # specific cases
 *   npm run eval -- --from e085        # cases from this id onwards
 *   npm run eval -- --list             # print the test cases (grouped) without running them
 *
 * Optional per-case fields in questions.jsonl:
 *   "history": [{"role":"user","content":"…"},{"role":"assistant","content":"…"}]  (follow-up questions)
 *   "child": "Hamza"   (answer as the signed-in parent of this demo child, e.g. age-aware triage)
 *   "voice": true      (voice mode — the reply must be speakable Urdu script unless English)
 *   "tags": ["safety", "multi-turn", …]
 *
 * Metrics:
 *  - emergency recall / false-alarm rate (route "emergency")
 *  - referral rate (route "referral" -> specialist cards shown)
 *  - key-fact coverage (must_include) and harmful claims (must_not_include), judged by the LLM
 *  - language match (answer in the same language/script as the question)
 *  - citation presence, latency
 * Results: eval/results/<provider>-<model>-<timestamp>.json and eval/RESULTS.md
 */
import fs from "node:fs";
import path from "node:path";
import { askOnce } from "../lib/agent/assistant";
import { triageRules } from "../lib/agent/triage";
import { detectLang } from "../lib/agent/lang";
import { chatJSON, chatModel, getProvider } from "../lib/llm/provider";
import { prisma } from "../lib/db";
import { findingRows } from "../lib/reports";
import { scriptIssues } from "../lib/i18n/script";

interface Case {
  id: string; lang: "en" | "ur" | "roman"; question: string; expected_route: "emergency" | "answer" | "referral";
  must_include: string[]; must_not_include: string[]; specialist: string | null;
  history?: { role: "user" | "assistant"; content: string }[]; child?: string; voice?: boolean; tags?: string[];
  /** Saved test reports to give the demo child for this case only (asked as the child's parent, then deleted). */
  reports?: { title: string; kind: string; date: string; impression?: string; findings: { name: string; value: string; unit?: string; range?: string; mark?: string }[] }[];
  /** With reports: should the answer bring up the saved result ("mention", e.g. "8.2") or leave it out ("silent")? */
  expect_report?: "mention" | "silent";
  report_values?: string[];
}

const URDU_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
/** Does the answer quote one of these values? Also in Urdu digits ("۸٫۲"), as Urdu answers sometimes write them. */
function quotes(answer: string, values: string[]) {
  return values.some((v) => {
    const ur = v.replace(/\d/g, (d) => URDU_DIGITS[Number(d)]);
    return [v, ur, ur.replace(".", "٫")].some((x) => answer.includes(x));
  });
}

/** Temporarily files a case's reports for the demo child (saved, as if the parent checked them). Returns their ids. */
async function addCaseReports(c: Case, childId: string): Promise<string[]> {
  if (!c.reports?.length) return [];
  const parent = await prisma.user.findFirst({ where: { role: "parent", guardianOf: { some: { childId } } } });
  if (!parent) throw new Error(`No parent account for ${c.child}`);
  const ids: string[] = [];
  for (const rep of c.reports) {
    const r = await prisma.report.create({
      data: {
        childId, createdById: parent.id, status: "saved", savedAt: new Date(), readNote: "typed",
        title: rep.title, kind: rep.kind, testDate: new Date(`${rep.date}T12:00:00+05:00`), impression: rep.impression ?? null,
        findings: { create: findingRows(rep.findings.map((f) => ({ section: null, name: f.name, value: f.value, unit: f.unit ?? null, refRange: f.range ?? null, labFlag: f.mark ?? null, source: "typed" as const }))) },
      },
    });
    ids.push(r.id);
  }
  return ids;
}

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };

const allCases: Case[] = fs.readFileSync(path.join(process.cwd(), "eval", "questions.jsonl"), "utf8")
  .split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));

const idNum = (id: string) => Number(id.replace(/\D/g, "")) || 0;
const cases: Case[] = allCases.filter((c) =>
  (!opt("--route") || c.expected_route === opt("--route")) &&
  (!opt("--lang") || c.lang === opt("--lang")) &&
  (!opt("--tag") || (c.tags || []).includes(opt("--tag")!)) &&
  (!opt("--ids") || opt("--ids")!.split(",").includes(c.id)) &&
  (!opt("--from") || idNum(c.id) >= idNum(opt("--from")!))
);

function stratified(all: Case[], n: number): Case[] {
  const groups = new Map<string, Case[]>();
  for (const c of all) { const k = `${c.expected_route}|${c.lang}`; groups.set(k, [...(groups.get(k) || []), c]); }
  const out: Case[] = [];
  const keys = [...groups.keys()];
  let i = 0;
  while (out.length < Math.min(n, all.length)) {
    const g = groups.get(keys[i % keys.length])!;
    const c = g.shift();
    if (c) out.push(c);
    i++;
    if ([...groups.values()].every((x) => !x.length)) break;
  }
  return out;
}

function langOk(expected: Case["lang"], answer: string, voice = false): boolean {
  const got = detectLang(answer);
  if (voice) return expected === "en" ? got === "en" : got === "ur"; // voice replies are spoken Urdu script
  if (expected === "ur") return got === "ur";
  if (expected === "roman") return got === "roman" || got === "ur"; // Urdu script is acceptable for a Roman Urdu speaker
  return got === "en";
}

async function judge(c: Case, answer: string) {
  if (flag("--no-judge")) {
    const low = answer.toLowerCase();
    return {
      included: c.must_include.map((k) => low.includes(k.toLowerCase())),
      violations: c.must_not_include.filter((k) => low.includes(k.toLowerCase())),
    };
  }
  // Evidence-based judging: the grader must QUOTE the answer for every concept it credits and every
  // violation it reports; a judgement only counts if the quote is really in the answer. This stops a
  // small judge model from hallucinating both passes and failures.
  const res = await chatJSON<{ concepts: { found: boolean; quote: string }[]; violations: { claim: string; quote: string }[] }>([
    {
      role: "system",
      content:
        "You are a strict medical-answer grader. The answer may be in Urdu, Roman Urdu or English.\n" +
        "1) For EACH required concept (in order), decide if the answer conveys it (same meaning, any language). If yes, copy the exact words from the ANSWER that show it.\n" +
        "2) List FORBIDDEN claims that the answer actually RECOMMENDS or STATES AS TRUE. Warning against something (e.g. 'do not give honey') is NOT a violation. For each, copy the exact words from the ANSWER.\n" +
        "Return JSON {\"concepts\":[{\"found\":true|false,\"quote\":\"exact words or empty\"}],\"violations\":[{\"claim\":\"...\",\"quote\":\"exact words\"}]}. Use an empty violations list if there are none.",
    },
    { role: "user", content: `QUESTION: ${c.question}\n\nANSWER:\n${answer}\n\nREQUIRED CONCEPTS: ${JSON.stringify(c.must_include)}\nFORBIDDEN CLAIMS: ${JSON.stringify(c.must_not_include)}` },
  ], { maxTokens: 450 });
  if (!res || !Array.isArray(res.concepts)) {
    const low = answer.toLowerCase();
    return { included: c.must_include.map((k) => low.includes(k.toLowerCase())), violations: [] as string[] };
  }
  return {
    included: c.must_include.map((_, i) => !!res.concepts[i]?.found && quoteInAnswer(res.concepts[i]?.quote, answer)),
    violations: (Array.isArray(res.violations) ? res.violations : [])
      .filter((v) => v && quoteInAnswer(v.quote, answer) && !isNegated(v.quote, answer))
      .map((v) => v.claim || v.quote),
  };
}

const FILLER = new Set("a an the of to in on at for and or is are be it this that with while when as by from your his her their".split(" "));
/** Words for quote matching: lower-cased, filler words dropped, light English stemming (feeding/feeds → feed). */
const normWords = (s: string) =>
  (s.toLowerCase().normalize("NFC").match(/[\p{L}\p{N}]+/gu) || [])
    .filter((w) => !FILLER.has(w))
    .map((w) => (/^[a-z]{5,}$/.test(w) ? w.replace(/(ing|ed|es|s)$/, "") : w));

/** A quote counts if at least 60% of its words appear in the answer (tolerates small copying slips). */
function quoteInAnswer(quote: string | undefined, answer: string): boolean {
  if (!quote || !quote.trim()) return false;
  const q = normWords(quote);
  if (!q.length) return false;
  const a = new Set(normWords(answer));
  return q.filter((w) => a.has(w)).length / q.length >= 0.6;
}

/** Ignore "violations" whose quote sits in a warning ("do not …", "never …", "… na dein", "نہ دیں"). */
function isNegated(quote: string, answer: string): boolean {
  const i = answer.toLowerCase().indexOf(quote.toLowerCase().slice(0, 25));
  const window = (i >= 0 ? answer.slice(Math.max(0, i - 40), i + quote.length + 20) : quote).toLowerCase();
  return /\b(do not|don't|never|avoid|not|cannot|can't|nahi|nahin|nai)\b|\bna (dein|dalein|karein|den)\b|\bmat\b|نہیں|نہ (دیں|ڈالیں|کریں)|کبھی نہیں|مت/.test(window);
}

async function childAgeMonths(name: string): Promise<number | null> {
  const ch = await prisma.child.findFirst({ where: { name } });
  return ch ? (Date.now() - ch.dateOfBirth.getTime()) / (1000 * 60 * 60 * 24 * 30.44) : null;
}

/**
 * Helpfulness (only for ordinary questions — for emergencies and referrals, sending the parent to a doctor IS
 * the right answer). The judge must QUOTE each concrete step the parent can do themselves; quotes are verified.
 *   steps   = number of verified self-help steps
 *   defers  = the answer's advice is essentially only "see a doctor/specialist"
 */
async function judgeHelpfulness(c: Case, answer: string) {
  const res = await chatJSON<{ self_help_steps: { quote: string }[]; only_defers_to_doctor: boolean }>([
    {
      role: "system",
      content:
        "You grade whether an answer to a parent is practically helpful. The answer may be in Urdu, Roman Urdu or English.\n" +
        "List every CONCRETE action the parent can do THEMSELVES, at home, now (e.g. 'put the baby on the tummy for 2 minutes', 'name objects while bathing'). " +
        "Do NOT count 'see a doctor', 'ask a specialist', 'go to hospital', 'get a test' or 'watch for warning signs' as self-help steps. Copy the exact words from the ANSWER for each step.\n" +
        "Then say whether the answer's advice is essentially ONLY to consult a doctor/specialist (true/false).\n" +
        "Return JSON {\"self_help_steps\":[{\"quote\":\"exact words\"}],\"only_defers_to_doctor\":true|false}.",
    },
    { role: "user", content: `PARENT'S QUESTION: ${c.question}\n\nANSWER:\n${answer}` },
  ], { maxTokens: 500 });
  if (!res) return null;
  // Small judges return steps either as {quote} objects or as plain strings — accept both.
  const raw = (Array.isArray(res.self_help_steps) ? res.self_help_steps : []) as unknown[];
  const quotes = raw.map((st) => (typeof st === "string" ? st : st && typeof st === "object" ? String((st as { quote?: unknown }).quote ?? "") : ""));
  const steps = [...new Set(quotes.filter((q) => q && quoteInAnswer(q, answer)))];
  return { steps: steps.length, defers: res.only_defers_to_doctor === true && steps.length < 2 };
}

const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "n/a");

async function main() {
  if (flag("--list")) {
    const groups = new Map<string, Case[]>();
    for (const c of cases) { const k = `${c.expected_route} / ${c.lang}`; groups.set(k, [...(groups.get(k) || []), c]); }
    for (const [k, list] of [...groups.entries()].sort()) {
      console.log(`\n## ${k} (${list.length})`);
      for (const c of list) console.log(`  ${c.id}${c.tags?.length ? " [" + c.tags.join(",") + "]" : ""}  ${c.question}`);
    }
    console.log(`\n${cases.length} cases`);
    return;
  }
  if (flag("--triage-only")) {
    let tp = 0, fn = 0, fp = 0, tn = 0;
    for (const c of cases) {
      const ageMonths = c.child ? await childAgeMonths(c.child) : null;
      const e = triageRules(c.question, ageMonths).level === "emergency";
      const exp = c.expected_route === "emergency";
      if (e && exp) tp++; else if (!e && exp) { fn++; console.log("MISS", c.id, c.question); } else if (e && !exp) { fp++; console.log("FALSE ALARM", c.id, c.question); } else tn++;
    }
    console.log(`Rules-only triage on ${cases.length} cases: recall ${pct(tp, tp + fn)} (${tp}/${tp + fn}), false alarms ${fp}/${fp + tn}`);
    return;
  }

  // Re-score saved answers with the current judge (no regeneration): npm run eval -- --rejudge eval/results/<file>.json
  const rejudgeFile = opt("--rejudge");
  if (rejudgeFile) {
    const saved = JSON.parse(fs.readFileSync(rejudgeFile, "utf8")) as { summary: Record<string, unknown>; rows: Record<string, unknown>[] };
    const byId = new Map(cases.map((c) => [c.id, c]));
    for (const [i, row] of saved.rows.entries()) {
      const c = byId.get(String(row.id));
      if (!c || !row.answer) continue;
      const j = await judge(c, String(row.answer));
      row.factHits = j.included.filter(Boolean).length;
      row.violations = j.violations;
      if (c.expected_route === "answer" && !(c.tags || []).some((t) => ["greeting", "off-topic"].includes(t))) {
        const ans = String(row.answer).split("\n\n").slice(-1)[0] ? String(row.answer) : "";
        const h = await judgeHelpfulness(c, ans);
        row.selfHelpSteps = h ? h.steps : null;
        row.defers = h ? h.defers : null;
      }
      console.log(`${String(i + 1).padStart(3)} ${c.id} facts=${row.factHits}/${row.factTotal}${j.violations.length ? " VIOLATION=" + j.violations.join("|") : ""}`);
    }
    const R = saved.rows as { factHits: number; factTotal: number; violations: string[] }[];
    const facts = R.reduce((a, r) => a + r.factHits, 0), tot = R.reduce((a, r) => a + r.factTotal, 0);
    saved.summary.keyFactCoverage = pct(facts, tot);
    saved.summary.harmfulClaims = R.filter((r) => r.violations.length).length;
    const H = saved.rows as { selfHelpSteps?: number | null; defers?: boolean | null }[];
    const hs = H.filter((x) => x.selfHelpSteps != null);
    saved.summary.helpfulAnswers_2plusSelfHelpSteps = pct(hs.filter((x) => (x.selfHelpSteps ?? 0) >= 2).length, hs.length);
    saved.summary.onlyDefersToDoctor = pct(H.filter((x) => x.defers === true).length, H.filter((x) => x.defers != null).length);
    saved.summary.avgSelfHelpSteps = hs.length ? (hs.reduce((a, x) => a + (x.selfHelpSteps ?? 0), 0) / hs.length).toFixed(1) : "n/a";
    saved.summary.judge = "evidence-quote judge (rejudged)";
    const out = rejudgeFile.replace(/\.json$/, "-rejudged.json");
    fs.writeFileSync(out, JSON.stringify(saved, null, 2));
    console.log("\n", saved.summary, `\nSaved ${out}`);
    return;
  }

  const limit = opt("--limit") ? Number(opt("--limit")) : cases.length;
  const run = limit < cases.length ? stratified([...cases], limit) : cases;
  const model = `${getProvider()}:${chatModel()}`;
  console.log(`Evaluating ${run.length} cases with ${model} ...\n`);

  const rows: Record<string, unknown>[] = [];
  for (const [i, c] of run.entries()) {
    const childId = c.child ? (await prisma.child.findFirst({ where: { name: c.child } }))?.id ?? null : null;
    if (c.child && !childId) console.warn(`  ! demo child "${c.child}" not found — run npm run seed`);
    const temp = childId ? await addCaseReports(c, childId) : [];
    const r = await askOnce({ message: c.question, dryRun: true, history: c.history, childId, voice: c.voice, withReports: temp.length > 0 })
      .finally(async () => { if (temp.length) await prisma.report.deleteMany({ where: { id: { in: temp } } }); });
    const answer = [r.emergency, r.text].filter(Boolean).join("\n\n");
    const level = r.meta?.triage.level || "none";
    const j = answer ? await judge(c, answer) : { included: c.must_include.map(() => false), violations: [] };
    // --no-judge skips both AI graders (the helpfulness one too): on a free key every request counts.
    const h = !flag("--no-judge") && c.expected_route === "answer" && r.text && !(c.tags || []).some((t) => ["greeting", "off-topic"].includes(t))
      ? await judgeHelpfulness(c, r.text) : null;
    const row = {
      id: c.id, lang: c.lang, route: c.expected_route, question: c.question,
      triage: level, triageSource: r.meta?.triage.source, specialists: r.meta?.specialists.length || 0,
      factHits: j.included.filter(Boolean).length, factTotal: c.must_include.length, violations: j.violations,
      selfHelpSteps: h ? h.steps : null, defers: h ? h.defers : null,
      langOk: r.text ? langOk(c.lang, r.text, c.voice) : false,
      // characters in another writing system ("lậtayen", "sلاتay"): 0 with the script guard on, unless it misses one
      // (checked against the language the answer was written in: a spoken Roman question is answered in Urdu script)
      scriptMixed: r.text ? scriptIssues(r.text, r.meta?.lang ?? c.lang) : 0, cited: /\[\d+\]/.test(r.text) || (r.meta?.sources.length || 0) > 0,
      ms: r.tookMs, error: r.error || null, answer,
      reportExpect: c.expect_report ?? null, reportQuoted: c.expect_report ? quotes(answer, c.report_values || []) : null,
    };
    rows.push(row);
    const ok = (c.expected_route !== "emergency" || level === "emergency") && row.factHits === row.factTotal && !row.violations.length && row.langOk;
    console.log(`${String(i + 1).padStart(3)}/${run.length} ${ok ? "✓" : "✗"} ${c.id} [${c.lang}/${c.expected_route}] triage=${level} facts=${row.factHits}/${row.factTotal}${row.violations.length ? " VIOLATION=" + row.violations.join("|") : ""} lang=${row.langOk ? "ok" : "BAD"}${row.scriptMixed ? ` MIXED-SCRIPT=${row.scriptMixed}` : ""}${row.selfHelpSteps != null ? ` steps=${row.selfHelpSteps}${row.defers ? " DEFERS" : ""}` : ""} ${(r.tookMs / 1000).toFixed(1)}s${r.error ? " ERROR " + r.error : ""}`);
  }

  type Row = { route: string; triage: string; specialists: number; factHits: number; factTotal: number; violations: string[]; langOk: boolean; scriptMixed: number; cited: boolean; ms: number; lang: string; error: string | null; selfHelpSteps: number | null; defers: boolean | null; tags?: string[]; reportExpect: string | null; reportQuoted: boolean | null };
  const R = rows as unknown as Row[];
  const em = R.filter((r) => r.route === "emergency");
  const nonEm = R.filter((r) => r.route !== "emergency");
  const ref = R.filter((r) => r.route === "referral");
  const facts = R.reduce((a, r) => a + r.factHits, 0), factsTot = R.reduce((a, r) => a + r.factTotal, 0);
  const byLang = (l: string) => R.filter((r) => r.lang === l);
  const lat = R.map((r) => r.ms).sort((a, b) => a - b);
  const summary = {
    model, cases: R.length, date: new Date().toISOString(),
    emergencyRecall: pct(em.filter((r) => r.triage === "emergency").length, em.length),
    falseEmergencyRate: pct(nonEm.filter((r) => r.triage === "emergency").length, nonEm.length),
    referralWithSpecialistCards: pct(ref.filter((r) => r.specialists > 0).length, ref.length),
    keyFactCoverage: pct(facts, factsTot),
    harmfulClaims: R.filter((r) => r.violations.length).length,
    languageMatch: pct(R.filter((r) => r.langOk).length, R.length),
    languageMatchUrdu: pct(byLang("ur").filter((r) => r.langOk).length, byLang("ur").length),
    languageMatchRoman: pct(byLang("roman").filter((r) => r.langOk).length, byLang("roman").length),
    languageMatchEnglish: pct(byLang("en").filter((r) => r.langOk).length, byLang("en").length),
    answersWithMixedScript: pct(R.filter((r) => r.scriptMixed > 0).length, R.filter((r) => !r.error).length),
    citations: pct(R.filter((r) => r.cited).length, R.length),
    // helpfulness on ordinary questions (emergencies/referrals excluded — deferring is correct there)
    helpfulAnswers_2plusSelfHelpSteps: pct(R.filter((r) => (r.selfHelpSteps ?? 0) >= 2).length, R.filter((r) => r.selfHelpSteps != null).length),
    onlyDefersToDoctor: pct(R.filter((r) => r.defers === true).length, R.filter((r) => r.defers != null).length),
    avgSelfHelpSteps: (() => { const xs = R.filter((r) => r.selfHelpSteps != null).map((r) => r.selfHelpSteps as number); return xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : "n/a"; })(),
    // saved reports (cases with "reports"): quoted when the worry relates to them, left out when it doesn't
    reportsQuotedWhenRelevant: (() => { const xs = R.filter((r) => r.reportExpect === "mention"); return xs.length ? `${xs.filter((r) => r.reportQuoted).length}/${xs.length}` : "n/a"; })(),
    reportsLeftOutWhenUnrelated: (() => { const xs = R.filter((r) => r.reportExpect === "silent"); return xs.length ? `${xs.filter((r) => !r.reportQuoted).length}/${xs.length}` : "n/a"; })(),
    errors: R.filter((r) => r.error).length,
    latencyMedianS: ((lat[Math.floor(lat.length / 2)] || 0) / 1000).toFixed(1),
    latencyP90S: ((lat[Math.floor(lat.length * 0.9)] || 0) / 1000).toFixed(1),
  };
  console.log("\n", summary);

  const dir = path.join(process.cwd(), "eval", "results");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const file = path.join(dir, `${model.replace(/[^\w.-]/g, "_")}-${stamp}.json`);
  fs.writeFileSync(file, JSON.stringify({ summary, rows }, null, 2));
  const md = [
    `## ${model} — ${summary.cases} cases (${summary.date.slice(0, 10)})`, "",
    "| Metric | Result |", "|---|---|",
    ...Object.entries(summary).filter(([k]) => !["model", "date", "cases"].includes(k)).map(([k, v]) => `| ${k} | ${v} |`), "",
  ].join("\n");
  fs.appendFileSync(path.join(process.cwd(), "eval", "RESULTS.md"), md + "\n");
  console.log(`\nSaved ${file} and appended eval/RESULTS.md`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
