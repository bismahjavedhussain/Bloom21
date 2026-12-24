"use client";
import { useCallback, useEffect, useState } from "react";
import { Camera, LoaderCircle, Lock, MessageCircle, PanelLeftClose, SquarePen, Trash2 } from "lucide-react";
import { dayKey, fmtDate, fmtTime, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import type { ConversationSummary } from "@/lib/conversations";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { cx } from "@/components/ui/cx";

const G = S.sage;
const isUrdu = (s: string) => /[؀-ۿ]/.test(s);

/** The parent's conversations, fetched when `active` turns on and again whenever `version` changes. */
function useChats(active: boolean, version = 0) {
  const [list, setList] = useState<ConversationSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!active) return;
    let live = true;
    setFailed(false);
    fetch("/api/conversations")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => { if (live) setList(j.conversations); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [active, version]);
  const remove = useCallback(async (id: string) => {
    const r = await fetch(`/api/conversations/${id}`, { method: "DELETE" }).catch(() => null);
    if (r && (r.ok || r.status === 404)) { setList((l) => l?.filter((c) => c.id !== id) ?? l); return true; }
    setFailed(true);
    return false;
  }, []);
  return { list, failed, remove };
}

/** Conversations grouped by day (Today, Yesterday, then the date), each with open and delete. */
function ChatList({ list, failed, currentId, onOpen, onDelete, testPrefix = "", compact = false }: {
  list: ConversationSummary[] | null; failed: boolean; currentId: string | null;
  onOpen: (id: string) => void; onDelete: (id: string) => Promise<boolean>; testPrefix?: string; compact?: boolean;
}) {
  const tx = useTx();
  const langs = useLangs();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const today = dayKey(new Date()), yesterday = dayKey(Date.now() - 86400000);
  const groups: { key: string; label: Msg; items: ConversationSummary[] }[] = [];
  for (const c of list ?? []) {
    const k = dayKey(c.lastAt);
    let g = groups.find((x) => x.key === k);
    if (!g) {
      g = { key: k, label: k === today ? S.common.today : k === yesterday ? S.common.yesterday : fmtDate(c.lastAt, langs, { weekday: "short", day: "numeric", month: "short" }), items: [] };
      groups.push(g);
    }
    g.items.push(c);
  }
  return (
    <div className="space-y-4">
      {list === null && !failed && <p className="flex items-center gap-2 px-1 text-subhead text-ink-2" role="status"><LoaderCircle size={16} className="animate-spin" aria-hidden="true" /><T s={S.common.loading} /></p>}
      {failed && <p role="alert" className="rounded-2xl bg-alert-tint p-3 text-subhead text-alert-ink"><T s={G.chatOpenFailed} /></p>}
      {list?.length === 0 && <p className="rounded-2xl bg-grouped p-4 text-subhead text-ink-2" data-testid={`${testPrefix}no-chats`}><T s={G.noChats} variant="stack" /></p>}
      {groups.map((g) => (
        <section key={g.key} className="space-y-1.5">
          <h3 className="px-2 text-footnote font-semibold text-ink-2" suppressHydrationWarning><T s={g.label} /></h3>
          <ul className={cx(compact ? "space-y-0.5" : "card divide-y divide-line overflow-hidden p-0")}>
            {g.items.map((c) => {
              const on = c.id === currentId;
              return (
                <li key={c.id} data-testid={`${testPrefix}chat-item`} data-conversation-id={c.id} data-current={on || undefined}
                  className={cx(compact ? "group relative rounded-xl" : "", on && (compact ? "chip-on" : "bg-sky-tint/60"))}>
                  <div className="flex items-center gap-1 pe-1">
                    <button type="button" onClick={() => onOpen(c.id)} aria-label={`${tx(G.openChat)}: ${c.title}`} aria-current={on || undefined} data-testid={`${testPrefix}chat-open`}
                      className={cx("press flex min-w-0 flex-1 items-center gap-3 text-start", compact ? "min-h-12 rounded-xl px-2.5 py-2 hover:bg-grouped" : "min-h-14 px-4 py-2.5")}>
                      {!compact && <MessageCircle size={18} className="shrink-0 text-tint" aria-hidden="true" />}
                      <span className="min-w-0 flex-1">
                        {/* the whole title (lib/conversations.ts caps it at 80 characters), wrapped, never cut */}
                        <span dir="auto" className={cx("block font-medium leading-snug", compact && "text-subhead", isUrdu(c.title) && "font-urdu")}>
                          {c.photo && <Camera size={13} className="me-1 inline align-[-1px] text-ink-2" aria-hidden="true" />}{c.title}
                        </span>
                        <span className="block text-footnote text-ink-2" suppressHydrationWarning>
                          {c.childName && <>{c.childName} · </>}<span dir="ltr">{fmtTime(c.lastAt, langs)}</span>
                        </span>
                      </span>
                    </button>
                    <button type="button" onClick={() => setConfirming(confirming === c.id ? null : c.id)} aria-label={`${tx(G.deleteChat)}: ${c.title}`} data-testid={`${testPrefix}chat-delete`}
                      className={cx("press grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-raised", compact && "opacity-60 group-hover:opacity-100 focus-visible:opacity-100")}><Trash2 size={16} aria-hidden="true" /></button>
                  </div>
                  {confirming === c.id && (
                    <div className="mx-2 mb-2 space-y-2 rounded-2xl bg-alert-tint p-3" role="alertdialog" aria-label={tx(G.deleteChat)}>
                      <p className="text-subhead font-medium text-alert-ink"><T s={G.deleteChatConfirm} /></p>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="danger" size="sm" disabled={busy} icon={<Trash2 size={15} aria-hidden="true" />} data-testid={`${testPrefix}chat-delete-confirm`}
                          onClick={async () => { setBusy(true); try { if (await onDelete(c.id)) setConfirming(null); } finally { setBusy(false); } }}>
                          <T s={S.common.delete} />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}><T s={S.common.cancel} /></Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Phones and tablets: the history as a sheet, like a chat app's. */
export function ChatHistory({ open, onClose, currentId, onOpen, onDeleted }: {
  open: boolean; onClose: () => void; currentId: string | null; onOpen: (id: string) => void; onDeleted: (id: string) => void;
}) {
  const tx = useTx();
  const { list, failed, remove } = useChats(open);
  return (
    <Sheet open={open} onClose={onClose} title={<T s={G.chatsTitle} />} closeLabel={tx(S.common.close)}>
      <div className="space-y-4" data-testid="chat-history">
        <ChatList list={list} failed={failed} currentId={currentId} onOpen={onOpen}
          onDelete={async (id) => { const ok = await remove(id); if (ok) onDeleted(id); return ok; }} />
        <p className="flex items-center gap-1.5 px-1 text-footnote text-ink-2"><Lock size={13} aria-hidden="true" /><T s={G.chatsPrivate} /></p>
      </div>
    </Sheet>
  );
}

/**
 * Wide screens (1160px and up): the history as a panel of its own (user, 2026-12-11: "a proper panel of its own on the
 * screen when the sage tab is opened, on the left"): a column between the side menu and the conversation, which makes
 * room for it (#sage-page data-chats, globals.css). Mirrored in right-to-left.
 */
export function ChatHistoryPanel({ currentId, version, onOpen, onNew, onDeleted, onCollapse }: {
  currentId: string | null; version: number; onOpen: (id: string) => void; onNew: () => void; onDeleted: (id: string) => void; onCollapse: () => void;
}) {
  const tx = useTx();
  const { list, failed, remove } = useChats(true, version);
  return (
    <aside className="fixed inset-y-0 z-20 flex flex-col overflow-hidden border-e border-line [animation:fade-in_.25s_var(--ease-out)]"
      style={{ insetInlineStart: "var(--side-w)", width: "var(--chats-w)", background: "color-mix(in srgb, var(--outer) 26%, var(--bg))" }} aria-label={tx(G.chatsTitle)} data-testid="chat-panel">
      <div className="flex items-center gap-2 px-4 pb-3 pt-5">
        <h2 className="min-w-0 flex-1 text-title-3"><T s={G.chats} /></h2>
        <button type="button" onClick={onCollapse} aria-label={tx(S.common.close)} data-testid="chat-panel-close"
          className="press grid h-9 w-9 place-items-center rounded-full text-ink-2 hover:bg-grouped"><PanelLeftClose size={19} className="rtl:-scale-x-100" aria-hidden="true" /></button>
      </div>
      <div className="px-3 pb-3">
        <Button variant="primary" full onClick={onNew} icon={<SquarePen size={17} aria-hidden="true" />} data-testid="chat-panel-new"><T s={G.newChat} /></Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        <ChatList list={list} failed={failed} currentId={currentId} onOpen={onOpen} testPrefix="panel-" compact
          onDelete={async (id) => { const ok = await remove(id); if (ok) onDeleted(id); return ok; }} />
      </div>
      <p className="flex items-center gap-1.5 border-t border-line px-4 py-3 text-footnote text-ink-2"><Lock size={13} aria-hidden="true" /><T s={G.chatsPrivate} /></p>
    </aside>
  );
}
