"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Baby, CalendarDays, Camera, ChevronDown, ChevronRight, Droplet, Heart, History, MessageCircle, Milk, Moon, RotateCcw, Shapes, Sprout, Stethoscope, UsersRound, VolumeX, Wind, X, type LucideIcon } from "lucide-react";
import { fmt, LANG_META, same, type Lang, type Msg } from "@/lib/i18n";
import type { HistoryMsg } from "@/lib/conversations";
import { S } from "@/lib/i18n/strings";
// The danger-sign rules are plain code with no AI, so they also run on the phone when there is no internet.
import { triageRules, emergencyMessage, doctorBriefing, feverLine, ifNowMessage } from "@/lib/agent/triage";
import { T, useTx } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { SageSprout } from "@/components/ui/Brand";
import { cx } from "@/components/ui/cx";
import { useIsWide } from "@/components/ui/useMedia";
import { enqueueSpeech, speak, stopSpeaking } from "@/components/voice";
import { micMessage } from "@/components/voiceMessages";
import { useVoiceInput } from "@/components/useVoiceInput";
import { isNetworkError, isOffline, newId } from "@/components/outbox";
import { KEYS } from "@/components/storage";
import { speakBack } from "@/components/settings/prefs";
import { isParentCrisis, parentSupportMessage } from "@/lib/agent/parentSupport";
import { warningSigns, WARNING_TEXT } from "@/lib/agent/warnings";
import { MOMENT_IDS, type MomentId } from "@/lib/agent/moments";
import { ShareSheet, type ShareSection } from "@/components/share/ShareSheet";
import { InstallApp } from "@/components/InstallApp";
import { Switch } from "@/components/ui/Switch";
import { AnswerCard } from "./AnswerCard";
import { ChatHistory, ChatHistoryPanel } from "./ChatHistory";
import { MicButton, MicStatus } from "./MicControls";
import { useQuestionsLeft } from "./QuestionsLeft";
import { streamAnswer } from "./stream";
import type { ChatMsg, Meta, SageMsg } from "./types";

type Hue = "sky" | "sage" | "terra" | "sun" | "lilac";
const HUE: Record<Hue, string> = {
  sky: "bg-sky-tint text-tint", sage: "bg-sage-tint text-sage-ink", terra: "bg-terra-tint text-terra-ink",
  sun: "bg-sun-tint text-sun-ink", lilac: "bg-lilac-tint text-lilac-ink",
};
/** "Right now…" moments (user, 2026-12-11): each tailors the suggestions and tells Sage the parent's moment. */
const MOMENTS: Record<MomentId, { label: Msg; Icon: LucideIcon; hue: Hue }> = {
  tired: { label: S.sage.momentTired, Icon: Heart, hue: "terra" },
  feeding: { label: S.sage.momentFeed, Icon: Milk, hue: "sun" },
  play: { label: S.sage.momentPlay, Icon: Shapes, hue: "sage" },
  doctor: { label: S.sage.momentDoc, Icon: Stethoscope, hue: "sky" },
};
type Suggest = { q: Msg; Icon: LucideIcon; hue: Hue };
const SUGGEST: Record<MomentId | "none", Suggest[]> = {
  none: [{ q: S.sage.sBreath, Icon: Wind, hue: "sky" }, { q: S.sage.sFeedTired, Icon: Milk, hue: "terra" }, { q: S.sage.sSleep, Icon: Moon, hue: "lilac" }, { q: S.sage.sChecks, Icon: CalendarDays, hue: "sun" }],
  tired: [{ q: S.sage.sExhausted, Icon: Heart, hue: "terra" }, { q: S.sage.sFamily, Icon: UsersRound, hue: "sage" }, { q: S.sage.sParent, Icon: MessageCircle, hue: "lilac" }],
  feeding: [{ q: S.sage.sFeedTired, Icon: Milk, hue: "terra" }, { q: S.sage.sEnoughMilk, Icon: Milk, hue: "sun" }, { q: S.sage.sGhutti, Icon: Droplet, hue: "sky" }],
  play: [{ q: S.sage.sTummy, Icon: Sprout, hue: "sage" }, { q: S.sage.sGames, Icon: Shapes, hue: "terra" }, { q: S.sage.sPhysio, Icon: Stethoscope, hue: "sky" }],
  doctor: [{ q: S.sage.sChecks, Icon: CalendarDays, hue: "sun" }, { q: S.sage.sHeartScan, Icon: Heart, hue: "terra" }, { q: S.sage.sFindDoctor, Icon: Stethoscope, hue: "sky" }],
};

/** A stored conversation (from /api/conversations/[id]) as the screen shows it. */
function fromHistory(list: HistoryMsg[]): ChatMsg[] {
  return list.map((m): ChatMsg => m.role === "user"
    ? { id: m.id, role: "user", text: m.text, photoNote: m.photo }
    : { id: m.id, role: "assistant", texts: m.texts, emergency: m.emergency, pendingLangs: [], failedLangs: m.failedLangs, meta: (m.meta as Meta | null) ?? undefined, tookMs: m.tookMs, cited: m.cited, question: m.question });
}

