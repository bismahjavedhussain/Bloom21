import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { detectLang } from "@/lib/agent/lang";
import { translate } from "@/lib/i18n/translate";
import { maskPII } from "@/lib/moderation";
import { isLang, parseLangs, type Lang } from "@/lib/i18n";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Uncached translations each member may ask for per 10 minutes (each one is a model call). */
const LIMIT = 30;
const recent = new Map<string, number[]>();

function allow(userId: string) {
  const now = Date.now();
  const xs = (recent.get(userId) || []).filter((t) => now - t < 10 * 60_000);
  if (xs.length >= LIMIT) { recent.set(userId, xs); return false; }
  xs.push(now);
  recent.set(userId, xs);
  return true;
}

/**
 * POST { postId, to?: Lang[] } -> { source, translations: {lang: text}, failed: Lang[] }
 * Translates another member's message (or a voice note's transcript) into the viewer's languages. The original is
 * always shown as written; this is an extra, labelled "AI translation". Results are checked (script, numbers, no added
 * reassurance), masked for phone/CNIC numbers again, and cached per language so the next viewer gets them at once.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ groupId: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in", code: "signin" }, { status: 401 });
  const { groupId } = await params;
  const body = await req.json().catch(() => ({}));
  const post = await prisma.post.findUnique({ where: { id: String(body.postId || "") }, include: { translations: true } });
  if (!post || post.groupId !== groupId || post.status === "hidden") return NextResponse.json({ error: "Message not found", code: "not_found" }, { status: 404 });
  const text = post.content.trim();
  if (!text) return NextResponse.json({ error: "Nothing to translate", code: "empty" }, { status: 400 });

  const asked: Lang[] = Array.isArray(body.to) ? [...new Set((body.to as unknown[]).filter(isLang))].slice(0, 3) : [];
  const wanted: Lang[] = asked.length ? asked : parseLangs(user.language) ?? ["en"];
  const source = detectLang(text);
  const targets = wanted.filter((l) => l !== source);

  const translations: Partial<Record<Lang, string>> = {};
  const failed: Lang[] = [];
  for (const lang of targets) {
    const cached = post.translations.find((t) => t.lang === lang);
    if (cached) { translations[lang] = cached.text; continue; }
    if (!allow(user.id)) return NextResponse.json({ error: "Too many translations. Please wait a few minutes.", code: "too_many", source, translations, failed }, { status: 429 });
    const r = await translate(text, source, lang, { kind: "post" });
    if (!r.ok) { failed.push(lang); continue; }
    const out = maskPII(r.text);
    translations[lang] = out;
    await prisma.postTranslation.upsert({
      where: { postId_lang: { postId: post.id, lang } },
      create: { postId: post.id, lang, text: out },
      update: { text: out },
    });
  }
  return NextResponse.json({ source, translations, failed });
}
