"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUp, Maximize2, Mic, Sparkles, X } from "lucide-react";
import { fmt, type Lang, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import type { AppPage } from "@/lib/agent/appHelp";
// The danger-sign rules are plain code, so an emergency is recognised here too, even offline.
import { triageRules, emergencyMessage, doctorBriefing } from "@/lib/agent/triage";
import { isParentCrisis, parentSupportFollowUp, parentSupportMessage } from "@/lib/agent/parentSupport";
import { speakBack } from "@/components/settings/prefs";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { SageMark } from "@/components/ui/Brand";
import { cx } from "@/components/ui/cx";
import { DESKTOP, useMediaQuery } from "@/components/ui/useMedia";
import { shownPath } from "@/components/shell/nav";
import { enqueueSpeech, speak, stopSpeaking } from "@/components/voice";
import { useVoiceInput } from "@/components/useVoiceInput";
import { isNetworkError, isOffline, newId } from "@/components/outbox";
import { KEYS } from "@/components/storage";
import { AnswerCard } from "./AnswerCard";
import { MicButton, MicStatus } from "./MicControls";
import { useQuestionsLeft } from "./QuestionsLeft";
import { streamAnswer } from "./stream";
import type { ChatMsg, SageMsg } from "./types";

const H = S.helper, G = S.sage;
const isUrdu = (s: string) => /[؀-ۿ]/.test(s);
const fromEntries = (langs: Lang[], f: (l: Lang) => string) => Object.fromEntries(langs.map((l) => [l, f(l)])) as Partial<Record<Lang, string>>;

/** Which screen this is, for the helper. null = no helper here (Sage itself, emergency, the breathing check, the heart watch, staff pages). */
function pageOf(raw: string): AppPage | null {
  const path = shownPath(raw); // "/" and "/assistant" are Sage
  if (/^\/(sage|emergency|breathing|admin|voice-check|welcome|join)(\/|$)/.test(path) || /^\/child\/[^/]+\/heart(\/|$)/.test(path)) return null;
  if (path.startsWith("/community/")) return "community-group";
  if (path.startsWith("/community")) return "community";
  if (path === "/child/new") return "child-new";
  if (path.startsWith("/child/")) return "child-profile";
  if (path.startsWith("/child")) return "child";
  if (path.startsWith("/doctors")) return "doctors";
  if (path.startsWith("/settings")) return "settings";
  return "other";
}
const PAGE: Record<AppPage, { name: Msg; q: Msg[] }> = {
  doctors: { name: H.pageDoctors, q: [H.qDoctors1, H.qDoctors2, H.qDoctors3] },
  child: { name: H.pageChild, q: [H.qChild1, H.qChild2, H.qChild3] },
  "child-new": { name: H.pageChildNew, q: [H.qChildNew1, H.qChildNew2, H.qChildNew3] },
  "child-profile": { name: H.pageChildProfile, q: [H.qProfile1, H.qProfile2, H.qProfile3] },
  community: { name: H.pageCommunity, q: [H.qCommunity1, H.qCommunity2, H.qCommunity3] },
  "community-group": { name: H.pageGroup, q: [H.qGroup1, H.qGroup2, H.qGroup3] },
  settings: { name: H.pageSettings, q: [H.qSettings1, H.qSettings2, H.qSettings3] },
  other: { name: H.pageOther, q: [H.qOther1, H.qOther2, H.qOther3] },
};
const TIP_SHOW_MS = 1200, TIP_STAY_MS = 9000;

/**
 * The Sage helper (user, 2026-12-11): on every screen but Sage, the Sage orb sits in the bottom corner with a thought
 * bubble, "Have a question? Ask Sage now!", and opens a small chat about that screen. Same answers, same safety
 * rules (danger signs first, fixed emergency text), and its conversations appear in Sage's chats.
 */
export function SageHelper() {
  const path = usePathname();
  const page = pageOf(path);
  const tx = useTx();
  const [open, setOpen] = useState(false);
  const [tip, setTip] = useState(false);
  const [hover, setHover] = useState(false);
  const orbRef = useRef<HTMLButtonElement>(null);

  // The bubble appears when a screen first opens (once per screen per visit), then floats away after 9 s.
  useEffect(() => {
    setTip(false);
    if (!page) return;
    const key = `b21_helper_tip_${page}`;
    let seen = false;
    try { seen = sessionStorage.getItem(key) === "1"; } catch { /* storage blocked */ }
    if (seen) return;
    const a = setTimeout(() => { setTip(true); try { sessionStorage.setItem(key, "1"); } catch { /* ignore */ } }, TIP_SHOW_MS);
    const b = setTimeout(() => setTip(false), TIP_SHOW_MS + TIP_STAY_MS);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [page]);
  useEffect(() => { if (!page) setOpen(false); }, [page]);

  if (!page) return null;
  const childId = page === "child-profile" ? path.split("/")[2] || null : null;
  const showTip = (tip || hover) && !open;
  // Above the tab bar and above a bottom composer or action bar (they publish --bottom-bar-h), mirrored in RTL.
  const bottom = "calc(var(--tabbar-h, 0px) + var(--bottom-bar-h, 0px) + 1rem)";
  return (
    <>
      {!open && (
        // A fixed layer over the frame, so the orb sits at its corner on every screen size (it lets clicks through).
        <div className="frame-x pointer-events-none fixed inset-y-0 z-40">
        <div className="pointer-events-auto absolute end-4 flex flex-col items-end transition-[bottom] duration-200 ease-out motion-reduce:transition-none" style={{ bottom }} data-testid="sage-helper"
          onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
          {showTip && (
            <div className="helper-tip thought-in relative mb-3 me-1" data-testid="helper-bubble">
              <div className="float-shadow flex max-w-[16rem] items-start gap-2 rounded-[22px] border border-line bg-surface px-3.5 py-2.5 text-subhead font-bold">
                <Sparkles size={16} className="mt-0.5 shrink-0 text-sage-ink" aria-hidden="true" />
                <button type="button" onClick={() => setOpen(true)} className="min-w-0 flex-1 text-start"><T s={H.bubble} variant="stack" /></button>
                <button type="button" onClick={(e) => { e.stopPropagation(); setTip(false); setHover(false); }} aria-label={tx(H.hideTip)} data-testid="helper-bubble-close"
                  className="press -me-1 -mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-grouped"><X size={14} aria-hidden="true" /></button>
              </div>
              {/* the thought trail: two small circles drifting down to the orb */}
              <span aria-hidden="true" className="float-shadow absolute -bottom-2.5 end-7 h-3 w-3 rounded-full border border-line bg-surface" />
              <span aria-hidden="true" className="float-shadow absolute -bottom-[1.15rem] end-4 h-2 w-2 rounded-full border border-line bg-surface" />
            </div>
          )}
          <button ref={orbRef} type="button" onClick={() => setOpen(true)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}
            aria-label={tx(H.open)} aria-expanded={open} aria-haspopup="dialog" data-testid="helper-orb"
            className="orb press grid h-14 w-14 place-items-center rounded-full border-2 border-surface">
            <SageMark size={46} badge={false} />
          </button>
        </div>
        </div>
      )}
      {open && <MiniChat page={page} childId={childId} onClose={() => { setOpen(false); requestAnimationFrame(() => orbRef.current?.focus()); }} />}
    </>
  );
}

/** The small chat: a bottom sheet on phones and tablets, a small window in the corner on a PC (the page stays usable). */
function MiniChat({ page, childId, onClose }: { page: AppPage; childId: string | null; onClose: () => void }) {
  const langs = useLangs();
  const tx = useTx();
  const router = useRouter();
  const primary = langs[0];
  const wide = useMediaQuery(DESKTOP, true);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const { note: leftNote, setLeft } = useQuestionsLeft();
  const [micLang, setMicLang] = useState<"ur" | "en">(primary === "en" ? "en" : "ur");
  const endRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const speakLang: Lang = micLang === "ur" ? (langs.includes("ur") ? "ur" : langs.includes("roman") ? "roman" : primary) : langs.includes("en") ? "en" : primary;
  const voice = useVoiceInput({ lang: micLang, onText: setInput, onFinal: (t) => { void send(t, true); } });
  const info = PAGE[page];

  // The latest onClose, so the helper re-rendering (its bubble timer) doesn't re-run this: that moved the focus
  // back to the box and stopped an answer being read aloud.
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    const t = setTimeout(() => areaRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); window.removeEventListener("keydown", onKey); stopSpeaking(); };
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  const update = (aid: string, fn: (m: SageMsg) => SageMsg) => setMsgs((all) => all.map((m) => (m.id === aid && m.role === "assistant" ? fn(m) : m)));
  /** No internet: danger signs and a parent in crisis are still recognised here (fixed text); anything else waits. */
  function answerOffline(q: string, aid: string) {
    const tri = triageRules(q, null);
    if (isParentCrisis(q) && tri.level !== "emergency") {
      update(aid, (m) => ({ ...m, pending: false, emergency: fromEntries(langs, (l) => parentSupportMessage(l, false)), texts: fromEntries(langs, (l) => parentSupportFollowUp(l)) }));
      return;
    }
    if (tri.level === "emergency") {
      update(aid, (m) => ({ ...m, pending: false, emergency: fromEntries(langs, (l) => emergencyMessage(tri, l)), texts: fromEntries(langs, (l) => doctorBriefing(tri, l, { said: q })) }));
      return;
    }
    update(aid, (m) => ({ ...m, pending: false, texts: fromEntries(langs, (l) => H.offline[l]) }));
  }

  async function send(text: string, viaVoice = false) {
    const q = text.trim();
    if (!q || busy) return;
    stopSpeaking(); setSpeaking(null);
    setInput("");
    const uid = newId(), aid = newId();
    setMsgs((m) => [...m, { id: uid, role: "user", text: q }, { id: aid, role: "assistant", texts: {}, emergency: {}, pendingLangs: [], failedLangs: [], pending: true, question: q }]);
    if (isOffline()) { answerOffline(q, aid); return; }
    // Read answers aloud (quick settings): a spoken question gets a spoken answer unless that is turned off.
    const say = viaVoice && speakBack();
    setBusy(true);
    let primaryText = "";
    let main: Lang = primary, hear: Lang = speakLang; // the answer's language and the one read aloud (as in SageChat)
    try {
      await streamAnswer({ message: q, conversationId: convId, childId, voice: viaVoice, langs, page }, {
        onConversation: (id, left) => { setConvId(id); setLeft(left ?? null); },
        onMeta: (meta) => {
          main = meta.langs[0] ?? primary;
          hear = meta.langs.includes(speakLang) ? speakLang : main;
          update(aid, (m) => ({ ...m, meta, pendingLangs: meta.langs.slice(1) }));
        },
        onEmergency: (l, t) => { update(aid, (m) => ({ ...m, emergency: { ...m.emergency, [l]: t } })); if (say && l === hear) enqueueSpeech(t, hear); },
        onToken: (t) => { primaryText += t; update(aid, (m) => ({ ...m, texts: { ...m.texts, [main]: (m.texts[main] || "") + t } })); },
        onLangDone: (l, ok, t) => update(aid, (m) => ({ ...m, pendingLangs: m.pendingLangs.filter((x) => x !== l), failedLangs: ok ? m.failedLangs : [...m.failedLangs, l], texts: ok && t ? { ...m.texts, [l]: t } : m.texts })),
        onDone: (ev) => update(aid, (m) => ({ ...m, pending: false, pendingLangs: [], tookMs: ev.tookMs, cited: ev.cited, texts: { ...m.texts, ...(ev.texts || {}) } })),
        onError: () => update(aid, (m) => ({ ...m, pending: false, pendingLangs: [], error: true })),
      });
      update(aid, (m) => ({ ...m, pending: false, pendingLangs: [] }));
      if (say && primaryText && hear === main) { setSpeaking(`${aid}:${main}`); enqueueSpeech(primaryText, main, () => setSpeaking(null)); }
    } catch (e) {
      if (isNetworkError(e)) answerOffline(q, aid);
      else update(aid, (m) => ({ ...m, pending: false, pendingLangs: [], error: true }));
    } finally { setBusy(false); }
  }

  function onListen(key: string, lang: Lang, text: string) {
    if (speaking === key) { stopSpeaking(); setSpeaking(null); return; }
    stopSpeaking(); setSpeaking(key);
    speak(text, lang, () => setSpeaking(null));
  }
  function openInSage() {
    try { if (convId) sessionStorage.setItem(KEYS.sageOpen, convId); } catch { /* storage blocked */ }
    onClose();
    router.push("/sage");
  }

  const panel = (
    <div role="dialog" aria-modal={!wide} aria-label={tx(H.open)} data-testid="helper-chat"
      className={cx("float-shadow fixed z-50 flex flex-col overflow-hidden border border-line bg-surface",
        wide ? "end-5 w-[25rem] rounded-[26px] [animation:pop-in_.24s_var(--ease-out)]" : "frame-x bottom-0 h-[86dvh] rounded-t-[28px]")}
      style={wide ? { bottom: "1.25rem", height: "min(38rem, calc(100dvh - 6rem))" } : undefined}>
      <header className={cx("relative flex items-center gap-3 border-b border-line px-4", wide ? "py-3" : "pb-3 pt-5")} style={{ background: "radial-gradient(420px 150px at 0% 0%, var(--m-sage), transparent 75%), var(--surface-2)" }}>
        {!wide && <span aria-hidden="true" className="absolute inset-x-0 top-1.5 mx-auto h-1.5 w-10 rounded-full bg-line" />}
        <SageMark size={38} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-headline"><T s={H.open} /></p>
          <p className="text-footnote text-ink-2" data-testid="helper-page"><T s={fmt(H.helping, { page: info.name })} /></p>
        </div>
        <button type="button" onClick={openInSage} aria-label={tx(H.openInSage)} title={tx(H.openInSage)} data-testid="helper-open-sage"
          className="press grid h-9 w-9 place-items-center rounded-full text-ink-2 hover:bg-grouped"><Maximize2 size={17} aria-hidden="true" /></button>
        <button type="button" onClick={onClose} aria-label={tx(S.common.close)} data-testid="helper-close"
          className="press grid h-9 w-9 place-items-center rounded-full text-ink-2 hover:bg-grouped"><X size={18} aria-hidden="true" /></button>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3" aria-live="polite">
        <div className="card-2 flex items-start gap-2.5 p-3 text-subhead">
          <SageMark size={26} className="shrink-0" />
          <div className="min-w-0 flex-1 text-ink-body"><T s={H.greeting} variant="stack" /></div>
        </div>
        {msgs.length === 0 && (
          <div className="flex flex-col gap-2" data-testid="helper-suggestions">
            {info.q.map((q, i) => (
              <button key={i} type="button" onClick={() => send(q[primary])} data-testid={`helper-q-${i}`}
                className="chip press rounded-2xl px-3 py-2 text-start text-subhead font-medium"><T s={q} variant="stack" /></button>
            ))}
          </div>
        )}
        {msgs.map((m) => m.role === "user" ? (
          <div key={m.id} className="flex justify-end">
            <div data-testid="helper-user-msg" dir={isUrdu(m.text) ? "rtl" : "ltr"}
              className={cx("max-w-[85%] bubble-me rounded-[20px] rounded-ee-md px-3.5 py-2 text-subhead text-on-sky", isUrdu(m.text) && "font-urdu")}>{m.text}</div>
          </div>
        ) : <AnswerCard key={m.id} m={m} speaking={speaking} onListen={onListen} conversationId={convId} />)}
        <div ref={endRef} />
      </div>

      <div className="border-t border-line bg-surface px-3 pb-3 pt-2" style={wide ? undefined : { paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <form onSubmit={(e) => { e.preventDefault(); void send(input); }} className="flex items-end gap-1.5 rounded-[22px] border border-line bg-grouped p-1">
          <textarea ref={areaRef} value={input} rows={1} data-testid="helper-input"
            onChange={(e) => { setInput(e.target.value); if (voice.problem) voice.clearProblem(); }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(input); } }}
            dir={isUrdu(input) ? "rtl" : "auto"} aria-label={tx(G.placeholder)} placeholder={tx(G.placeholder, " / ")}
            className={cx("max-h-28 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-subhead leading-snug text-ink outline-none placeholder:text-ink-2/80", isUrdu(input) && "font-urdu")} />
          <MicButton v={voice} disabled={busy} idPrefix="helper-" size={40} />
          <button type="submit" disabled={busy || !input.trim()} aria-label={tx(G.send)} data-testid="helper-send"
            className="press btn-grad grid h-10 w-10 shrink-0 place-items-center rounded-full disabled:opacity-30"><ArrowUp size={20} strokeWidth={2.2} aria-hidden="true" /></button>
        </form>
        <div className="mt-1 flex flex-wrap items-center gap-1 px-1 text-footnote">
          <button type="button" onClick={() => setMicLang("ur")} aria-pressed={micLang === "ur"} aria-label={tx(G.micUrdu)} data-testid="helper-mic-ur"
            className={cx("press inline-flex min-h-7 items-center gap-1 rounded-full px-2 font-semibold", micLang === "ur" ? "bg-sky-tint text-tint" : "text-ink-2")}>
            <Mic size={12} aria-hidden="true" /><span lang="ur" className="font-urdu">اردو</span>
          </button>
          <button type="button" onClick={() => setMicLang("en")} aria-pressed={micLang === "en"} aria-label={tx(G.micEnglish)} data-testid="helper-mic-en"
            className={cx("press inline-flex min-h-7 items-center gap-1 rounded-full px-2 font-semibold", micLang === "en" ? "bg-sky-tint text-tint" : "text-ink-2")}>
            <Mic size={12} aria-hidden="true" /><span lang="en">English</span>
          </button>
          <span className="ms-auto text-ink-2"><T s={H.emergencyLine} /></span>
          {leftNote && <span className="w-full px-1 text-ink-2">{leftNote}</span>}
          <MicStatus v={voice} micLang={micLang} idPrefix="helper-" />
        </div>
      </div>
    </div>
  );
  return wide ? panel : (
    <>
      <div className="fixed inset-0 z-50 bg-[var(--scrim)]" onClick={onClose} aria-hidden="true" style={{ animation: "fade-in .2s var(--ease) both" }} />
      {panel}
    </>
  );
}