const G = S.sage;

/** Questions asked without internet, kept on the phone and sent automatically once the connection is back. */
interface PendingQ { q: string; aid: string; at: number; childId: string }
const PENDING_MAX_AGE_MS = 24 * 3600 * 1000;

function offlineNote(lang: Lang, urgent: boolean, hadPhoto: boolean): string {
  const base: Msg = {
    en: "You're offline, so Sage can't look up an answer right now. Your question is saved and will be sent automatically when you're connected.",
    roman: "Abhi internet nahi hai, is liye Sage jawab nahi dhoond sakti. Aap ka sawal mehfooz hai aur internet aate hi khud bhej diya jaye ga.",
    ur: "ابھی انٹرنیٹ نہیں ہے، اس لیے سیج جواب نہیں ڈھونڈ سکتی۔ آپ کا سوال محفوظ ہے اور انٹرنیٹ آتے ہی خود بھیج دیا جائے گا۔",
  };
  const safety: Msg = {
    en: "If the child has trouble breathing, blue lips, fits, or is very hard to wake, go to the nearest hospital emergency now or call 1122.",
    roman: "Agar bachay ko saans lene mein mushkil ho, hont neelay hon, jhatke lag rahe hon ya woh mushkil se jaag raha ho, to foran qareebi hospital ki emergency jayein ya 1122 par call karein.",
    ur: "اگر بچے کو سانس لینے میں مشکل ہو، ہونٹ نیلے ہوں، جھٹکے لگ رہے ہوں یا وہ مشکل سے جاگ رہا ہو تو فوراً قریبی ہسپتال کی ایمرجنسی جائیں یا 1122 پر کال کریں۔",
  };
  const urgentNote: Msg = {
    en: "What you describe could need a doctor soon. Don't wait for the answer if the child gets worse.",
    roman: "Jo aap bata rahe hain us ke liye jald doctor ki zaroorat ho sakti hai. Bacha behtar na ho to jawab ka intezar na karein.",
    ur: "جو آپ بتا رہے ہیں اس کے لیے جلد ڈاکٹر کی ضرورت ہو سکتی ہے۔ بچے کی حالت بگڑے تو جواب کا انتظار نہ کریں۔",
  };
  const photoNote: Msg = {
    en: "Photos can't be saved for later. Please attach it again when you're online.",
    roman: "Tasveer baad ke liye mehfooz nahi hoti. Internet aane par dobara lagayein.",
    ur: "تصویر بعد کے لیے محفوظ نہیں ہوتی۔ انٹرنیٹ آنے پر دوبارہ لگائیں۔",
  };
  return [base[lang], urgent ? urgentNote[lang] : "", hadPhoto ? photoNote[lang] : "", safety[lang]].filter(Boolean).join("\n");
}

/** Shrink a photo on the phone before sending (max 1024 px, JPEG): faster uploads on slow connections. */
async function resizeImage(file: File, maxSide = 1024): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("not an image")); i.src = url; });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally { URL.revokeObjectURL(url); }
}

const fromEntries = (langs: Lang[], f: (l: Lang) => string) => Object.fromEntries(langs.map((l) => [l, f(l)])) as Partial<Record<Lang, string>>;

