/**
 * Sage's chat history: a person's conversations, listed and redrawn the way they were shown.
 * Only the person who had a conversation can list, open or delete it (no one else, staff included).
 * Answers saved since 2026-12-10 carry a `view` (exactly what was on screen: every language, the emergency text,
 * sources and hospital cards); older ones are rebuilt from the columns that existed before.
 */
import type { Message } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isLang, type Lang } from "@/lib/i18n";
import { unseal } from "@/lib/chatkey";

// Chat text is sealed with the family's chat key (lib/chatkey.ts); `key` is the signed-in phone's (lib/auth.ts
// getChatKey), null for the shared demo accounts, whose chats are plain.
type Key = Buffer | null;

export const PHOTO_NOTE = "[📷 photo attached — not stored]";
/** A question with no answer yet, newer than this, is still being answered (the server finishes it). */
export const ANSWERING_MS = 4 * 60 * 1000;

export interface HistoryUser { id: string; role: "user"; text: string; photo: boolean; createdAt: string }
export interface HistorySage {
  id: string; role: "assistant"; createdAt: string;
  texts: Partial<Record<Lang, string>>; emergency: Partial<Record<Lang, string>>;
  meta: Record<string, unknown> | null; tookMs?: number; cited?: number[]; failedLangs: Lang[]; question?: string;
}
export type HistoryMsg = HistoryUser | HistorySage;

const parse = <T>(s: string | null | undefined): T | null => { if (!s) return null; try { return JSON.parse(s) as T; } catch { return null; } };
const stripPhoto = (s: string) => s.replace(PHOTO_NOTE, "").trim();

/** The title of a conversation: its first question, shortened. */
export function titleOf(firstQuestion: string | null | undefined) {
  const t = stripPhoto(firstQuestion || "").replace(/\s+/g, " ");
  return t.length > 80 ? `${t.slice(0, 77).trimEnd()}…` : t;
}

export interface ConversationSummary { id: string; title: string; childId: string | null; childName: string | null; lastAt: string; count: number; photo: boolean }

/** The person's conversations, the most recently used first (empty ones left out). */
export async function listConversations(userId: string, key: Key, take = 100): Promise<ConversationSummary[]> {
  const convs = await prisma.conversation.findMany({
    where: { userId, messages: { some: {} } },
    select: {
      id: true, childId: true, createdAt: true, _count: { select: { messages: true } },
      messages: { where: { role: "user" }, orderBy: { createdAt: "asc" }, take: 1, select: { content: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 400,
  });
  if (!convs.length) return [];
  const last = await prisma.message.groupBy({ by: ["conversationId"], where: { conversationId: { in: convs.map((c) => c.id) } }, _max: { createdAt: true } });
  const lastAt = new Map(last.map((l) => [l.conversationId, l._max.createdAt]));
  const kids = await prisma.child.findMany({ where: { id: { in: [...new Set(convs.map((c) => c.childId).filter((x): x is string => !!x))] } }, select: { id: true, name: true } });
  const names = new Map(kids.map((k) => [k.id, k.name]));
  return convs
    .map((c) => {
      const first = unseal(key, c.messages[0]?.content) ?? "";
      return {
        id: c.id, title: titleOf(first) || "…", childId: c.childId, childName: c.childId ? names.get(c.childId) ?? null : null,
        lastAt: (lastAt.get(c.id) ?? c.createdAt).toISOString(), count: c._count.messages, photo: first.includes(PHOTO_NOTE),
      };
    })
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt))
    .slice(0, take);
}

/** What the screen needs to redraw one stored answer. */
export function toHistorySage(stored: Message, question: string | undefined, key: Key): HistorySage {
  const open = (s: string | null) => unseal(key, s);
  const m = { ...stored, content: open(stored.content) ?? "", view: open(stored.view), triage: open(stored.triage), sources: open(stored.sources), texts: open(stored.texts) };
  const view = parse<{ texts?: Partial<Record<Lang, string>>; emergency?: Partial<Record<Lang, string>>; meta?: Record<string, unknown>; tookMs?: number; cited?: number[]; failedLangs?: Lang[] }>(m.view);
  if (view) {
    return { id: m.id, role: "assistant", createdAt: m.createdAt.toISOString(), question, texts: view.texts ?? {}, emergency: view.emergency ?? {}, meta: view.meta ?? null, tookMs: view.tookMs, cited: view.cited, failedLangs: view.failedLangs ?? [] };
  }
  // Saved before the history existed: rebuild from the old columns.
  const lang: Lang = isLang(m.lang) ? m.lang : "en";
  const triage = parse<{ level?: string; matched?: string[]; source?: string }>(m.triage);
  const src = parse<{ sources?: unknown[]; specialists?: unknown[] }>(m.sources);
  const texts = parse<Partial<Record<Lang, string>>>(m.texts) ?? { [lang]: m.content };
  const isEmergency = triage?.level === "emergency";
  return {
    id: m.id, role: "assistant", createdAt: m.createdAt.toISOString(), question, failedLangs: [],
    texts: isEmergency ? {} : texts,
    emergency: isEmergency ? { [lang]: m.content } : {},
    meta: {
      lang, langs: Object.keys(texts).filter(isLang).length ? Object.keys(texts).filter(isLang) : [lang],
      triage: { level: triage?.level ?? "none", matched: triage?.matched ?? [], source: triage?.source ?? "rules" },
      specialists: src?.specialists ?? [], specialty: null, specialtyLabel: null, sources: src?.sources ?? [], checklist: null,
    },
  };
}

/** One conversation, if it is this person's: its messages in order, and whether Sage is still answering. */
export async function getConversation(userId: string, id: string, key: Key) {
  const c = await prisma.conversation.findFirst({ where: { id, userId }, include: { messages: { orderBy: { createdAt: "asc" } } } });
  if (!c) return null;
  const messages: HistoryMsg[] = [];
  let lastQuestion: string | undefined;
  for (const m of c.messages) {
    if (m.role === "user") {
      const text = unseal(key, m.content) ?? "";
      lastQuestion = stripPhoto(text);
      messages.push({ id: m.id, role: "user", text: lastQuestion, photo: text.includes(PHOTO_NOTE), createdAt: m.createdAt.toISOString() });
    } else {
      messages.push(toHistorySage(m, lastQuestion, key));
    }
  }
  const last = c.messages[c.messages.length - 1];
  const answering = !!last && last.role === "user" && Date.now() - last.createdAt.getTime() < ANSWERING_MS;
  return { id: c.id, childId: c.childId, messages, answering };
}
