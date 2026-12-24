"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Flag, Languages, LoaderCircle, Phone, ShieldAlert, ShieldCheck, Speech, Square, UserX, Volume2 } from "lucide-react";
import { dayKey, fmt, fmtDate, fmtTime, isolateNumbers, same, type Lang, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { detectLang } from "@/lib/agent/lang";
import { initials } from "@/lib/names";
import type { PublicPost } from "@/lib/community";
import { tagMsg } from "@/lib/community-tag";
import { LangColumns, T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { KEYS } from "@/components/storage";
import { cx } from "@/components/ui/cx";
import { useBottomBar } from "@/components/ui/useBottomBar";
import { createRecognizer, speak } from "@/components/voice";
import { VoicePlayer, VoiceRecorder, type SendResult, type VoiceRecording } from "@/components/VoiceNote";
import { CommunityRules } from "./CommunityRules";

const C = S.community;
type Post = PublicPost;
type Translation = { state: "loading" | "shown" | "hidden" | "failed"; texts: Partial<Record<Lang, string>> };

const isUrdu = (s: string) => /[؀-ۿ]/.test(s);
const RUN_GAP_MS = 10 * 60_000; // messages from one person within 10 minutes form one run (one name, one avatar)
const IDLE_MS = 20 * 60_000; // live updates pause after 20 minutes without a touch, a key or a scroll

/** Server error codes → what the parent reads. */
const ERRORS: Record<string, Msg> = {
  signin: C.signInAgain, too_long: C.errTooLong, too_many: C.errTooMany, no_audio: C.errRecording, empty_audio: C.errRecording,
  bad_audio: C.errRecording, bad_length: C.errRecording, no_group: C.errNoGroup, not_found: C.errNotFound, own: C.errOwn, empty: C.couldNotPost,
  rules: C.rulesToPost,
};
const errorMsg = (j: { code?: string } | null, fallback: Msg) => (j?.code && ERRORS[j.code]) || fallback;

/** Merge messages by id and keep them in time order. Every source (history, live stream, own sends) goes through this. */
function mergePosts(current: Post[], incoming: Post[]): Post[] {
  const byId = new Map(current.map((p) => [p.id, p]));
  for (const p of incoming) byId.set(p.id, p);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function DayLabel({ iso }: { iso: string }) {
  const langs = useLangs();
  const d = dayKey(iso), today = dayKey(new Date());
  if (d === today) return <T s={S.common.today} />;
  if (d === dayKey(Date.now() - 86_400_000)) return <T s={S.common.yesterday} />;
  const sameYear = d.slice(0, 4) === today.slice(0, 4);
  return <T s={fmtDate(iso, langs, { weekday: "short", day: "numeric", month: "short", year: sameYear ? undefined : "numeric" })} />;
}

function Avatar({ name }: { name: string }) {
  return <span aria-hidden="true" className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sun-tint text-caption font-bold text-ink">{initials(name)}</span>;
}

/** Bloom 21's note under a post: blue like Sage (it is the app speaking), coral with a call button for an emergency. */
function SafetyNote({ note, flagged }: { note: NonNullable<Post["note"]>; flagged: boolean }) {
  const emergency = note.code === "emergency";
  return (
    <div data-testid="safety-note" role={emergency ? "alert" : undefined}
      className={cx("mt-1.5 w-full rounded-2xl p-3 text-subhead", emergency ? "bg-alert-tint text-alert-ink" : flagged ? "bg-warn-tint text-ink" : "bg-sky-tint text-ink")}>
      <div className="mb-1 flex items-center gap-1.5 text-footnote font-semibold">
        {emergency || flagged ? <ShieldAlert size={15} aria-hidden="true" /> : <ShieldCheck size={15} aria-hidden="true" />}
        <T s={C.safetyNote} />
      </div>
      <T s={note} variant="block" />
      {emergency && (
        <a href="tel:1122" className="press mt-2 inline-flex min-h-11 items-center gap-2.5 rounded-2xl bg-alert px-4 py-2 font-semibold text-on-alert">
          <Phone size={18} className="shrink-0" aria-hidden="true" /><T s={S.common.call1122} variant="stack" />
        </a>
      )}
    </div>
  );
}

/** Small action under a bubble. It looks compact, and an invisible margin makes the tap area 44px. */
const actionCls = "press relative inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 font-medium text-ink-2 after:absolute after:-inset-1 after:content-[''] hover:bg-grouped hover:text-ink";

/** `me.rules`: this member has agreed to the community rules (needed before a first post; CommunityRules.tsx). */
export default function GroupChat({ groupId, initial, me }: { groupId: string; initial: Post[]; me: { id: string; name: string | null; rules: boolean } | null }) {
  const langs = useLangs();
  const bottomBar = useRef<HTMLDivElement>(null);
  useBottomBar(bottomBar); // the Sage helper sits above this bar
  const tx = useTx();
  const [posts, setPosts] = useState<Post[]>(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Msg | null>(null);
  const [listening, setListening] = useState(false);
  const [tr, setTr] = useState<Record<string, Translation>>({});
  const [live, setLive] = useState(false); // the live stream is open (data-live, for the tests)
  // Members blocked on this screen (lib/blocks.ts): the server leaves them out of what it sends from then on, and
  // this hides what the screen already has.
  const [blocked, setBlocked] = useState<string[]>([]);
  const [rulesOk, setRulesOk] = useState(!!me?.rules);
  const [rulesOpen, setRulesOpen] = useState(false);
  /** The server asked for the rules first (agreed on another phone and then withdrawn, or an old screen). */
  const needRules = (j: { code?: string } | null) => { if (j?.code !== "rules") return false; setRulesOk(false); setRulesOpen(true); return true; };
  const endRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const postsRef = useRef<Post[]>(initial);
  const firstScroll = useRef(true);
  useEffect(() => { postsRef.current = posts; }, [posts]);

  // If the page re-renders with fresh history (refresh, navigation), MERGE it instead of ignoring it.
  // Otherwise a message that arrived during the refresh falls into the gap and is never shown.
  useEffect(() => { setPosts((xs) => mergePosts(xs, initial)); }, [initial]);

  useEffect(() => {
    // The live stream runs only while someone is looking: hidden (another tab or app, a locked phone) or untouched
    // for IDLE_MS, the screen closes it, so a chat left open can't keep the server and the database awake all day
    // (the free database has about 400 hours a month). Back on the screen, it reopens and asks for everything after
    // the newest message this screen already has, so nothing is missed.
    let es: EventSource | null = null;
    let idle: ReturnType<typeof setTimeout> | null = null;
    const open = () => {
      if (es) return;
      const newest = mergePosts(postsRef.current, initial).at(-1)?.createdAt;
      const after = newest || new Date().toISOString();
      es = new EventSource(`/api/community/${groupId}/stream?after=${encodeURIComponent(after)}`);
      es.onmessage = (e) => {
        const p: Post = JSON.parse(e.data);
        setPosts((xs) => mergePosts(xs, [p]));
      };
      setLive(true);
    };
    const close = () => { es?.close(); es = null; setLive(false); };
    const active = () => {
      if (idle) clearTimeout(idle);
      idle = setTimeout(close, IDLE_MS);
      if (document.visibilityState === "visible") open();
    };
    const onVisibility = () => (document.visibilityState === "visible" ? active() : close());
    const acts = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    active();
    document.addEventListener("visibilitychange", onVisibility);
    for (const a of acts) window.addEventListener(a, active, { passive: true, capture: true });
    return () => {
      close();
      if (idle) clearTimeout(idle);
      document.removeEventListener("visibilitychange", onVisibility);
      for (const a of acts) window.removeEventListener(a, active, { capture: true });
    };
  }, [groupId, initial]);

  useEffect(() => {
    const toEnd = (behavior: ScrollBehavior) => endRef.current?.scrollIntoView({ behavior, block: "end" });
    if (firstScroll.current) {
      firstScroll.current = false;
      toEnd("auto");
      // The Nastaliq font arrives later and makes Urdu messages taller; scroll again once fonts are in.
      document.fonts?.ready.then(() => toEnd("auto")).catch(() => {});
      return;
    }
    toEnd("smooth");
  }, [posts.length]);

  // Remember the newest message seen in this group (for the unread badge on the group list).
  useEffect(() => {
    const newest = posts.at(-1)?.createdAt;
    if (newest) { try { localStorage.setItem(KEYS.seen(groupId), newest); } catch { /* storage unavailable */ } }
  }, [posts, groupId]);

  useEffect(() => { // grow the text box with the message, up to about five lines
    const a = areaRef.current; if (!a) return;
    a.style.height = "auto"; a.style.height = `${Math.min(a.scrollHeight, 150)}px`;
  }, [text]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true); setNotice(null);
    try {
      const res = await fetch(`/api/community/${groupId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: text }) });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j) { if (needRules(j)) return; return setNotice(errorMsg(j, C.couldNotPost)); }
      setText("");
      if (j.moderation.status === "hidden") setNotice(C.hiddenNotice);
      else if (j.moderation.status === "flagged") setNotice(C.flaggedNotice);
      if (j.moderation.status !== "hidden") setPosts((xs) => mergePosts(xs, [j.post]));
    } catch {
      setNotice(navigator.onLine === false ? C.offlinePost : C.errServer);
    } finally {
      setBusy(false);
    }
  }

  async function sendVoice(r: VoiceRecording): Promise<SendResult> {
    setNotice(null);
    const ext = r.blob.type.includes("ogg") ? "ogg" : r.blob.type.includes("mp4") ? "m4a" : "webm";
    const fd = new FormData();
    fd.append("audio", r.blob, `voice.${ext}`);
    fd.append("durationSec", r.durationSec.toFixed(1));
    fd.append("transcript", r.transcript);
    try {
      const res = await fetch(`/api/community/${groupId}/voice`, { method: "POST", body: fd });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j) {
        if (needRules(j)) return "failed"; // the composer gives way to the rules sheet
        setNotice(res.status >= 500 ? C.serverVoice : errorMsg(j, C.couldNotPost));
        return res.status >= 500 ? "failed" : "rejected";
      }
      if (j.moderation.status === "hidden") { setNotice(C.voiceHidden); return "rejected"; }
      if (j.moderation.status === "flagged") setNotice(C.voiceFlagged);
      if (j.post) setPosts((xs) => mergePosts(xs, [j.post]));
      return "sent";
    } catch {
      setNotice(navigator.onLine === false ? C.offlineVoice : C.serverVoice);
      return "failed";
    }
  }

  async function report(id: string) {
    if (!window.confirm(tx(C.reportConfirm, "\n\n"))) return;
    try {
      const res = await fetch(`/api/community/${groupId}/report`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId: id }) });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j) return setNotice(errorMsg(j, C.couldNotPost));
      if (j.post) setPosts((xs) => mergePosts(xs, [j.post]));
      setNotice(C.reportThanks);
    } catch {
      setNotice(C.errServer);
    }
  }

  async function block(p: Post) {
    if (!p.userId) return;
    const name = same(p.authorName);
    if (!window.confirm(tx(fmt(C.blockConfirm, { name }), "\n\n"))) return;
    try {
      const res = await fetch("/api/blocks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: p.userId }) });
      if (!res.ok) return setNotice(res.status === 401 ? C.signInAgain : C.blockFailed);
      const id = p.userId;
      setBlocked((b) => [...b, id]);
      setNotice(fmt(C.blockDone, { name }));
    } catch {
      setNotice(C.errServer);
    }
  }

  async function translate(p: Post) {
    const cur = tr[p.id];
    if (cur?.state === "loading") return;
    if (cur?.state === "shown") return setTr((t) => ({ ...t, [p.id]: { ...cur, state: "hidden" } }));
    if (cur?.state === "hidden") return setTr((t) => ({ ...t, [p.id]: { ...cur, state: "shown" } }));
    setTr((t) => ({ ...t, [p.id]: { state: "loading", texts: {} } }));
    try {
      const res = await fetch(`/api/community/${groupId}/translate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId: p.id, to: langs }) });
      const j = await res.json().catch(() => null);
      const texts: Partial<Record<Lang, string>> = j?.translations || {};
      if (res.status === 429) setNotice(C.errTranslateLimit);
      setTr((t) => ({ ...t, [p.id]: { state: Object.keys(texts).length ? "shown" : "failed", texts } }));
    } catch {
      setTr((t) => ({ ...t, [p.id]: { state: "failed", texts: {} } }));
    }
  }

  const recRef = useRef<ReturnType<typeof createRecognizer>>(null);
  function dictate() {
    if (listening) { try { recRef.current?.stop(); } catch { /* stopped */ } return; }
    const r = createRecognizer(langs[0] === "en" ? "en" : "ur"); if (!r) return;
    recRef.current = r;
    const before = text ? `${text.trimEnd()} ` : "";
    r.onresult = (e) => { let t = ""; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; setText(before + t); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    setListening(true);
    try { r.start(); } catch { setListening(false); }
  }

  const shownPosts = blocked.length ? posts.filter((p) => !p.userId || !blocked.includes(p.userId)) : posts;

  /** Offer Translate when the message is in a language the family didn't choose, or they read several. */
  const canTranslate = (p: Post) => !!p.content && !p.isBot && (langs.length > 1 || detectLang(p.content) !== langs[0]);

  return (
    <div className="flex min-h-[calc(100dvh-16rem)] flex-col lg:min-h-[calc(100dvh-11rem)]" data-testid="community-chat" data-live={live ? "on" : "off"}>
      <div className="flex-1 pb-4" aria-live="polite" aria-relevant="additions">
        {shownPosts.length === 0 && (
          <div className="card mt-2 p-5 text-center text-ink-2" data-testid="community-empty"><T s={C.empty} variant="stack" /></div>
        )}
        {shownPosts.map((p, i) => {
          const mine = !!me && p.userId === me.id;
          const prev = shownPosts[i - 1];
          const newDay = !prev || dayKey(prev.createdAt) !== dayKey(p.createdAt);
          const startsRun = newDay || prev.userId !== p.userId || prev.authorName !== p.authorName
            || new Date(p.createdAt).getTime() - new Date(prev.createdAt).getTime() > RUN_GAP_MS;
          const t = tr[p.id];
          const shown = t?.state === "shown" ? langs.filter((l) => t.texts[l]) : [];
          const urdu = isUrdu(p.content);
          return (
            <div key={p.id} className={startsRun ? "mt-4" : "mt-1"}>
              {newDay && (
                <div className="mb-4 text-center">
                  <span suppressHydrationWarning className="inline-block rounded-full bg-grouped px-3 py-1 text-footnote font-semibold text-ink-2"><DayLabel iso={p.createdAt} /></span>
                </div>
              )}
              <div data-post-id={p.id} data-mine={mine ? "true" : undefined} className={cx("flex items-start gap-2", mine ? "justify-end" : "justify-start")}>
                {!mine && (startsRun ? <Avatar name={p.authorName} /> : <span className="w-8 shrink-0" aria-hidden="true" />)}
                <div className={cx("flex min-w-0 max-w-[85%] flex-col", mine ? "items-end" : "items-start")}>
                  {startsRun && (
                    // The name and, like WhatsApp, the member's tag (lib/community-tag.ts): "Mother · Boy, 7 years"
                    <div className={cx("mb-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 px-3 text-footnote font-semibold text-ink-2", mine && "justify-end")} data-testid="post-author">
                      <span>{mine ? <T s={S.common.you} /> : p.authorName}</span>
                      {!mine && p.tag && (
                        <span className="rounded-full bg-sage-tint px-2 py-px text-caption font-semibold text-sage-ink" data-testid="post-tag">
                          <T s={tagMsg(p.tag)} />
                        </span>
                      )}
                    </div>
                  )}
                  <div data-testid="bubble" className={cx("min-w-0 max-w-full rounded-[20px] px-3.5 py-2",
                    mine ? "rounded-ee-md bg-sun text-on-sun" : "rounded-es-md border border-line bg-surface text-ink",
                    !startsRun && (mine ? "rounded-se-md" : "rounded-ss-md"))}>
                    {p.voice ? (
                      <>
                        <VoicePlayer src={`/api/community/${groupId}/voice/${p.voice.id}`} durationSec={p.voice.durationSec} locked={!me} tone={mine ? "sun" : "plain"} />
                        {p.voice.transcribed && p.content ? (
                          <div className="mt-1 text-subhead">
                            <span className={cx("block text-caption font-semibold", mine ? "text-on-sun" : "text-ink-2")}><T s={C.transcript} /></span>
                            <span dir="auto" className={cx("whitespace-pre-wrap", urdu && "font-urdu")}>{p.content}</span>
                          </div>
                        ) : (
                          <div className={cx("mt-1 flex items-start gap-1 text-caption", mine ? "text-on-sun" : "text-ink-2")} data-testid="not-checked">
                            <ShieldAlert size={13} className="mt-0.5 shrink-0" aria-hidden="true" /><T s={C.notChecked} variant="stack" />
                          </div>
                        )}
                      </>
                    ) : (
                      <div dir="auto" className={cx("whitespace-pre-wrap break-words", urdu && "font-urdu")} data-testid="post-text">{isolateNumbers(p.content)}</div>
                    )}
                    {shown.length > 0 && (
                      <div className="mt-2 border-t border-line pt-2" data-testid="post-translation">
                        <div className="mb-1 flex items-center gap-1 text-caption font-semibold text-ink-2">
                          <Languages size={12} aria-hidden="true" /><T s={C.aiTranslation} />
                        </div>
                        <LangColumns tags={shown.length > 1} items={shown.map((l) => ({ lang: l, node: <p className="whitespace-pre-wrap break-words">{isolateNumbers(t!.texts[l] ?? "")}</p> }))} />
                      </div>
                    )}
                    {t?.state === "failed" && <div className="mt-2 border-t border-line pt-2 text-caption text-ink-2" role="status"><T s={C.translateFailed} /></div>}
                    <div className={cx("mt-0.5 text-end text-caption tabular-nums", mine ? "text-on-sun" : "text-ink-2")}><span dir="ltr" suppressHydrationWarning>{fmtTime(p.createdAt, langs)}</span></div>
                  </div>
                  {p.note && <SafetyNote note={p.note} flagged={p.status === "flagged"} />}
                  {!mine && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-footnote">
                      {!p.voice && p.content && (
                        <button type="button" onClick={() => speak(p.content, urdu ? "ur" : detectLang(p.content) === "en" ? "en" : "roman")} className={actionCls} aria-label={tx(C.listen)} title={tx(C.listen)}>
                          <Volume2 size={17} aria-hidden="true" />
                        </button>
                      )}
                      {canTranslate(p) && (
                        <button type="button" onClick={() => translate(p)} className={actionCls} data-testid="translate" aria-pressed={t?.state === "shown"} disabled={t?.state === "loading"}>
                          {t?.state === "loading" ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <Languages size={15} aria-hidden="true" />}
                          <T s={t?.state === "loading" ? C.translatingPost : t?.state === "shown" ? C.showOriginal : C.translate} />
                        </button>
                      )}
                      {me && !p.isBot && p.status !== "flagged" && (
                        <button type="button" onClick={() => report(p.id)} className={cx(actionCls, "hover:text-alert-ink")} aria-label={tx(C.reportThis)} title={tx(C.reportThis)}>
                          <Flag size={16} aria-hidden="true" />
                        </button>
                      )}
                      {me && !p.isBot && p.userId && (
                        <button type="button" onClick={() => block(p)} className={cx(actionCls, "hover:text-alert-ink")} data-testid="block-member"
                          aria-label={tx(fmt(C.blockThis, { name: same(p.authorName) }))} title={tx(fmt(C.blockThis, { name: same(p.authorName) }))}>
                          <UserX size={16} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} className="h-px scroll-mb-[calc(var(--tabbar-h,0px)+8rem)]" />
      </div>

      {/* Composer: just above the tab bar on phones, on an opaque band so the conversation never shows through */}
      <div ref={bottomBar} className="sticky z-20 -mx-4 bg-gradient-to-t from-bg from-70% to-transparent px-4 pb-2 pt-4" style={{ bottom: "var(--tabbar-h, 0px)" }}>
        {notice && <div className="mb-2 rounded-2xl bg-warn-tint p-3 text-subhead text-ink" role="status" data-testid="community-notice"><T s={notice} variant="stack" /></div>}
        {me && !rulesOk ? (
          <CommunityRules open={rulesOpen} onOpen={() => setRulesOpen(true)} onClose={() => setRulesOpen(false)}
            onAgreed={() => { setRulesOk(true); setRulesOpen(false); setNotice(null); setTimeout(() => areaRef.current?.focus(), 50); }} />
        ) : me ? (
          <VoiceRecorder onRecorded={sendVoice} onNotice={setNotice} renderIdle={(recordButton) => (
            <form onSubmit={send} className="material flex items-end gap-1.5 rounded-[26px] border border-line p-1.5 shadow-[var(--shadow-card)]">
              <button type="button" onClick={dictate} aria-label={tx(C.dictate)} aria-pressed={listening} title={tx(C.dictate)} data-testid="dictate"
                className={cx("press grid h-11 w-11 shrink-0 place-items-center rounded-full", listening ? "listening bg-alert text-on-alert" : "text-ink-2 hover:bg-grouped")}>
                {listening ? <Square size={18} aria-hidden="true" /> : <Speech size={22} aria-hidden="true" />}
              </button>
              <textarea ref={areaRef} value={text} onChange={(e) => setText(e.target.value)} rows={1} data-testid="community-input"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
                dir={isUrdu(text) ? "rtl" : "auto"} aria-label={tx(C.placeholder)} placeholder={tx(C.placeholder, " / ")}
                className={cx("min-h-11 flex-1 resize-none bg-transparent px-1 py-2.5 leading-snug text-ink outline-none placeholder:text-ink-2/80", isUrdu(text) && "font-urdu")} />
              {text.trim() ? (
                <button type="submit" disabled={busy} aria-label={tx(S.common.send)} data-testid="community-send"
                  className="press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sun text-on-sun disabled:opacity-40">
                  {busy ? <LoaderCircle size={20} className="animate-spin" aria-hidden="true" /> : <ArrowUp size={22} strokeWidth={2.2} aria-hidden="true" />}
                </button>
              ) : recordButton}
            </form>
          )} />
        ) : (
          <a href={`/join?next=${encodeURIComponent(`/community/${groupId}`)}`} className="card press block p-4 text-center font-semibold text-tint"><T s={C.signInToJoin} /></a>
        )}
      </div>
    </div>
  );
}
