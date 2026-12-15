import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { limited, record } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Why a family reports a Sage answer (the choices in components/sage/ReportAnswer.tsx). */
const ANSWER_REPORT_REASONS = ["wrong", "unsafe", "offensive", "other"] as const;
const LANGS = ["en", "roman", "ur"];

/**
 * POST { reason, note?, question?, answer, lang?, conversationId? }: a member reports a Sage answer (Google Play's
 * AI-generated content policy). Saved for registry admins (/admin, "Reported answers"). The answer and question are
 * the text the family saw; the chat id is kept only when it is the family's own. 20 reports an hour per account.
 */
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in", code: "signin" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const reason = String(b.reason || "");
  if (!(ANSWER_REPORT_REASONS as readonly string[]).includes(reason)) return NextResponse.json({ error: "Pick a reason", code: "reason" }, { status: 400 });
  const answer = String(b.answer || "").trim().slice(0, 8000);
  if (!answer) return NextResponse.json({ error: "No answer", code: "empty" }, { status: 400 });
  const key = `answer-report:${user.id}`;
  if (limited(key, 20, 3600_000)) return NextResponse.json({ error: "Too many reports", code: "too_many" }, { status: 429 });

  let conversationId: string | null = typeof b.conversationId === "string" ? b.conversationId.slice(0, 64) : null;
  if (conversationId) {
    const conv = await prisma.conversation.findUnique({ where: { id: conversationId }, select: { userId: true } });
    if (conv?.userId !== user.id) conversationId = null;
  }
  const note = String(b.note || "").trim().slice(0, 1000) || null;
  const question = String(b.question || "").trim().slice(0, 2000) || null;
  const lang = LANGS.includes(b.lang) ? String(b.lang) : null;
  await prisma.answerReport.create({ data: { userId: user.id, conversationId, reason, note, question, answer, lang } });
  record(key);
  return NextResponse.json({ ok: true });
}