/** Plain text of an answer for sharing: no [n] citation marks or bold markers. */
const plain = (s: string) => s.replace(/\s?\[\d+(?:,\s?\d+)*\]/g, "").replace(/\*\*/g, "").replace(/^#+\s*/gm, "").trim();

/** The parts of a shared Sage answer: the child, the question, the answer, and (off by default) the sources. */
function answerSections(m: SageMsg, child: { name?: string | null; label: string; age?: Msg } | undefined): ShareSection[] {
  const first = (l: Lang) => m.texts[l] || Object.values(m.texts).find(Boolean) || "";
  return [
    ...(child ? [{ id: "child", label: S.common.incNameAge, lines: (l: Lang) => [[child.name || child.label, child.age?.[l]].filter(Boolean).join(" · ")] }] : []),
    { id: "question", label: S.common.incQuestion, title: S.common.incQuestion, lines: () => [m.question || ""] },
    { id: "answer", label: S.common.incAnswer, title: S.common.incAnswer, lines: (l: Lang) => [plain(first(l))] },
    { id: "sources", label: S.common.incSources, title: S.common.incSources, on: false, lines: () => (m.meta?.sources || []).map((s) => `• ${s.title}${s.url ? ` (${s.url})` : ""}`) },
  ];
}
const isUrdu = (s: string) => /[؀-ۿ]/.test(s);

export default function SageChat({ childOptions, initialQuestion, panelInitiallyOpen = true, installDue = false }: {
  childOptions: { id: string; label: string; ageMonths?: number; name?: string | null; age?: Msg }[]; initialQuestion?: string | null;
  /** Wide-screen chats panel: from cookie b21_chats_panel, so it renders without a jump. */
  panelInitiallyOpen?: boolean;
  /** The add-to-home-screen card is due for this account today (lib/install-card.ts). */
  installDue?: boolean;
}) {
  const langs = useLangs();
  const tx = useTx();
  const primary = langs[0];
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  // Read answers aloud (quick settings): a question asked by voice gets a spoken answer unless it's turned off.
  const [aloud, setAloud] = useState(true);
  const aloudRef = useRef(true);
  const [moment, setMoment] = useState<MomentId | null>(null);
  const [shareMsg, setShareMsg] = useState<SageMsg | null>(null); // the answer being shared (ShareSheet)
  const [micLang, setMicLang] = useState<"ur" | "en">(primary === "en" ? "en" : "ur");
  // "Translate to English" (user, 2026-12-11): Urdu families only; on = each answer also in English, under the Urdu.
  // An English family never sees it (questions and answers are English alone). Remembered on this phone.
  const showTranslate = primary === "ur";
  const [translateEn, setTranslateEn] = useState(false);
  useEffect(() => { try { setTranslateEn(localStorage.getItem(KEYS.translateEn) === "1"); } catch { /* storage blocked */ } }, []);
  const toggleTranslate = () => setTranslateEn((v) => {
    try { localStorage.setItem(KEYS.translateEn, v ? "0" : "1"); } catch { /* storage blocked */ }
    return !v;
  });
  const [childId, setChildId] = useState<string>(childOptions[0]?.id || "");
  const [convId, setConvId] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [imageErr, setImageErr] = useState(false);
  const { note: leftNote, setLeft } = useQuestionsLeft();
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  // The language Sage reads aloud: the one matching the microphone (Urdu speakers keep hearing Urdu).
  const speakLang: Lang = micLang === "ur" ? (langs.includes("ur") ? "ur" : langs.includes("roman") ? "roman" : primary) : langs.includes("en") ? "en" : primary;

  // The mic: the browser's voice typing, or recording + the server's speech-to-text where the browser can't.
  const voice = useVoiceInput({ lang: micLang, onText: setInput, onFinal: (t) => { void send(t, true); } });
  // A parent who uses voice may not read the message: with read-aloud on, Sage says it too.
  useEffect(() => {
    const p = voice.problem;
    if (p && aloudRef.current) speak(micMessage(p.problem, p.code, voice.kind, p.lang)[speakLang], speakLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.problem]);
  useEffect(() => { if (initialQuestion) setInput(initialQuestion); }, [initialQuestion]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs]);
  useEffect(() => {
    const sync = () => { const v = speakBack(); aloudRef.current = v; setAloud(v); if (!v) { stopSpeaking(); setSpeaking(null); } };
    sync();
    window.addEventListener("b21:speak-back", sync);
    return () => window.removeEventListener("b21:speak-back", sync);
  }, []);
  useEffect(() => { // grow the text box with the question, up to about five lines
    const a = areaRef.current; if (!a) return;
    a.style.height = "auto"; a.style.height = `${Math.min(a.scrollHeight, 150)}px`;
  }, [input]);

  const update = (aid: string, fn: (m: SageMsg) => SageMsg) => setMsgs((all) => all.map((m) => (m.id === aid && m.role === "assistant" ? fn(m) : m)));
  const blank = (id: string, question: string): SageMsg => ({ id, role: "assistant", texts: {}, emergency: {}, pendingLangs: [], failedLangs: [], pending: true, question });

  // ---- chat history: the open conversation comes back when the parent returns to this tab, and past ones can be reopened
  const [historyOpen, setHistoryOpen] = useState(false); // the sheet (phones and tablets)
  // Wide screens: the chats panel beside the conversation (user, 2026-12-11), open unless the parent closed it (cookie).
  // The page makes room for it (#sage-page data-chats, set from the same cookie on the server, so nothing jumps).
  const desktop = useIsWide();
  const [panelOpen, setPanelOpen] = useState(panelInitiallyOpen);
  const [historyVersion, setHistoryVersion] = useState(0); // bumps when a conversation changes, to refresh the panel
  const setPanel = (open: boolean) => {
    setPanelOpen(open);
    try { document.cookie = `${KEYS.chatsPanel}=${open ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`; } catch { /* cookies blocked */ }
  };
  useEffect(() => { document.getElementById("sage-page")?.setAttribute("data-chats", panelOpen ? "on" : "off"); }, [panelOpen]);
  const showChats = () => { if (desktop) setPanel(!panelOpen); else setHistoryOpen(true); };
  const chatsBtnHidden = desktop && panelOpen ? "wide:hidden" : "";
  const [answering, setAnswering] = useState(false); // a question whose answer the server is still writing
  const [openErr, setOpenErr] = useState<Msg | null>(null);
  const remember = (id: string) => { try { sessionStorage.setItem(KEYS.sageOpen, id); } catch { /* storage blocked */ } };
  const forget = () => { try { sessionStorage.removeItem(KEYS.sageOpen); } catch { /* storage blocked */ } };
  /** Shows a stored conversation; a question still being answered gets a waiting card (see the polling below). */
  const show = useCallback((c: { id: string; childId: string | null; messages: HistoryMsg[]; answering: boolean }) => {
    const restored = fromHistory(c.messages);
    const last = restored[restored.length - 1];
    if (last?.role === "user") {
      restored.push(c.answering
        ? { ...blank(newId(), last.text), texts: fromEntries(langs, (l) => G.stillAnswering[l]) }
        : { ...blank(newId(), last.text), pending: false, texts: fromEntries(langs, (l) => G.noAnswer[l]) });
    }
    setMsgs(restored);
    setConvId(c.id);
    setChildId(c.childId && childOptions.some((k) => k.id === c.childId) ? c.childId : "");
    setAnswering(c.answering && last?.role === "user");
    remember(c.id);
  }, [langs, childOptions]);
  // Goes up with every new chat, opened chat and question. On a slow connection, a late reply about the chat before
  // must not come back over what the parent did since (tests/e2e/sage-history.cjs).
  const turn = useRef(0);
  const openConversation = useCallback(async (id: string, quiet = false) => {
    const mine = ++turn.current;
    setOpenErr(null);
    const r = await fetch(`/api/conversations/${id}`).catch(() => null);
    if (mine !== turn.current) return false;
    if (!r || !r.ok) {
      if (r?.status === 404) forget(); // deleted, or not this person's
      if (!quiet) setOpenErr(G.chatOpenFailed);
      return false;
    }
    const c = (await r.json()).conversation;
    if (mine !== turn.current) return false;
    stopSpeaking(); setSpeaking(null);
    show(c);
    return true;
  }, [show]);
  function newChat() { turn.current++; stopSpeaking(); setSpeaking(null); forget(); setMsgs([]); setConvId(null); setAnswering(false); setOpenErr(null); }
  // Coming back to the Sage tab: reopen the conversation that was on screen (unless a new question came with the link,
  // or questions asked offline are waiting to be sent).
  useEffect(() => {
    if (initialQuestion) return;
    let id: string | null = null, queued = false;
    try { id = sessionStorage.getItem(KEYS.sageOpen); queued = (JSON.parse(localStorage.getItem(KEYS.pendingQuestions) || "[]") as unknown[]).length > 0; } catch { /* storage blocked */ }
    if (id && !queued) void openConversation(id, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The parent left while Sage was answering: the server finished it anyway; look for the saved answer.
  useEffect(() => {
    if (!answering || !convId) return;
    const t0 = Date.now(), mine = turn.current;
    const iv = setInterval(async () => {
      const r = await fetch(`/api/conversations/${convId}`).catch(() => null);
      if (!r?.ok) return;
      const c = (await r.json()).conversation;
      if (mine !== turn.current) return;
      const done = c.messages[c.messages.length - 1]?.role === "assistant";
      if (done || !c.answering || Date.now() - t0 > 5 * 60_000) show({ ...c, answering: false });
    }, 2500);
    return () => clearInterval(iv);
  }, [answering, convId, show]);

  // ---- offline: saved questions are restored after a reload and sent when the connection is back
  const [queue, setQueue] = useState<PendingQ[]>([]);
  const [online, setOnline] = useState(true);
  const [serverDown, setServerDown] = useState(false); // online, but the server could not be reached
  const queueLoaded = useRef(false);
  useEffect(() => {
    let saved: PendingQ[] = [];
    try { saved = JSON.parse(localStorage.getItem(KEYS.pendingQuestions) || "[]"); } catch { /* storage blocked */ }
    saved = (Array.isArray(saved) ? saved : []).filter((p) => p && typeof p.q === "string" && Date.now() - p.at < PENDING_MAX_AGE_MS);
    queueLoaded.current = true;
    if (!saved.length) return;
    const restored = saved.map((p) => ({ ...p, aid: newId() }));
    setMsgs((m) => [...m, ...restored.flatMap((p): ChatMsg[] => [
      { id: newId(), role: "user", text: p.q },
      { ...blank(p.aid, p.q), pending: false, queued: true, texts: fromEntries(langs, (l) => offlineNote(l, false, false)) },
    ])]);
    setQueue(restored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!queueLoaded.current) return;
    try { localStorage.setItem(KEYS.pendingQuestions, JSON.stringify(queue.map(({ q, at, childId: c }) => ({ q, at, childId: c })))); } catch { /* ignore */ }
  }, [queue]);
  useEffect(() => {
    const u = () => { setOnline(navigator.onLine); if (navigator.onLine) setServerDown(false); };
    u();
    window.addEventListener("online", u);
    window.addEventListener("offline", u);
    return () => { window.removeEventListener("online", u); window.removeEventListener("offline", u); };
  }, []);
  useEffect(() => {
    if (!serverDown) return;
    const t = setTimeout(() => setServerDown(false), 30000); // try the saved questions again in 30 s
    return () => clearTimeout(t);
  }, [serverDown]);
  const askRef = useRef<(q: string, aid: string, photo: string | null, voice: boolean, cid: string, say?: boolean) => Promise<void>>(async () => {});
  useEffect(() => { askRef.current = ask; }); // always the latest ask (declared below; function declarations are hoisted)
  useEffect(() => {
    if (!online || serverDown || busy || !queue.length) return;
    const [next, ...rest] = queue;
    setQueue(rest);
    void askRef.current(next.q, next.aid, null, false, next.childId);
  }, [online, serverDown, busy, queue]);

  /**
   * No internet: danger signs are still recognised on the phone (fixed rules, no AI), and so is a parent in crisis
   * (fixed support text, lib/agent/parentSupport.ts); anything else is saved for later. A sign that needs a doctor
   * today (lib/agent/warnings.ts, e.g. shivering) gets its fixed text at once, and the question is saved too.
   */
  function answerOffline(q: string, aid: string, say: boolean, hadPhoto: boolean, cid: string) {
    const tri = q ? triageRules(q, childOptions.find((c) => c.id === cid)?.ageMonths ?? null) : null;
    const crisis = !!q && isParentCrisis(q);
    if (tri?.level === "emergency" || crisis) {
      const emergency = fromEntries(langs, (l) => [tri?.level === "emergency" ? emergencyMessage(tri, l) : "", crisis ? parentSupportMessage(l, false) : ""].filter(Boolean).join("\n\n"));
      const texts = tri?.level === "emergency" ? fromEntries(langs, (l) => doctorBriefing(tri, l, { said: q, ageMonths: childOptions.find((c) => c.id === cid)?.ageMonths })) : {};
      update(aid, (m) => ({ ...m, pending: false, queued: false, emergency, texts, pendingLangs: [], failedLangs: [] }));
      if (say) enqueueSpeech(emergency[speakLang] || emergency[primary]!, speakLang);
      return; // fully answered on the phone: nothing to send later
    }
    const warn = q && !crisis ? warningSigns(q).signs[0] : undefined;
    // A question about danger signs (triage.ts tier 3): the fixed "if this is happening right now" line, even offline. A
    // fever with no age known: the fixed line about babies under 3 months.
    const note = (l: Lang) => {
      const line = warn ? WARNING_TEXT[warn][l] : tri?.asked?.length ? ifNowMessage(tri.asked, l) : crisis ? "" : feverLine(q, childOptions.find((c) => c.id === cid)?.ageMonths, l);
      return line ? line + "\n\n" : "";
    };
    update(aid, (m) => ({ ...m, pending: false, queued: true, texts: fromEntries(langs, (l) => note(l) + offlineNote(l, tri?.level === "urgent" || !!warn, hadPhoto)), pendingLangs: [], failedLangs: [] }));
    if (say && warn) enqueueSpeech(WARNING_TEXT[warn][speakLang], speakLang);
    if (q) setQueue((xs) => [...xs, { q, aid, at: Date.now(), childId: cid }]);
  }

  async function send(text: string, viaVoice = false) {
    const q = text.trim();
    const photo = image;
    if ((!q && !photo) || busy || answering) return;
    turn.current++;
    stopSpeaking(); setSpeaking(null);
    setInput(""); setImage(null);
    const uid = newId(), aid = newId();
    setMsgs((m) => [...m, { id: uid, role: "user", text: q, image: photo || undefined }, blank(aid, q)]);
    // Asked by voice: the server keeps the answer easy to listen to, and Sage reads it aloud unless that's turned off.
    const say = viaVoice && aloudRef.current;
    if (isOffline()) { answerOffline(q, aid, say, !!photo, childId); return; }
    await ask(q, aid, photo, viaVoice, childId, say);
  }

  /** Ask the server and stream the answer into bubble `aid`, in every chosen language (also used for saved questions). */
  async function ask(q: string, aid: string, photo: string | null, viaVoice: boolean, cid: string, say = false) {
    setBusy(true);
    update(aid, (m) => ({ ...m, pending: true, queued: false, texts: {}, emergency: {}, pendingLangs: [], failedLangs: [], error: false }));
    let primaryText = "";
    // The answer's language: the one the parent wrote in, which can differ from the screen's (lib/agent/lang.ts answerLang).
    let main: Lang = primary;
    let hear: Lang = speakLang; // the one read aloud
    const voice = say; // below: whether Sage speaks this answer
    const mine = turn.current;
    try {
      await streamAnswer({ message: q, image: photo, conversationId: convId, childId: cid || null, voice: viaVoice, langs, moment, translateEn: showTranslate && translateEn }, {
        onConversation: (id, left) => { setLeft(left ?? null); if (mine === turn.current) { setConvId(id); remember(id); } },
        onMeta: (meta) => {
          main = meta.langs[0] ?? primary;
          hear = meta.langs.includes(speakLang) ? speakLang : main;
          update(aid, (m) => ({ ...m, meta, pendingLangs: meta.langs.slice(1) }));
          // Roman Urdu typed by an Urdu family came back in Urdu script: the parent's own bubble shows that version.
          if (meta.question) {
            setMsgs((all) => {
              const i = all.findIndex((x) => x.id === aid);
              const prev = i > 0 ? all[i - 1] : null;
              return prev && prev.role === "user" ? all.map((x, j) => (j === i - 1 ? { ...x, text: meta.question! } : x)) : all;
            });
          }
        },
        onEmergency: (l, text) => {
          update(aid, (m) => ({ ...m, emergency: { ...m.emergency, [l]: text } }));
          if (voice && l === hear) enqueueSpeech(text, hear); // the emergency instruction first, at once
        },
        onToken: (text) => {
          primaryText += text;
          update(aid, (m) => ({ ...m, texts: { ...m.texts, [main]: (m.texts[main] || "") + text } }));
        },
        onLangDone: (l, ok, text) => {
          update(aid, (m) => ({
            ...m, pendingLangs: m.pendingLangs.filter((x) => x !== l),
            failedLangs: ok ? m.failedLangs : [...m.failedLangs, l],
            texts: ok && text ? { ...m.texts, [l]: text } : m.texts,
          }));
          if (voice && ok && text && l === hear && hear !== main) { setSpeaking(`${aid}:${l}`); enqueueSpeech(text, hear, () => setSpeaking(null)); }
        },
        onDone: (ev) => update(aid, (m) => ({ ...m, pending: false, pendingLangs: [], tookMs: ev.tookMs, cited: ev.cited, texts: { ...m.texts, ...(ev.texts || {}) } })),
        onError: () => update(aid, (m) => ({ ...m, pending: false, pendingLangs: [], error: true })),
      });
      setHistoryVersion((n) => n + 1); // the chat list shows this conversation (new, or newest)
      update(aid, (m) => ({ ...m, pending: false, pendingLangs: [] }));
      if (voice && primaryText && hear === main) { setSpeaking(`${aid}:${main}`); enqueueSpeech(primaryText, main, () => setSpeaking(null)); }
    } catch (e) {
      if (isNetworkError(e)) {
        if (!isOffline()) setServerDown(true);
        answerOffline(q, aid, say, !!photo, cid);
      } else update(aid, (m) => ({ ...m, pending: false, pendingLangs: [], error: true }));
    } finally {
      setBusy(false);
    }
  }

  function onListen(key: string, lang: Lang, text: string) {
    if (speaking === key) { stopSpeaking(); setSpeaking(null); return; }
    stopSpeaking(); setSpeaking(key);
    speak(text, lang, () => setSpeaking(null));
  }

  const child = childOptions.find((c) => c.id === childId);
  const childLabel = child?.label;
  // Suggestions name the child (gender-neutral wording in Urdu), or say "my baby" when none is picked.
  const nameMsg: Msg = child?.name ? same(child.name) : G.myBaby;
  const suggestions = SUGGEST[moment ?? "none"];
  const main = LANG_META[primary];
  const showSend = !!(input.trim() || image) && voice.phase === "idle";
  return (
    <div className="flex min-h-[calc(100dvh-12rem)] flex-col lg:min-h-[calc(100dvh-4rem)]">
      {openErr && <p role="alert" className="mb-3 rounded-2xl bg-alert-tint p-3 text-subhead text-alert-ink"><T s={openErr} /></p>}
      {msgs.length === 0 ? (
        <section className="rise flex-1 space-y-4 pb-4" data-testid="sage-welcome">
          {/* No negative margin here: Tailwind v4's space-y-4 is a bottom margin on each item, so -mb-1 replaced
              the 16 px gap with -4 px and the button sat on the card's edge. */}
          <div className="flex justify-end">
            <button type="button" onClick={showChats} className={cx("press inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-subhead font-bold text-ink", chatsBtnHidden)} data-testid="sage-history">
              <History size={16} aria-hidden="true" /><T s={G.chats} />
            </button>
          </div>
          {/* The welcome: Sage the sprout on a soft sage card with a warm terracotta glow (MASTER.md v3) */}
          <div className="card relative flex items-center gap-3.5 overflow-hidden p-4"
            style={{ background: "radial-gradient(240px 200px at 10% 8%, color-mix(in srgb, var(--terra) 20%, transparent), transparent 72%), color-mix(in srgb, var(--sage-tint) 72%, var(--surface))" }}>
            <SageSprout size={104} label={tx(G.sageArt)} />
            <div className="read min-w-0">
              <p className="text-title-2" data-testid="sage-welcome-line"><T s={G.hi} variant="stack" /></p>
              <p className="mt-1 text-subhead text-ink-2 text-pretty"><T s={fmt(G.heroSub, { name: child?.name ? same(child.name) : G.yourChild })} variant="stack" /></p>
            </div>
          </div>
          <InstallApp due={installDue} />
          {childOptions.length > 0 && (
            // Compact: snug around the child's name and age. A real <select> sits over it for every input method.
            // Grows and wraps (never cuts the name) when a long name meets a large text size.
            <div className="relative inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-line bg-surface py-1 pe-3 ps-1.5 shadow-[var(--shadow-card)] focus-within:outline focus-within:outline-2 focus-within:outline-tint">
              <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sun-tint text-sun-ink"><Baby size={17} /></span>
              <span aria-hidden="true" className="min-w-0 text-subhead leading-snug" lang={main.htmlLang}>
                {child ? <><b className="font-extrabold">{child.name || child.label}</b>{child.age && <span className="text-ink-2"> • <span className={primary === "ur" ? "font-urdu" : undefined}>{child.age[primary]}</span></span>}</> : <span className="font-bold">{tx(G.noChild)}</span>}
              </span>
              <ChevronDown size={16} className="shrink-0 text-ink-2" aria-hidden="true" />
              <select value={childId} onChange={(e) => setChildId(e.target.value)} aria-label={tx(G.childPick)} data-testid="sage-child"
                className="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-full opacity-0">
                {childOptions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                <option value="">{tx(G.noChild)}</option>
              </select>
            </div>
          )}
          <div>
            <p className="mb-2 px-1 text-footnote font-bold text-ink-2"><T s={G.rightNow} /></p>
            <div className="flex flex-wrap gap-2" data-testid="moments">
              {MOMENT_IDS.map((id) => {
                const { label, Icon, hue } = MOMENTS[id];
                const on = moment === id;
                return (
                  <button key={id} type="button" aria-pressed={on} onClick={() => setMoment(on ? null : id)} data-testid={`moment-${id}`}
                    className={cx("press inline-flex min-h-10 items-center gap-2 rounded-full border pe-3.5 ps-1.5 text-start text-subhead font-bold",
                      on ? cx(HUE[hue], "border-current") : "border-line bg-surface text-ink hover:bg-grouped")}>
                    <span aria-hidden="true" className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-full", on ? "bg-surface" : HUE[hue])}><Icon size={15} /></span>
                    <T s={label} />
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <h2 className="mb-2 px-1 text-headline"><T s={moment ? G.forMoment : G.tryAsking} /></h2>
            {/* Short questions in one column (two on a PC, when both fit): no lonely words on a line of their own */}
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))]" data-testid="suggestions">
              {suggestions.map(({ q, hue, Icon }, i) => {
                const msg = fmt(q, { name: nameMsg });
                return (
                  <button key={`${moment ?? "none"}-${i}`} type="button" onClick={() => send(msg[primary])} data-testid={`suggest-${i}`}
                    className="card press flex min-h-[3.75rem] items-center gap-3 p-3 text-start hover:border-line-strong">
                    <span aria-hidden="true" className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-[14px]", HUE[hue])}><Icon size={20} /></span>
                    <span className="read min-w-0 flex-1 text-[0.95rem] font-semibold leading-snug text-pretty"><T s={msg} variant="stack" /></span>
                    <ChevronRight size={18} className="shrink-0 text-ink-2 rtl:rotate-180" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      ) : (
        <section className="flex-1 space-y-4 pb-4" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {childLabel ? <span className="rounded-full bg-sky-tint px-3 py-1 text-footnote font-semibold text-tint">{childLabel}</span> : <span />}
            <span className="flex flex-wrap items-center gap-1">
              <button type="button" onClick={showChats} className={cx("press inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-subhead font-semibold text-tint", chatsBtnHidden)} data-testid="sage-history">
                <History size={15} aria-hidden="true" /><T s={G.chats} />
              </button>
              <button type="button" onClick={newChat} className="press inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-subhead font-semibold text-tint" data-testid="sage-new">
                <RotateCcw size={15} aria-hidden="true" /><T s={G.newChat} />
              </button>
            </span>
          </div>
          {msgs.map((m) => m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <div data-testid="user-msg" className={cx("max-w-[85%] bubble-me rounded-[22px] rounded-ee-md px-4 py-2.5 text-on-sky", isUrdu(m.text) && "font-urdu")} dir={isUrdu(m.text) ? "rtl" : "ltr"}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {m.image && <img src={m.image} alt="" className="mb-2 max-h-48 rounded-xl" />}
                {m.photoNote && !m.image && (
                  <span className="mb-1 flex items-center gap-1 font-sans text-footnote opacity-80" dir="auto"><Camera size={13} aria-hidden="true" /><T s={G.photoNotKept} /></span>
                )}
                {m.text}
              </div>
            </div>
          ) : (
            <AnswerCard key={m.id} m={m} speaking={speaking} onListen={onListen} onShare={setShareMsg} conversationId={convId} />
          ))}
          <div ref={endRef} />
        </section>
      )}

      {/* Composer (user, 2026-12-11: "long, at the bottom, like other chat apps; the mic is just an icon"): one
          long pill just above the tab bar: camera, the text, the mic's language, then the mic, which becomes Send
          once there is something to send. The band behind it is solid and fades in at the top, so the suggestions
          scrolling under it never show through its text. */}
      <div className="sticky z-20 -mx-4 px-3 pb-1.5 pt-5" data-testid="sage-composer"
        style={{ bottom: "var(--tabbar-h, 0px)", background: "linear-gradient(to bottom, transparent, var(--bg) 18px)" }}>
        {image && (
          <div className="card mb-2 flex items-center gap-3 p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt="Photo to send" className="h-14 w-14 rounded-xl object-cover" />
            <div className="min-w-0 flex-1 text-footnote"><T s={G.photoReady} variant="stack" /><div className="mt-0.5 text-ink-2"><T s={G.photoPrivacy} /></div></div>
            <button type="button" onClick={() => setImage(null)} aria-label={tx(G.removePhoto)} className="press grid h-9 w-9 place-items-center rounded-full bg-grouped"><X size={18} aria-hidden="true" /></button>
          </div>
        )}
        {imageErr && <p role="alert" className="mb-2 rounded-xl bg-alert-tint p-2 text-subhead text-alert-ink"><T s={G.photoBad} /></p>}
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" data-testid="sage-photo-input"
          onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = "";
            if (!f) return;
            setImageErr(false);
            try { setImage(await resizeImage(f)); } catch { setImageErr(true); }
          }} />
        {showTranslate && (
          // Urdu families: also show each answer in English, under the Urdu. Labelled in both, so a parent who reads
          // only English can find it too.
          <div className="mb-1.5 flex items-center justify-end gap-2 px-2" data-testid="sage-translate-row">
            <span className="text-footnote font-semibold text-ink-2">
              <span lang="ur" style={{ fontFamily: "var(--font-urdu)" }}>{G.translateEn.ur}</span>
              <span aria-hidden="true"> · </span><span lang="en">{G.translateEn.en}</span>
            </span>
            <Switch small on={translateEn} onChange={toggleTranslate} label={`${G.translateEn.ur} · ${G.translateEn.en}`} testId="sage-translate-en" />
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); send(input); }}
          className="composer-pill flex min-h-14 items-end gap-1 rounded-[28px] border-[1.5px] border-line bg-surface p-1.5 shadow-[var(--shadow-card)] transition-[border-color,box-shadow] duration-300 focus-within:border-sage">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} aria-label={tx(G.attachPhoto)} data-testid="sage-photo"
            className="press grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-grouped disabled:opacity-40">
            <Camera size={21} aria-hidden="true" />
          </button>
          <textarea ref={areaRef} value={input} onChange={(e) => { setInput(e.target.value); if (voice.problem) voice.clearProblem(); }} rows={1} data-testid="sage-input"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
            dir={isUrdu(input) ? "rtl" : "auto"} aria-label={tx(G.placeholder)} placeholder={G.placeholder[primary]} /* one language: two wrap the long pill onto two lines */
            className={cx("composer-field min-h-10 min-w-0 flex-1 resize-none bg-transparent px-1 py-2 leading-snug text-ink outline-none placeholder:text-ink-2/80", isUrdu(input) && "font-urdu")} />
          {/* The microphone's language: a small two-part switch next to the mic it belongs to (hidden with the mic
              when Send takes its place, so typed text gets the room). */}
          {!showSend && <span role="group" aria-label={tx(G.voiceShort)} className="mb-1 inline-flex shrink-0 rounded-full bg-grouped p-0.5 text-caption">
            <button type="button" onClick={() => setMicLang("ur")} aria-pressed={micLang === "ur"} aria-label={tx(G.micUrdu)} data-testid="mic-ur"
              className={cx("press min-h-8 rounded-full px-2 font-bold", micLang === "ur" ? "seg-on" : "text-ink-2")}>
              <span lang="ur" style={{ fontFamily: "var(--font-urdu)" }}>اردو</span>
            </button>
            <button type="button" onClick={() => setMicLang("en")} aria-pressed={micLang === "en"} aria-label={tx(G.micEnglish)} data-testid="mic-en"
              className={cx("press min-h-8 rounded-full px-2 font-bold", micLang === "en" ? "seg-on" : "text-ink-2")}>
              <span lang="en">EN</span>
            </button>
          </span>}
          {/* The mic, or Send once there is something to send. Never Send while the mic is still listening (voice
              typing fills the field as the parent speaks; they stop the mic first, then Send appears). */}
          {showSend ? (
            <button type="submit" disabled={busy || answering} aria-label={tx(G.send)} data-testid="sage-send"
              className="press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-seg-on text-on-seg [animation:fade-in_.25s_var(--ease-out)] disabled:opacity-30">
              <ArrowUp size={21} strokeWidth={2.3} aria-hidden="true" />
            </button>
          ) : (
            <MicButton v={voice} disabled={busy} size={40} solid />
          )}
        </form>
        {/* What the mic is doing or why it can't, and read-aloud off: only when there is something to say */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 text-footnote empty:hidden [&:not(:empty)]:mt-1.5">
          {!aloud && <span className="inline-flex items-center gap-1 text-ink-2" data-testid="aloud-off"><VolumeX size={13} aria-hidden="true" /><T s={S.common.readAloudOff} /></span>}
          <MicStatus v={voice} micLang={micLang} />
          {leftNote}
        </div>
        <p className="mt-1 px-2 text-center text-caption text-ink-2 text-balance" data-testid="sage-disclaimer"><T s={G.sageDisclaimer} /></p>
      </div>

      {shareMsg && <ShareSheet open onClose={() => setShareMsg(null)} sections={answerSections(shareMsg, child)} />}
      <ChatHistory open={historyOpen} onClose={() => setHistoryOpen(false)} currentId={convId}
        onOpen={async (id) => { if (await openConversation(id)) setHistoryOpen(false); }}
        onDeleted={(id) => { if (id === convId) newChat(); }} />
      {desktop && panelOpen && (
        <ChatHistoryPanel currentId={convId} version={historyVersion} onOpen={(id) => { void openConversation(id); }}
          onNew={newChat} onDeleted={(id) => { if (id === convId) newChat(); }} onCollapse={() => setPanel(false)} />
      )}
    </div>
  );
}
