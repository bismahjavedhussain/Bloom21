"use client";
/* Voice helpers: browser speech recognition (ur-PK / en-US) + a sequential speech queue with
   device voice → server neural voice (/api/tts) → browser default voice fallbacks. */

type Rec = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export function speechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function createRecognizer(lang: "ur" | "en", continuous = false): Rec | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, new () => Rec>;
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;
  const r = new Ctor();
  r.lang = lang === "ur" ? "ur-PK" : "en-US";
  r.interimResults = true;
  r.continuous = continuous;
  r.maxAlternatives = 1;
  return r;
}

/**
 * Which browser this is, to explain voice-typing problems. Voice typing is the browser's own speech service:
 * Google Chrome sends the speech to Google, Safari (and so every iPhone browser) to Apple. Other Chromium
 * browsers (Edge, Brave, Opera, in-app browsers, VS Code's) have the same API with no working service behind it.
 */
export type BrowserKind = "chrome" | "safari" | "edge" | "brave" | "opera" | "firefox" | "samsung" | "inapp" | "other";

export function browserKind(): BrowserKind {
  if (typeof navigator === "undefined") return "other";
  const nav = navigator as Navigator & { brave?: unknown; userAgentData?: { brands?: { brand: string }[] } };
  const ua = nav.userAgent || "";
  if (/Electron\/|\bCode\/\d|FBAN|FBAV|FB_IAB|Instagram|WhatsApp|; wv\)/.test(ua)) return "inapp";
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)) return "safari";
  const brands = (nav.userAgentData?.brands || []).map((b) => b.brand);
  if (nav.brave || brands.includes("Brave")) return "brave";
  if (brands.includes("Microsoft Edge") || /\bEdgA?\//.test(ua)) return "edge";
  if (brands.includes("Opera") || /\bOPR\/|\bOPT\//.test(ua)) return "opera";
  if (/SamsungBrowser\//.test(ua)) return "samsung";
  if (/Firefox\//.test(ua)) return "firefox";
  if (brands.includes("Google Chrome")) return "chrome";
  if (brands.length) return "other"; // another Chromium browser: the API is there, Google's service isn't
  if (/Chrome\//.test(ua)) return "chrome";
  if (/Safari\//.test(ua)) return "safari";
  return "other";
}

/** Browsers with a real speech service behind voice typing. */
export const hasVoiceService = (kind: BrowserKind) => kind === "chrome" || kind === "safari";

/** Browsers whose voice typing is known to fail: the API is there, no usable service behind it. Edge (tested
 *  2026-12-11, tests/voice/stt-roundtrip.cjs --browser edge): Urdu gave "network" 8/8, English 91% wrong words. */
export const voiceTypingFails = (kind: BrowserKind) => kind === "edge" || kind === "brave" || kind === "opera" || kind === "inapp";

/** Why voice typing stopped, in terms a parent can act on (the screen words each one: components/voiceMessages.ts). */
export type MicProblem = "blocked" | "insecure" | "notFound" | "noSpeech" | "offline" | "service" | "browser" | "langMissing" | "failed";

/** Maps a speech-recognition error code to a problem; null for "aborted" (the parent or Bloom 21 stopped it). */
export function micProblem(code: string, kind: BrowserKind = browserKind()): MicProblem | null {
  const service = hasVoiceService(kind);
  switch (code) {
    case "aborted": return null;
    case "not-allowed": return typeof window !== "undefined" && window.isSecureContext === false ? "insecure" : "blocked";
    case "audio-capture": return "notFound";
    case "no-speech": return voiceTypingFails(kind) ? "browser" : "noSpeech"; // there, the service is the likelier cause
    case "network": return typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : service ? "service" : "browser";
    case "language-not-supported": return service ? "langMissing" : "browser";
    case "service-not-allowed": return service ? "service" : "browser";
    default: return "failed";
  }
}

/** "not-allowed" also comes from a speech service that refuses: if the microphone itself is allowed, say so. */
async function notAllowedProblem(kind: BrowserKind): Promise<MicProblem> {
  const base = micProblem("not-allowed", kind) as MicProblem;
  if (base === "insecure" || kind === "safari") return base; // Safari asks separately for speech recognition
  try {
    const s = await navigator.permissions.query({ name: "microphone" });
    if (s.state === "granted") return hasVoiceService(kind) ? "service" : "browser";
  } catch { /* the browser can't say */ }
  return base;
}

export interface ListenCallbacks {
  /** Live text while the parent speaks: the words so far, including ones still being guessed. */
  onText(text: string): void;
  /** Listening ended without a problem. `text` is what was heard: the final words, or the last best guess when the
   *  browser ended before finishing them (a parent who uses voice may not read the box, so it is sent anyway);
   *  "" when the parent stopped before saying anything. */
  onDone(text: string): void;
  /** Listening ended with a problem the screen should explain. */
  onProblem(problem: MicProblem, code: string): void;
}
export interface Listening { stop(): void; cancel(): void }

const NO_START_MS = 8000;      // a browser that shows no sign of listening by then won't (Edge can do nothing at all)
const PROMPT_WAIT_MS = 60000;  // ...unless its "allow the microphone?" question is still open
const MAX_LISTEN_MS = 30000;   // a session that never ends is ended
const STOP_GRACE_MS = 5000;    // after Stop, the browser gets this long to deliver the last words and end (Google can be slow)
const PAUSE_END_MS = 2000;     // continuous mode: a pause this long ends the question
const FIRST_WORDS_MS = 10000;  // continuous mode: no words at all by then ends it ("didn't hear anything")

/**
 * Voice typing with every way it can fail turned into a problem the parent can act on. Browsers fail in three
 * ways: an error code, ending without hearing anything, or doing nothing at all (and ignoring Stop); all three
 * end in exactly one onDone or onProblem call, so the mic button can never stay stuck on "listening".
 */
export function startListening(lang: "ur" | "en", cb: ListenCallbacks): Listening | null {
  const kind = browserKind();
  // In one-utterance mode Chrome stops at the first pause: "My baby is not feeding well. What should I do?" was
  // sent as "my baby is not feeding well" (tests/voice/stt-roundtrip.cjs). So desktop Chrome listens through
  // pauses and Bloom 21 ends the question after a 2-second silence. Elsewhere one utterance, as before: Chrome on
  // Android is known to repeat words in continuous mode, and the other browsers aren't tested.
  const continuous = kind === "chrome" && !/Android/i.test(navigator.userAgent);
  const rec = createRecognizer(lang, continuous);
  if (!rec) return null;
  const startedAt = Date.now();
  let finalText = "", lastText = "", alive = false, stopped = false, done = false, cancelled = false, code = "";
  let problem: Promise<MicProblem | null> | null = null;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let grace: ReturnType<typeof setTimeout> | undefined;
  let pause: ReturnType<typeof setTimeout> | undefined;

  const finish = async () => {
    if (done) return;
    done = true;
    clearTimeout(watchdog); clearTimeout(grace); clearTimeout(pause);
    const p = problem ? await problem : null;
    if (cancelled) return;
    if (p) return cb.onProblem(p, code);
    // The final words; else the last best guess (the browser ended before finishing them: under load Google's final
    // text can come late, and leaving it in the box sent nothing; tests/voice/stt-roundtrip.cjs).
    const text = finalText.trim() || lastText;
    if (text) return cb.onDone(text);
    // Nothing heard and no error: a quick tap-and-stop needs no message. Otherwise the room was quiet, or the
    // browser listened without a working speech service (Edge does this).
    if (stopped && Date.now() - startedAt < 2500) return cb.onDone("");
    cb.onProblem(hasVoiceService(kind) ? "noSpeech" : "browser", code || "no-result");
  };
  const fail = (p: MicProblem, c: string) => {
    if (done) return;
    problem = Promise.resolve(p); code = c;
    try { rec.abort(); } catch { /* already ended */ }
    void finish();
  };
  const endSoon = () => {
    try { rec.stop(); } catch { /* already ended */ }
    clearTimeout(grace);
    grace = setTimeout(() => { try { rec.abort(); } catch { /* already ended */ } void finish(); }, STOP_GRACE_MS);
  };
  const arm = (ms: number, then: () => void) => { clearTimeout(watchdog); watchdog = setTimeout(then, ms); };
  const noStart = () => fail(hasVoiceService(kind) ? "service" : "browser", "no-start");
  const endAfter = (ms: number) => { if (!continuous) return; clearTimeout(pause); pause = setTimeout(() => { if (!done) endSoon(); }, ms); };
  const live = () => { if (!alive) { alive = true; arm(MAX_LISTEN_MS, endSoon); endAfter(FIRST_WORDS_MS); } };

  rec.onstart = live;
  rec.onaudiostart = live;
  rec.onresult = (e) => {
    live();
    let fin = "", interim = "";
    for (let i = 0; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript; else interim += r[0].transcript; }
    finalText = fin;
    if ((fin + interim).trim()) lastText = (fin + interim).replace(/\s+/g, " ").trim();
    cb.onText(fin + interim);
    endAfter(PAUSE_END_MS);
  };
  rec.onerror = (e) => {
    live();
    if (e.error === "aborted" || problem) return;
    code = e.error;
    problem = e.error === "not-allowed" ? notAllowedProblem(kind) : Promise.resolve(micProblem(e.error, kind));
  };
  rec.onend = () => { void finish(); };

  arm(NO_START_MS, noStart);
  navigator.permissions?.query({ name: "microphone" })
    .then((s) => { if (!alive && !done && s.state === "prompt") arm(PROMPT_WAIT_MS, noStart); })
    .catch(() => { /* the browser can't say */ });
  try { rec.start(); } catch (err) { fail("failed", (err as Error)?.name || "start"); }

  return {
    stop() { if (!done) { stopped = true; endSoon(); } },
    /** Ends silently (the screen is going away). */
    cancel() { done = true; cancelled = true; clearTimeout(watchdog); clearTimeout(grace); clearTimeout(pause); try { rec.abort(); } catch { /* already ended */ } },
  };
}

type SpeakLang = "ur" | "roman" | "en";

// Chrome loads the voice list asynchronously; warm it up so pickVoice() sees installed Urdu voices.
if (typeof window !== "undefined" && window.speechSynthesis) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", () => window.speechSynthesis.getVoices());
}

let currentAudio: HTMLAudioElement | null = null;
let generation = 0; // bumps on stop; queued items from an older generation are dropped
let queue: Promise<void> = Promise.resolve();

function cleanForSpeech(text: string) {
  return text.replace(/\s?\[\d+(?:\s*[,،]\s*\d+)*\]/g, "").replace(/[*#_`>]/g, "").replace(/https?:\/\/\S+/g, "").replace(/⚠️/g, "").replace(/^\s*-\s+/gm, "").trim();
}

function pickVoice(lang: "ur" | "en"): SpeechSynthesisVoice | null {
  const voices = (typeof window !== "undefined" && window.speechSynthesis?.getVoices()) || [];
  if (lang === "ur") return voices.find((v) => /^ur(-|_|$)/i.test(v.lang)) || null;
  return voices.find((v) => /^en-(IN|PK|GB)/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang)) || null;
}

function playBrowser(clean: string, vlang: "ur" | "en"): Promise<void> {
  return new Promise((resolve) => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!synth) return resolve();
    const u = new SpeechSynthesisUtterance(clean);
    const v = pickVoice(vlang);
    if (v) u.voice = v;
    u.lang = v?.lang || (vlang === "ur" ? "ur-PK" : "en-US");
    u.rate = 0.95;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    synth.speak(u);
  });
}

function playBlob(blob: Blob): Promise<void> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudio = audio;
    const done = () => { URL.revokeObjectURL(url); if (currentAudio === audio) currentAudio = null; resolve(); };
    audio.onended = done;
    audio.onerror = done;
    audio.onpause = () => { if (audio.currentTime < audio.duration) done(); };
    audio.play().catch(done);
  });
}

