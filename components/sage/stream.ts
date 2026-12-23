"use client";
import type { Lang } from "@/lib/i18n";
import type { Meta } from "./types";

/** What one answer stream can say (the NDJSON events of /api/chat). */
export interface StreamHandlers {
  /** left: how many of today's questions remain after this one (families, when there is a daily limit). */
  onConversation?: (id: string, left?: number) => void;
  onMeta?: (meta: Meta) => void;
  onEmergency?: (lang: Lang, text: string) => void;
  onToken?: (text: string) => void;
  onLangDone?: (lang: Lang, ok: boolean, text?: string) => void;
  onDone?: (ev: { tookMs?: number; texts?: Partial<Record<Lang, string>>; cited?: number[] }) => void;
  onError?: () => void;
}

export interface AskBody {
  message: string; image?: string | null; conversationId: string | null; childId: string | null; voice: boolean; langs: Lang[];
  /** The screen the Sage helper was opened from (lib/agent/appHelp.ts). */
  page?: string | null;
  /** The "right now" moment the parent picked on Sage's welcome (lib/agent/moments.ts). */
  moment?: string | null;
  /** Urdu families: also give the answer in English, under the Urdu ("Translate to English" in Sage). */
  translateEn?: boolean;
}

/** Ask Sage and read the answer as it streams. Throws on a network failure (check isNetworkError) or a bad status. */
export async function streamAnswer(body: AskBody, h: StreamHandlers): Promise<void> {
  const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  // Sage answers signed-in accounts only. A 401 means this phone's sign-in has ended (signed out in another tab, or
  // the account deleted on another phone): asking again would fail the same way, so open sign-in, which comes back here.
  if (res.status === 401) window.location.assign(`/join?next=${encodeURIComponent(window.location.pathname)}`);
  if (!res.ok || !res.body) throw new Error(`Server error ${res.status}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      if (!line.trim()) continue;
      const ev = JSON.parse(line);
      if (ev.type === "conversation") h.onConversation?.(ev.conversationId, typeof ev.left === "number" ? ev.left : undefined);
      else if (ev.type === "meta") h.onMeta?.(ev as Meta);
      else if (ev.type === "emergency") h.onEmergency?.(ev.lang, ev.text);
      else if (ev.type === "token") h.onToken?.(ev.text);
      else if (ev.type === "lang_done") h.onLangDone?.(ev.lang, !!ev.ok, ev.text);
      else if (ev.type === "done") h.onDone?.(ev);
      else if (ev.type === "error") h.onError?.();
    }
  }
}
