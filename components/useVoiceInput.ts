"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { browserKind, speechRecognitionSupported, startListening, stopSpeaking, voiceTypingFails, type BrowserKind, type Listening, type MicProblem } from "./voice";
import { recordSpeech, sttAvailable, SttClientError, transcribe, type Recording } from "./recorder";

/** Why the mic stopped; "useRecorder" = the browser failed, so the next tap records for the server instead. */
export type VoiceProblem = MicProblem | "useRecorder" | "busy";
/** starting = the microphone is opening (a parent who speaks now would be lost), recording = sound is arriving. */
export type VoicePhase = "idle" | "listening" | "starting" | "recording" | "transcribing";

const RECORD_KEY = "b21_mic_record"; // this browser session: record instead of the browser's voice typing

/**
 * One mic, three ways: the browser's own voice typing (live text; Chrome and Safari), or recording + the server's
 * speech-to-text (Gemini, /api/stt) when the browser has none, is known to fail (Edge rejects Urdu), or just failed.
 * Every way ends in onFinal(text) or one explained problem; the button can't get stuck.
 */
export function useVoiceInput({ lang, onText, onFinal }: { lang: "ur" | "en"; onText: (t: string) => void; onFinal: (t: string) => void }) {
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [problem, setProblem] = useState<{ problem: VoiceProblem; code: string; lang: "ur" | "en" } | null>(null);
  const [level, setLevel] = useState(0);
  const [kind, setKind] = useState<BrowserKind>("other");
  const [webSpeech, setWebSpeech] = useState(true);
  const [stt, setStt] = useState(false);
  const [recordMode, setRecordMode] = useState(false);
  const listenRef = useRef<Listening | null>(null);
  const recRef = useRef<Recording | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cb = useRef({ onText, onFinal });
  useEffect(() => { cb.current = { onText, onFinal }; }); // always the latest callbacks

  useEffect(() => {
    setWebSpeech(speechRecognitionSupported());
    setKind(browserKind());
    try { if (sessionStorage.getItem(RECORD_KEY) === "1") setRecordMode(true); } catch { /* storage blocked */ }
    let live = true;
    void sttAvailable().then((a) => { if (live) setStt(a); });
    return () => { live = false; listenRef.current?.cancel(); recRef.current?.cancel(); abortRef.current?.abort(); };
  }, []);

  const recorder = stt && (recordMode || !webSpeech || voiceTypingFails(kind));
  /** False only when neither the browser nor the server can do it (the button is then disabled with a reason). */
  const available = webSpeech || stt;

  const startRecording = useCallback((l: "ur" | "en") => {
    setPhase("starting");
    recRef.current = recordSpeech({
      onStart: () => setPhase((p) => (p === "starting" ? "recording" : p)),
      onLevel: setLevel,
      onEnd: async (r) => {
        recRef.current = null;
        setLevel(0);
        if ("error" in r) { setPhase("idle"); setProblem({ problem: r.error, code: r.name || r.error, lang: l }); return; }
        if (!r.heard) { setPhase("idle"); setProblem({ problem: "noSpeech", code: "quiet", lang: l }); return; }
        setPhase("transcribing");
        const ac = new AbortController();
        abortRef.current = ac;
        try {
          const text = await transcribe(r.wav, l, ac.signal);
          setPhase("idle");
          if (text) cb.current.onFinal(text);
          else setProblem({ problem: "noSpeech", code: "empty", lang: l });
        } catch (e) {
          if (ac.signal.aborted) return;
          setPhase("idle");
          const err = e as SttClientError;
          const offline = typeof navigator !== "undefined" && navigator.onLine === false;
          setProblem({ problem: offline || err.status === undefined ? "offline" : err.status === 429 ? "busy" : "failed", code: err.code || (e as Error).name, lang: l });
        } finally { abortRef.current = null; }
      },
    });
  }, []);

  const start = useCallback(() => {
    if (phase === "listening") { listenRef.current?.stop(); return; }
    if (phase === "recording") { recRef.current?.stop(); return; }
    // Tapped again before the microphone opened: nothing was said yet, so just stop, with no message.
    if (phase === "starting") { recRef.current?.cancel(); recRef.current = null; setLevel(0); setPhase("idle"); return; }
    if (phase === "transcribing") return;
    setProblem(null);
    stopSpeaking();
    const l = lang;
    if (recorder) { startRecording(l); return; }
    const h = startListening(l, {
      onText: (t) => cb.current.onText(t),
      onDone: (t) => { listenRef.current = null; setPhase("idle"); if (t) cb.current.onFinal(t); },
      onProblem: (p, code) => {
        listenRef.current = null;
        setPhase("idle");
        // The browser's voice typing can't do it, but the server can: switch for the rest of this visit.
        if (stt && (p === "browser" || p === "service" || p === "langMissing")) {
          setRecordMode(true);
          try { sessionStorage.setItem(RECORD_KEY, "1"); } catch { /* storage blocked */ }
          setProblem({ problem: "useRecorder", code, lang: l });
          return;
        }
        setProblem({ problem: p, code, lang: l });
      },
    });
    if (!h) { if (stt) startRecording(l); else setWebSpeech(false); return; }
    listenRef.current = h;
    setPhase("listening");
  }, [phase, lang, recorder, stt, startRecording]);

  return { phase, problem, level, kind, available, recorder, stt, webSpeech, start, clearProblem: () => setProblem(null) };
}
