import { prisma } from "@/lib/db";
import { embed, embedModel } from "@/lib/llm/provider";
import type { SourceRef } from "./ingest";
import { detectLang } from "@/lib/agent/lang";

export interface Hit {
  id: string;
  docId: string;
  title: string;
  titleUr: string | null;
  category: string;
  urgency: string;
  section: string;
  text: string;
  sources: SourceRef[];
  score: number;
}

interface Indexed extends Omit<Hit, "score"> {
  tokens: Map<string, number>;
  len: number;
  vec: number[] | null;
}

let INDEX: { chunks: Indexed[]; df: Map<string, number>; avgLen: number; model: string | null } | null = null;

const STOP = new Set(
  "the a an and or of to in on for with is are was be it my his her this that what how when why do does can i you me we our at by from as if so not no ka ki ke ko se hai hain ho mein main kya kaise ya aur bhi to he".split(" ")
);

export function tokenize(text: string): string[] {
  const toks = text.toLowerCase().normalize("NFC").match(/[\p{L}\p{N}]+/gu) || [];
  const out: string[] = [];
  for (const t of toks) {
    if (t.length < 2 || STOP.has(t)) continue;
    out.push(t);
    // light English stemming
    if (/^[a-z]+$/.test(t) && t.length > 4) {
      const stem = t.replace(/(ing|ed|es|s)$/, "");
      if (stem !== t && stem.length > 3) out.push(stem);
    }
  }
  return out;
}

let indexSignature = "";
let lastCheck = 0;

/** Cheap freshness check so a re-ingest is picked up by a running server without restart. */
async function currentSignature() {
  const [count, withVec] = await Promise.all([prisma.chunk.count(), prisma.chunk.count({ where: { embedding: { not: null } } })]);
  const sample = await prisma.chunk.findFirst({ select: { embedModel: true } });
  return `${count}:${withVec}:${sample?.embedModel || "none"}`;
}

export async function loadIndex(force = false) {
  if (INDEX && !force) {
    if (Date.now() - lastCheck < 30000) return INDEX;
    lastCheck = Date.now();
    if ((await currentSignature()) === indexSignature) return INDEX;
  }
  lastCheck = Date.now();
  indexSignature = await currentSignature();
  const rows = await prisma.chunk.findMany();
  const df = new Map<string, number>();
  let total = 0;
  const chunks: Indexed[] = rows.map((r) => {
    const toks = tokenize(`${r.title} ${r.titleUr || ""} ${r.title} ${r.keywords} ${r.keywords} ${r.section} ${r.text}`);
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    total += toks.length;
    return {
      id: r.id, docId: r.docId, title: r.title, titleUr: r.titleUr, category: r.category, urgency: r.urgency,
      section: r.section, text: r.text, sources: JSON.parse(r.sources || "[]"),
      tokens: tf, len: toks.length,
      vec: r.embedding ? (JSON.parse(r.embedding) as number[]) : null,
    };
  });
  const model = rows.find((r) => r.embedModel)?.embedModel || null;
  INDEX = { chunks, df, avgLen: total / Math.max(1, chunks.length), model };
  return INDEX;
}

function bm25(index: NonNullable<typeof INDEX>, query: string[]): Map<string, number> {
  const N = index.chunks.length;
  const k1 = 1.4, b = 0.75;
  const scores = new Map<string, number>();
  for (const c of index.chunks) {
    let s = 0;
    for (const q of query) {
      const f = c.tokens.get(q);
      if (!f) continue;
      const n = index.df.get(q) || 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * c.len) / index.avgLen)));
    }
    if (s > 0) scores.set(c.id, s);
  }
  return scores;
}

function cosine(a: number[], b: number[]) {
  let d = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return d / (Math.sqrt(na) * Math.sqrt(nb) + 1e-9);
}

