"use client";
import { useEffect, useRef, useState } from "react";
import type { Msg } from "@/lib/i18n";
import { T } from "@/components/i18n/T";
import { browserKind, speechRecognitionSupported, startListening, type BrowserKind, type Listening } from "@/components/voice";
import { micHint, micMessage } from "@/components/voiceMessages";

/**
 * Voice Check — a test page for HUMAN testers (automated browsers are refused by the speech services).
 * A parent or tester reads each sentence aloud; the page compares what the phone heard with the sentence
 * and scores it (word error rate). Use it on the phones and in the places parents really use: home, noise, accents.
 */
const SENTENCES = [
  "میرا بچہ دودھ ٹھیک سے نہیں پیتا",
  "بچے کے ہونٹ نیلے ہو رہے ہیں",
  "لاہور میں بچوں کے دل کا ڈاکٹر کہاں ملے گا",
  "کیا ڈاؤن سنڈروم ماں کی غلطی ہے",
  "میرا بیٹا دو سال کا ہے اور ابھی تک نہیں بولتا",
  "بچے کو بخار ہے اور وہ تین ہفتے کا ہے",
  "بچہ رات کو سوتے ہوئے خراٹے لیتا ہے",
  "تھائیرائیڈ کا ٹیسٹ کب کروانا چاہیے",
];

function norm(s: string): string[] {
  return s.normalize("NFC")
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/ي|ى/g, "ی").replace(/ك/g, "ک").replace(/ة|ه|ۀ/g, "ہ")
    .replace(/[۔،؟!?,.]/g, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
}
function wordErrorRate(ref: string, hyp: string): number {
  const a = norm(ref), b = norm(hyp);
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return a.length ? Math.min(1, d[a.length][b.length] / a.length) : 1;
}

interface Result { heard: string; wer: number }

export default function VoiceCheck() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [results, setResults] = useState<(Result | null)[]>(SENTENCES.map(() => null));
  const [active, setActive] = useState<number | null>(null);
  const [err, setErr] = useState<{ msg: Msg; code: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [browser, setBrowser] = useState<BrowserKind>("other");
  const listenRef = useRef<Listening | null>(null);

  useEffect(() => { setSupported(speechRecognitionSupported()); setBrowser(browserKind()); }, []);
  useEffect(() => () => listenRef.current?.cancel(), []);

  function read(i: number) {
    if (active != null) { listenRef.current?.stop(); return; }
    setErr(null); setActive(i);
    let last = ""; // half-heard words count when the tester presses Stop before the browser is sure
    const l = startListening("ur", {
      onText: (t) => { last = t; },
      onDone: (t) => {
        listenRef.current = null; setActive(null);
        const heard = (t || last).trim();
        if (heard) setResults((xs) => xs.map((x, k) => (k === i ? { heard, wer: wordErrorRate(SENTENCES[i], heard) } : x)));
      },
      onProblem: (problem, code) => { listenRef.current = null; setActive(null); setErr({ msg: micMessage(problem, code, browser, "ur"), code }); },
    });
    if (!l) { setActive(null); setSupported(false); return; }
    listenRef.current = l;
  }
  const hint = supported ? micHint(browser, "ur") : null;

  const done = results.filter((x): x is Result => !!x);
  const avg = done.length ? done.reduce((a, b) => a + b.wer, 0) / done.length : null;
  const summary = `Bloom 21 voice check —${new Date().toLocaleString()}\nDevice/browser: ${typeof navigator !== "undefined" ? navigator.userAgent : ""}\n` +
    SENTENCES.map((s, i) => `${i + 1}. ${results[i] ? `${Math.round(results[i]!.wer * 100)}% errors — heard: ${results[i]!.heard}` : "not read"}`).join("\n") +
    (avg != null ? `\nAverage word error rate: ${Math.round(avg * 100)}% (${done.filter((d) => d.wer <= 0.25).length}/${done.length} sentences good)` : "");

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold">Voice check <span className="urdu-inline text-brand">آواز کی جانچ</span></h1>
        <p className="text-sm text-ink-2">For testers: read each sentence aloud in your normal voice. The page checks how well the phone understood Urdu. Try it at home, with background noise, and with different speakers.</p>
      </div>
      {supported === false && (
        <div className="rounded-xl border-2 border-amber bg-amber-soft p-4 text-sm">
          <b>This browser has no voice typing.</b> This is common in WhatsApp&apos;s and Facebook&apos;s built-in browsers and in Firefox. Open this page in <b>Chrome</b>.
          <div className="urdu mt-1">اس براؤزر میں آواز سے لکھنے کی سہولت نہیں۔ یہ صفحہ کروم میں کھولیں۔</div>
        </div>
      )}
      {hint && <div className="rounded-xl bg-amber-soft p-3 text-sm" data-testid="mic-hint"><T s={hint} variant="stack" /></div>}
      <ol className="space-y-3">
        {SENTENCES.map((s, i) => {
          const res = results[i];
          return (
            <li key={s} className="card p-4">
              <div className="flex items-start gap-3">
                <span className="mt-1 text-sm font-bold text-ink-2">{i + 1}.</span>
                <div className="flex-1">
                  <div className="urdu text-lg">{s}</div>
                  {res && (
                    <div className={`mt-1 rounded-lg p-2 text-sm ${res.wer <= 0.25 ? "bg-brand-soft" : "bg-amber-soft"}`}>
                      <span className="font-bold">{res.wer <= 0.25 ? "✓ Understood" : "✗ Misheard"} · {Math.round(res.wer * 100)}% word errors</span>
                      <div className="urdu">{res.heard}</div>
                    </div>
                  )}
                </div>
                <button onClick={() => read(i)} disabled={supported === false || (active != null && active !== i)}
                  className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-xl text-white disabled:opacity-40 ${active === i ? "listening bg-danger" : "bg-brand"}`}
                  aria-label={`Read sentence ${i + 1}`}>{active === i ? "■" : "🎤"}</button>
              </div>
            </li>
          );
        })}
      </ol>
      {err && (
        <div role="alert" className="rounded-xl bg-amber-soft p-3 text-sm" data-testid="mic-problem">
          <T s={err.msg} variant="stack" />
          <div className="mt-1 text-xs text-ink-2">Browser code: {err.code}</div>
        </div>
      )}
      {avg != null && (
        <div className="card p-4">
          <div className="text-lg font-bold">Average: {Math.round(avg * 100)}% word errors — {done.filter((d) => d.wer <= 0.25).length} of {done.length} sentences understood</div>
          <p className="mt-1 text-xs text-ink-2">Good: under 25% errors. Small mistakes (one word) usually still give the right answer, because the assistant also reads spelling variants.</p>
          <button onClick={async () => { try { await navigator.clipboard.writeText(summary); setCopied(true); } catch { setCopied(false); } }} className="btn btn-ghost mt-2 text-sm">
            {copied ? "Copied ✓" : "📋 Copy results to share"}
          </button>
        </div>
      )}
    </div>
  );
}
