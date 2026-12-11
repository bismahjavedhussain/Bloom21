/**
 * Builds the knowledge index: markdown articles + FAQ bank -> chunks -> embeddings -> SQLite.
 * Usage: npm run ingest            (embeddings with current LLM_PROVIDER)
 *        npm run ingest -- --no-embed   (BM25 only, works offline)
 */
import { prisma } from "../lib/db";
import { loadAll } from "../lib/rag/ingest";
import { embed, embedModel, getProvider } from "../lib/llm/provider";

async function main() {
  const noEmbed = process.argv.includes("--no-embed");
  const chunks = loadAll();
  const docs = new Set(chunks.map((c) => c.docId));
  const missingSources = chunks.filter((c) => !c.sources.length);
  console.log(`Loaded ${chunks.length} chunks from ${docs.size} documents/FAQs.`);
  if (missingSources.length) console.warn(`! ${missingSources.length} chunks have no source URL:`, [...new Set(missingSources.map((c) => c.docId))].join(", "));

  let vectors: (number[] | null)[] = chunks.map(() => null);
  if (!noEmbed) {
    console.log(`Embedding with ${getProvider()}:${embedModel()} ...`);
    const t = Date.now();
    try {
      const texts = chunks.map((c) => `${c.title}${c.titleUr ? " | " + c.titleUr : ""}\n${c.section}\n${c.text}`.slice(0, 3000));
      vectors = await embed(texts, { patient: true });
      console.log(`Embedded in ${((Date.now() - t) / 1000).toFixed(1)}s (dim ${vectors[0]?.length}).`);
    } catch (e) {
      console.warn("! Embedding failed, continuing with BM25 only:", (e as Error).message);
    }
  }

  await prisma.chunk.deleteMany();
  const model = vectors[0] ? embedModel() : null;
  for (let i = 0; i < chunks.length; i += 50) {
    await prisma.$transaction(
      chunks.slice(i, i + 50).map((c, j) =>
        prisma.chunk.create({
          data: {
            id: c.id, docId: c.docId, title: c.title, titleUr: c.titleUr, category: c.category, urgency: c.urgency,
            section: c.section, text: c.text, keywords: c.keywords, sources: JSON.stringify(c.sources),
            embedding: vectors[i + j] ? JSON.stringify(vectors[i + j]) : null, embedModel: model,
          },
        })
      )
    );
  }
  console.log(`✓ Indexed ${chunks.length} chunks${model ? ` with ${model}` : " (BM25 only)"}.`);
}

main().finally(() => prisma.$disconnect());