async function fetchServerAudio(clean: string, lang: SpeakLang): Promise<Blob | null> {
  try {
    const res = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: clean, lang }) });
    return res.ok ? await res.blob() : null;
  } catch {
    return null;
  }
}

/** Stop all speech and drop anything queued. */
export function stopSpeaking() {
  generation++;
  if (typeof window === "undefined") return;
  window.speechSynthesis?.cancel();
  if (currentAudio) { currentAudio.pause(); currentAudio = null; }
  queue = Promise.resolve();
}

/**
 * Add text to the speech queue. Items play one after another (an emergency message is never cut off
 * by the answer that follows). Server audio is fetched immediately so it is ready when its turn comes.
 * Order of voices: device Urdu/English voice (offline, e.g. Google TTS on Android) → server neural voice → browser default.
 */
export function enqueueSpeech(text: string, lang: SpeakLang, onEnd?: () => void): Promise<void> {
  const clean = cleanForSpeech(text);
  const gen = generation;
  if (!clean) { onEnd?.(); return queue; }
  const vlang = lang === "en" ? "en" : "ur";
  // Roman Urdu read by an Urdu-script device voice sounds wrong; the server voice handles it.
  const useDevice = lang !== "roman" && !!pickVoice(vlang);
  const audioP = useDevice ? Promise.resolve(null) : fetchServerAudio(clean, lang);
  queue = queue.then(async () => {
    if (gen !== generation) return;
    if (useDevice) { await playBrowser(clean, vlang); return; }
    const blob = await audioP;
    if (gen !== generation) return;
    if (blob) await playBlob(blob);
    else await playBrowser(clean, vlang);
  }).then(() => { if (gen === generation) onEnd?.(); });
  return queue;
}

/** Stop whatever is playing and speak this text now. */
export function speak(text: string, lang: SpeakLang, onEnd?: () => void): Promise<void> {
  stopSpeaking();
  return enqueueSpeech(text, lang, onEnd);
}
