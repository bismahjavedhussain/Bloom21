import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser, childrenForUser, getChatKey } from "@/lib/auth";
import { seal, unseal } from "@/lib/chatkey";
import { runAssistant } from "@/lib/agent/assistant";
import { isAppPage } from "@/lib/agent/appHelp";
import { isMoment } from "@/lib/agent/moments";
import type { Lang } from "@/lib/agent/lang";
import { LANG_COOKIE, fmt, parseLangs } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { answerLang } from "@/lib/agent/lang";
import { isSmallTalk } from "@/lib/agent/followup";
import { feverLine, ifNowMessage, triageRules } from "@/lib/agent/triage";
import { warningSigns, WARNING_TEXT } from "@/lib/agent/warnings";
import { ageInMonths } from "@/lib/care/schedule";
import { FREE, dailyLimit, heldBack, needsHelpNow, questionsToday, usesQuestion } from "@/lib/fairuse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The fixed "Sage can answer again tomorrow" reply (fair use, lib/fairuse.ts): no AI, streamed like an answer. A sign
 * that needs a doctor today (lib/agent/warnings.ts: shivering, a small burn) still gets its fixed text first, and a
 * question about a danger sign its fixed "if this is happening now" line (a fever: the line about babies under 3 months).
 */
async function* limitReached(lang: Lang, n: number, message: string, ageMonths: number | null) {
  const warning = warningSigns(message).signs[0] ?? null;
  const asked = triageRules(message, ageMonths).asked;
  const first = warning ? WARNING_TEXT[warning][lang] : asked?.length ? ifNowMessage(asked, lang) : feverLine(message, ageMonths, lang);
  const text = (first ? first + "\n\n" : "") + fmt(S.sage.dailyLimit, { n })[lang];
  yield { type: "token" as const, text };
  yield { type: "done" as const, text, texts: { [lang]: text } as Partial<Record<Lang, string>>, tookMs: 0 };
}

