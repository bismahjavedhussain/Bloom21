/* What the screen says when voice typing can't work or stops with a problem (Sage's composer, the helper, the registration form, /voice-check). */
import { fmt, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { voiceTypingFails, type BrowserKind } from "./voice";
import type { VoiceProblem } from "./useVoiceInput";

const G = S.sage;
const C = S.child;

const NAMES: Partial<Record<BrowserKind, Msg>> = {
  edge: G.browserEdge, brave: G.browserBrave, opera: G.browserOpera, firefox: G.browserFirefox, samsung: G.browserSamsung, inapp: G.browserInApp,
};
export const browserLabel = (kind: BrowserKind): Msg => NAMES[kind] || G.browserThis;

/** Edge's speech service rejects Urdu straight away (a "network" error within 2 s, with any audio). */
const noUrdu = (kind: BrowserKind, lang: "ur" | "en") => kind === "edge" && lang === "ur";

/** In browsers whose voice typing is known to fail, warn before the parent tries (not needed when the server records instead). */
export function micHint(kind: BrowserKind, lang: "ur" | "en", recorder = false): Msg | null {
  if (recorder) return null;
  if (noUrdu(kind, lang)) return fmt(G.micNoUrdu, { browser: browserLabel(kind) });
  return voiceTypingFails(kind) ? fmt(G.micHint, { browser: browserLabel(kind) }) : null;
}

/** This browser has no voice typing at all. */
export const noVoiceTyping = (kind: BrowserKind): Msg => fmt(G.micBrowser, { browser: browserLabel(kind) });

const PLAIN: Partial<Record<VoiceProblem, Msg>> = {
  blocked: G.micBlocked, insecure: G.micInsecure, notFound: G.micNotFound, noSpeech: G.micNoSpeech, offline: G.micOffline, service: G.micService,
  useRecorder: G.micUseRecorder, busy: G.micBusy,
};

/** The same problems on a form (registering a child): Sage's texts speak of "Sage" and "your question". */
const FORM: Partial<Record<VoiceProblem, Msg>> = {
  browser: C.noVoice, noSpeech: C.voiceQuiet, offline: C.voiceOffline,
  insecure: C.voiceFailed, service: C.voiceFailed, langMissing: C.voiceFailed, busy: C.voiceFailed, failed: C.voiceFailed,
};
export const formMicMessage = (problem: VoiceProblem): Msg => FORM[problem] ?? PLAIN[problem] ?? C.voiceFailed;

/** What to tell the parent when voice typing stopped with a problem. `lang` is the language the mic was listening for. */
export function micMessage(problem: VoiceProblem, code: string, kind: BrowserKind, lang: "ur" | "en"): Msg {
  if (problem === "browser") return noUrdu(kind, lang) ? fmt(G.micNoUrdu, { browser: browserLabel(kind) }) : noVoiceTyping(kind);
  if (problem === "langMissing") {
    const [language, other] = lang === "ur" ? [G.micLangUrdu, G.micLangEnglish] : [G.micLangEnglish, G.micLangUrdu];
    return fmt(G.micLangMissing, { language, other });
  }
  return PLAIN[problem] ?? fmt(G.micFailed, { code });
}
