import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

export interface SourceRef { title: string; url: string }

export interface RawChunk {
  id: string;
  docId: string;
  title: string;
  titleUr: string | null;
  category: string;
  urgency: string;
  section: string;
  text: string;
  keywords: string;
  sources: SourceRef[];
}

const ROOT = process.cwd();

function normSources(s: unknown): SourceRef[] {
  if (!Array.isArray(s)) return [];
  return s
    .map((x) => (typeof x === "string" ? { title: x, url: x } : { title: String(x?.title || x?.url || ""), url: String(x?.url || "") }))
    .filter((x) => x.url.startsWith("http"));
}

/** Split a markdown article into section chunks (by "## " headings). */
export function loadArticles(dir = path.join(ROOT, "knowledge", "en")): RawChunk[] {
  if (!fs.existsSync(dir)) return [];
  const chunks: RawChunk[] = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".md"))) {
    const raw = fs.readFileSync(path.join(dir, file), "utf8");
    let parsed;
    try { parsed = matter(raw); } catch (e) { console.warn(`! bad frontmatter in ${file}: ${(e as Error).message}`); continue; }
    const fm = parsed.data as Record<string, unknown>;
    const docId = String(fm.id || file.replace(/\.md$/, ""));
    const title = String(fm.title || docId);
    const titleUr = fm.title_ur ? String(fm.title_ur) : null;
    const category = String(fm.category || "medical");
    const urgency = String(fm.urgency || "routine");
    const keywords = Array.isArray(fm.keywords) ? fm.keywords.join(", ") : String(fm.keywords || "");
    const sources = normSources(fm.sources);

    const sections = parsed.content.split(/^##\s+/m).map((s) => s.trim()).filter(Boolean);
    let i = 0;
    // Merge very small sections with the next to keep chunks meaningful (~150-450 words).
    let pending: { heading: string; body: string } | null = null;
    const flush = (h: string, b: string) => {
      chunks.push({ id: `${docId}#${i++}`, docId, title, titleUr, category, urgency, section: h, text: b.trim(), keywords, sources });
    };
    for (const sec of sections) {
      const nl = sec.indexOf("\n");
      const heading = (nl === -1 ? sec : sec.slice(0, nl)).trim();
      const body = nl === -1 ? "" : sec.slice(nl + 1).trim();
      const isUrdu = /[؀-ۿ]/.test(heading);
      if (isUrdu) {
        if (pending) { flush(pending.heading, pending.body); pending = null; }
        flush(heading || "اردو خلاصہ", body);
        continue;
      }
      if (pending) {
        pending = { heading: `${pending.heading} / ${heading}`, body: `${pending.body}\n\n### ${heading}\n${body}` };
      } else {
        pending = { heading, body: `### ${heading}\n${body}` };
      }
      if (pending.body.split(/\s+/).length >= 120) { flush(pending.heading, pending.body); pending = null; }
    }
    if (pending) flush(pending.heading, pending.body);
  }
  return chunks;
}

interface Faq {
  id: string;
  question_en: string; question_ur?: string; question_roman?: string;
  answer_en: string; answer_ur?: string;
  urgency?: string; specialist?: string | null;
  sources?: unknown;
}

export function loadFaqs(file = path.join(ROOT, "knowledge", "faq", "faq.json")): RawChunk[] {
  if (!fs.existsSync(file)) return [];
  let faqs: Faq[] = [];
  try { faqs = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { console.warn("! bad faq.json", (e as Error).message); return []; }
  return faqs.map((f) => ({
    id: `faq:${f.id}`,
    docId: f.id,
    title: f.question_en,
    titleUr: f.question_ur || null,
    category: "faq",
    urgency: f.urgency || "routine",
    section: "FAQ",
    text:
      `Q: ${f.question_en}\nQ (Roman Urdu): ${f.question_roman || ""}\nQ (Urdu): ${f.question_ur || ""}\n` +
      `A: ${f.answer_en}\n` + (f.answer_ur ? `A (Urdu): ${f.answer_ur}` : ""),
    keywords: [f.specialist || "", f.question_roman || ""].join(", "),
    sources: normSources(f.sources),
  }));
}

export function loadAll(): RawChunk[] {
  return [...loadArticles(), ...loadFaqs()];
}