export async function POST(req: NextRequest) {
  // Signed-in accounts only (2026-12-11). Sage runs on free AI limits that every family shares, and each family's
  // daily allowance is counted per account (lib/fairuse.ts): an unsigned request would use up the shared limits and
  // count towards no one. The app's own screens call this only when signed in; emergency help never needs it (the
  // public SOS page and the danger-sign rules work on the phone, without the AI).
  const user = await getSessionUser();
  if (!user) return new Response(JSON.stringify({ code: "signin", error: "Please sign in to ask Sage." }), { status: 401, headers: { "Content-Type": "application/json" } });

  const body = await req.json().catch(() => ({}));
  // Optional photo: JPEG/PNG/WebP data URL, at most ~3 MB. Analysed in memory and never stored.
  const image: string | null =
    typeof body.image === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(body.image) && body.image.length <= 4_000_000
      ? body.image
      : null;
  if (body.image && !image) return new Response(JSON.stringify({ error: "Photo must be a JPEG/PNG under 3 MB" }), { status: 400 });
  const message: string = ((body.message || "").toString().trim() || (image ? "Please look at this photo of my child. What should I check?" : ""));
  if (!message) return new Response(JSON.stringify({ error: "empty message" }), { status: 400 });

  let childId: string | null = body.childId || null;
  if (childId) {
    // Only allow children this user can see.
    const allowed = await childrenForUser(user);
    if (!allowed.some((c) => c.id === childId)) childId = null;
  }
  if (!childId && user.role === "parent") {
    const kids = await childrenForUser(user);
    childId = kids[0]?.id || null;
  }

  let conversationId: string | null = body.conversationId || null;
  if (conversationId) {
    const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
    // Only the asker's own conversation can be continued (older unsigned ones, with no owner, can't be picked up).
    if (!conv || conv.userId !== user.id) conversationId = null;
  }
  if (!conversationId) {
    const conv = await prisma.conversation.create({ data: { userId: user.id, childId } });
    conversationId = conv.id;
  }
  // Chats are sealed with the family's chat key, which only their signed-in phone brings (lib/chatkey.ts).
  const chatKey = await getChatKey();
  // The newest messages (oldest first): in a long chat the first ones were read, so Sage forgot what was just said.
  const prior = (await prisma.message.findMany({ where: { conversationId }, orderBy: { createdAt: "desc" }, take: 6 })).reverse();
  const history = prior
    .map((m) => ({ role: m.role as "user" | "assistant", content: unseal(chatKey, m.content) ?? "" }))
    .filter((m) => m.content);

  // Fair use on the free plan (lib/fairuse.ts): a family over today's limit gets a fixed message instead of the AI.
  // Danger signs and a parent in crisis always get their (fixed, AI-free) replies: read here exactly as Sage reads them,
  // with the child's age (any fever under 3 months) and with the question of hers that a "yes" answers.
  const limit = dailyLimit();
  const born = childId ? (await prisma.child.findUnique({ where: { id: childId }, select: { dateOfBirth: true } }))?.dateOfBirth : null;
  const ageMonths = born ? ageInMonths(born) : null;
  const urgent = needsHelpNow(message, history, ageMonths);
  const counts = usesQuestion({ message, history, urgent, image: !!image }); // greetings and thanks are free
  const asked = limit ? await questionsToday(user.id) : 0;
  const held = counts && heldBack({ limit, asked, role: user.role, urgent });
  // Shown near the end of the day's questions, so the limit is no surprise
  const left = limit && user.role === "parent" ? Math.max(0, limit - asked - (counts ? 1 : 0)) : null;

  const userMsg = await prisma.message.create({ data: { conversationId, role: "user", level: counts ? null : FREE, content: seal(chatKey, image ? `${message}\n[📷 photo attached — not stored]` : message) } });

  // The family's language (English or Urdu): sent by the app, else the language cookie, else the profile. With none
  // of these, null means "answer in the question's own language". An Urdu family can switch on "Translate to
  // English" in Sage: the answer is then written in Urdu with its English translation (user, 2026-12-11).
  const primary = (parseLangs(Array.isArray(body.langs) ? body.langs.join(".") : body.langs)
    ?? parseLangs(req.cookies.get(LANG_COOKIE)?.value) ?? parseLangs(user.language))?.[0];
  // With the app in English, the answer comes in the language the parent wrote: Urdu script or Roman Urdu too (QA report,
  // 2026-12-23). With the app in Urdu it is always Urdu script.
  const answerIn = primary ? answerLang(primary, message, history, isSmallTalk(message, history)) : null;
  const langs: Lang[] | null = answerIn ? (primary === "ur" && body.translateEn === true ? ["ur", "en"] : [answerIn]) : null;

  const encoder = new TextEncoder();
  const convId = conversationId;
  // If the parent leaves (another tab, the phone locks), the answer is still finished and saved, so the chat history
  // has it when they come back. Writing to a closed stream used to throw here and the answer was lost.
  let gone = false;
  const stream = new ReadableStream({
    cancel() { gone = true; },
    async start(controller) {
      const send = (obj: unknown) => {
        if (gone) return;
        try { controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n")); } catch { gone = true; }
      };
      send({ type: "conversation", conversationId: convId, ...(left != null ? { left } : {}) });
      let meta: unknown = null;
      let emergency = "";
      const emergencyByLang: Partial<Record<Lang, string>> = {};
      const failedLangs: Lang[] = [];
      let tookMs: number | undefined;
      let text = "";
      let texts: Partial<Record<Lang, string>> | null = null;
      let cited: number[] | undefined;
      const events = held
        ? limitReached(primary ?? (/[؀-ۿ]/.test(message) ? "ur" : "en"), limit!, message, ageMonths)
        : runAssistant({
          message, history, childId, userId: user.id, userCity: user.city, voice: !!body.voice, image,
          lang: (["ur", "roman", "en"].includes(body.lang) ? body.lang : null) as Lang | null,
          langs, screenLang: primary ?? null,
          // A child's reports are private to their parents: staff asking about a child never get them.
          withReports: user.role === "parent" && !!childId,
          // The screen the Sage helper was opened from (only a known screen name is accepted).
          page: isAppPage(body.page) ? body.page : null,
          // The "right now" moment from Sage's welcome (only a known id is accepted).
          moment: isMoment(body.moment) ? body.moment : null,
        });
      for await (const ev of events) {
        if (ev.type === "meta") {
          meta = ev;
          // A Roman Urdu question from an Urdu family was turned into Urdu script: the chat history keeps that version,
          // as the parent's bubble shows it.
          if (ev.question && ev.question !== message) {
            await prisma.message.update({ where: { id: userMsg.id }, data: { content: seal(chatKey, image ? `${ev.question}\n[📷 photo attached — not stored]` : ev.question) } }).catch(() => {});
          }
        }
        if (ev.type === "emergency") { emergency = emergency || ev.text; emergencyByLang[ev.lang] = ev.text; }
        if (ev.type === "lang_done" && !ev.ok) failedLangs.push(ev.lang);
        if (ev.type === "done") { text = ev.text; texts = ev.texts; tookMs = ev.tookMs; cited = "cited" in ev ? ev.cited : undefined; }
        send(ev);
      }
      const m = meta as { lang?: string; triage?: { level?: string }; sources?: unknown; plan?: unknown; specialists?: unknown } | null;
      // Everything the chat history needs to redraw this answer as it was shown (the planner's plan is left out).
      const shown: Record<string, unknown> | null = meta ? { ...(meta as Record<string, unknown>) } : null;
      if (shown) { delete shown.plan; delete shown.type; }
      const level = m?.triage?.level === "emergency" || m?.triage?.level === "urgent" ? m.triage.level : "none";
      await prisma.message.create({
        data: {
          // sealed; only `level` stays plain, for the registry page's counts
          conversationId: convId, role: "assistant", level,
          content: seal(chatKey, [emergency, text].filter(Boolean).join("\n\n") || "(no answer)"),
          lang: m?.lang, triage: seal(chatKey, JSON.stringify(m?.triage ?? null)),
          sources: seal(chatKey, JSON.stringify({ sources: m?.sources, specialists: m?.specialists })), plan: seal(chatKey, JSON.stringify(m?.plan ?? null)),
          texts: texts && Object.keys(texts).length > 1 ? seal(chatKey, JSON.stringify(texts)) : null,
          view: seal(chatKey, JSON.stringify({ texts: texts ?? (m?.lang ? { [m.lang]: text } : {}), emergency: emergencyByLang, meta: shown, tookMs, failedLangs, cited })),
        },
      }).catch((e) => console.error("save msg:", (e as Error).name)); // the name only: never chat text in the logs
      if (!gone) { try { controller.close(); } catch { /* the parent already left */ } }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache" } });
}