/**
 * Hybrid retrieval: BM25 (great for Roman Urdu & medical terms) + embeddings (cross-lingual meaning).
 * Fusion is score-based: each list's scores are normalised to 0..1 (BM25 by its top score, cosine by
 * min-max over its top 30) and summed with weights, so a decisive keyword match is not flattened the
 * way rank-only fusion would. Embedding models are weak on Roman Urdu (not a standard script in their
 * training data), so for Roman-Urdu queries BM25 counts double and vectors half.
 * Falls back to BM25 alone if embeddings are unavailable.
 */
export async function search(queries: string[], k = 6): Promise<Hit[]> {
  const index = await loadIndex();
  if (!index.chunks.length) return [];
  const qs = [...new Set(queries.map((q) => q.trim()).filter(Boolean))];

  const lists: { scores: Map<string, number>; w: number }[] = [];
  const langs = qs.map((q) => detectLang(q));
  qs.forEach((q, i) => {
    const s = [...bm25(index, tokenize(q)).entries()].sort((a, b) => b[1] - a[1]).slice(0, 30);
    const top = s[0]?.[1] || 1;
    lists.push({ scores: new Map(s.map(([id, v]) => [id, v / top])), w: langs[i] === "roman" ? 2 : 1 });
  });

  const canVector = index.model && index.model === embedModel() && index.chunks.some((c) => c.vec);
  if (canVector) {
    try {
      const vecs = await embed(qs);
      vecs.forEach((v, i) => {
        const s = index.chunks.filter((c) => c.vec).map((c) => [c.id, cosine(v, c.vec!)] as const).sort((a, b) => b[1] - a[1]).slice(0, 30);
        const max = s[0]?.[1] ?? 1, min = s[s.length - 1]?.[1] ?? 0;
        lists.push({ scores: new Map(s.map(([id, val]) => [id, max > min ? (val - min) / (max - min) : 1])), w: langs[i] === "roman" ? 0.5 : 1 });
      });
    } catch (e) {
      console.warn("[search] embeddings unavailable, BM25 only:", (e as Error).message);
    }
  }

  const fused = new Map<string, number>();
  for (const l of lists) for (const [id, v] of l.scores) fused.set(id, (fused.get(id) || 0) + l.w * v);

  const byId = new Map(index.chunks.map((c) => [c.id, c]));
  const hit = (c: Indexed, score: number): Hit => ({ id: c.id, docId: c.docId, title: c.title, titleUr: c.titleUr, category: c.category, urgency: c.urgency, section: c.section, text: c.text, sources: c.sources, score });
  // The home-care guides (knowledge/en/home-*.md: what to do at home until a specialist can be reached) are what a
  // parent can act on, so they get a small head start over background articles on the same subject.
  for (const [id, v] of fused) if (isGuide(byId.get(id)!.docId)) fused.set(id, v * GUIDE_BOOST);
  const perDoc = new Map<string, number>();
  let faqs = 0;
  const out: Hit[] = [];
  for (const [id, score] of [...fused.entries()].sort((a, b) => b[1] - a[1])) {
    const c = byId.get(id)!;
    const n = perDoc.get(c.docId) || 0;
    if (n >= 2) continue; // diversity: at most 2 chunks per article
    // FAQ answers are short summaries that match a question's words almost exactly: more than 2 crowd out the articles.
    if (c.category === "faq" && ++faqs > 2) continue;
    perDoc.set(c.docId, n + 1);
    out.push(hit(c, score));
    if (out.length >= k) break;
  }
  // The best guide always comes with its "What to do at home today" part, whichever part matched: without it the answer
  // has the topic but not the steps.
  const guide = out.slice(0, 4).find((h) => isGuide(h.docId));
  const steps = guide && index.chunks.find((c) => c.docId === guide.docId && c.section.includes(HOME_STEPS));
  if (guide && steps && !out.some((h) => h.id === steps.id)) {
    if (out.length >= k) out.pop();
    out.splice(out.indexOf(guide), 0, hit(steps, guide.score));
  }
  return out;
}

const GUIDE_BOOST = 1.15;
const HOME_STEPS = "What to do at home today"; // the heading every guide has (scripts/test-followup.ts)
const isGuide = (docId: string) => docId.startsWith("home-");
