/**
 * Voice typing with the real speech service: does the browser write down what a parent says?
 * The app's own voice (/api/tts) speaks each sentence. The audio goes straight into the recogniser the app uses
 * (SpeechRecognition, ur-PK or en-US, interim results on, as in components/voice.ts), passed as an audio track
 * (recognition.start(track)), and the browser's speech service writes it down. We compare the words.
 *   npm run test:voice-stt                          Google Chrome (Google's service, as on Android phones)
 *   npm run test:voice-stt -- --browser edge        Microsoft Edge (its service rejects Urdu: shows the problem)
 *   add --events to print every speech event
 * Needs the dev server (for /api/tts), the internet, and the browser. It opens one window off-screen:
 * the speech services don't answer headless browsers.
 * Limits: a synthetic voice is clearer than real parents (accents, background noise, cheap phone mics), so the
 * result is a best case. People test the real thing on /voice-check (docs/TESTING.md).
 * History: until 2026-12-11 this test played a WAV file into the browser's fake microphone. It always failed:
 * it ran in Edge by mistake (the browser was chosen after the helpers had loaded), and the fake microphone's
 * timing garbled the speech even in Chrome. Passing an audio track fixed both.
 */
const fs = require("node:fs");

const want = process.argv.includes("--browser") ? process.argv[process.argv.indexOf("--browser") + 1] : "chrome";
const EXES = {
  chrome: ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"],
  edge: ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "/usr/bin/microsoft-edge"],
};
const exe = process.env.VOICE_BROWSER || (EXES[want] || []).find((p) => fs.existsSync(p));
if (!exe) { console.error(`No ${want} browser found. Set VOICE_BROWSER to its executable.`); process.exit(1); }
process.env.E2E_BROWSER = exe; // before loading the helpers: they read it once, when loaded
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("../e2e/helpers.cjs");
const showEvents = process.argv.includes("--events");
const tid = (id) => `[data-testid='${id}']`;

// Part 2: questions with a pause in the middle, spoken into Sage's own mic button (components/voice.ts).
const QUESTIONS = [
  ["ur", "میرا بچہ دودھ ٹھیک سے نہیں پیتا۔ میں کیا کروں؟"],
  ["en", "My baby is not feeding well. What should I do?"],
];

/** In the page, before the app loads: the next recogniser start() listens to a prepared sound instead of the microphone. */
function feedSpeech() {
  for (const C of new Set([window.SpeechRecognition, window.webkitSpeechRecognition].filter(Boolean))) {
    const orig = C.prototype.start;
    C.prototype.start = function () {
      const buf = window.__speechBuf;
      if (!buf) return orig.call(this);
      window.__speechBuf = null;
      const ctx = window.__speechCtx;
      const dest = ctx.createMediaStreamDestination();
      const src = ctx.createBufferSource(); src.buffer = buf; src.connect(dest);
      orig.call(this, dest.stream.getAudioTracks()[0]);
      src.start(ctx.currentTime + 0.3);
      window.__speechEndsAt = Date.now() + 300 + buf.duration * 1000;
    };
  }
}

// The 8 sentences of /voice-check, then English ones (the mic has an English setting too).
const SENTENCES = [
  ["ur", "میرا بچہ دودھ ٹھیک سے نہیں پیتا"],
  ["ur", "بچے کے ہونٹ نیلے ہو رہے ہیں"],
  ["ur", "لاہور میں بچوں کے دل کا ڈاکٹر کہاں ملے گا"],
  ["ur", "کیا ڈاؤن سنڈروم ماں کی غلطی ہے"],
  ["ur", "میرا بیٹا دو سال کا ہے اور ابھی تک نہیں بولتا"],
  ["ur", "بچے کو بخار ہے اور وہ تین ہفتے کا ہے"],
  ["ur", "بچہ رات کو سوتے ہوئے خراٹے لیتا ہے"],
  ["ur", "تھائیرائیڈ کا ٹیسٹ کب کروانا چاہیے"],
  ["en", "Is Down syndrome the mother's fault?"],
  ["en", "Where can I find a heart doctor for children in Lahore?"],
  ["en", "My son is two years old and is not talking yet."],
];
// Pass marks: the service writes down most words, on average and in nearly every sentence.
const MAX_AVG_WER = 0.15, MAX_SENTENCE_WER = 0.25;

// Number words and digits are the same answer ("دو سال" is written "2 سال").
const NUMBERS = { ایک: "1", دو: "2", تین: "3", چار: "4", پانچ: "5", چھ: "6", سات: "7", آٹھ: "8", نو: "9", دس: "10",
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10" };
// Normalise for comparison: unify Arabic/Urdu letter variants, drop diacritics, punctuation and case.
function norm(s) {
  return s.normalize("NFC").toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[ةهۀ]/g, "ہ")
    .replace(/[۔،؟!?,.]/g, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean)
    .map((w) => NUMBERS[w] || w);
}
function wer(ref, hyp) {
  const a = norm(ref), b = norm(hyp);
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return a.length ? Math.min(1, d[a.length][b.length] / a.length) : 1;
}

/** Runs in the page: play the audio into the recogniser as a track and return what it wrote down. */
async function recognise(b64, lang) {
  const t0 = performance.now(); const events = [];
  const at = (n, x) => events.push(`${String(Math.round(performance.now() - t0)).padStart(6)} ms  ${n}${x ? "  " + x : ""}`);
  const C = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!C) return { said: "", error: "no SpeechRecognition API", events };
  const ctx = new AudioContext();
  const buf = await ctx.decodeAudioData(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer);
  const dest = ctx.createMediaStreamDestination();
  const src = ctx.createBufferSource(); src.buffer = buf; src.connect(dest);
  const r = new C(); r.lang = lang; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  ["start", "audiostart", "speechstart", "speechend", "audioend", "nomatch"].forEach((n) => r.addEventListener(n, () => at(n)));
  return new Promise((resolve) => {
    let said = "", error = "", finished = false;
    const done = () => { if (finished) return; finished = true; try { src.stop(); } catch { /* not started */ } ctx.close(); resolve({ said: said.trim(), error, events }); };
    r.onresult = (e) => {
      said = ""; for (let k = 0; k < e.results.length; k++) if (e.results[k].isFinal) said += e.results[k][0].transcript + " ";
      at("result", JSON.stringify([...e.results].map((x) => (x.isFinal ? "FINAL " : "") + x[0].transcript)));
    };
    r.onerror = (e) => { error = e.error; at("error", e.error); };
    r.onend = () => { at("end"); done(); };
    try { r.start(dest.stream.getAudioTracks()[0]); } catch (e) { error = `start(track) not supported: ${e.name}`; return done(); }
    src.start(ctx.currentTime + 0.3);
    setTimeout(() => { try { r.abort(); } catch { /* ended */ } error = error || "timeout"; done(); }, 25000);
  });
}

(async () => {
  const r = reporter(`Voice typing with the real speech service (${want})`);
  console.log(`Browser: ${exe}`);
  const audio = [];
  for (const [lang, text] of SENTENCES) {
    const res = await fetch(`${BASE}/api/tts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lang }) });
    audio.push(res.ok ? Buffer.from(await res.arrayBuffer()).toString("base64") : null);
  }
  const { browser, close } = await launchBrowser({ headless: false, args: ["--window-position=-3000,-3000", "--window-size=800,600"] });
  const byLang = { ur: [], en: [] };
  try {
    const page = await browser.newPage();
    await page.goto(`${BASE}/emergency`, { waitUntil: "networkidle2", timeout: 120000 });
    // Part 1: how well the service writes down one phrase at a time (each sentence printed; the checks are below).
    const errors = [];
    for (const [i, [lang, text]] of SENTENCES.entries()) {
      if (!audio[i]) { errors.push(`${lang} ${i + 1}: /api/tts failed`); continue; }
      const out = await page.evaluate(recognise, audio[i], lang === "ur" ? "ur-PK" : "en-US");
      if (showEvents) console.log(`  «${text}»\n    ${out.events.join("\n    ")}`);
      if (out.error && !out.said) { errors.push(`${lang} ${i + 1}: «${text}» → error "${out.error}"`); console.log(`    ${lang} ${i + 1}: error "${out.error}"`); continue; }
      const e = wer(text, out.said);
      byLang[lang].push(e);
      console.log(`    ${lang} ${i + 1}: ${String(Math.round(e * 100)).padStart(3)}% word errors  «${text}» → «${out.said}»`);
    }
    r.check("The speech service answers every sentence (no errors)", errors.length === 0, errors.slice(0, 3).join(" | "));
    for (const [lang, name] of [["ur", "Urdu"], ["en", "English"]]) {
      const xs = byLang[lang], n = SENTENCES.filter(([l]) => l === lang).length;
      const avg = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 1, good = xs.filter((x) => x <= MAX_SENTENCE_WER).length;
      r.check(`${name}: on average at most ${MAX_AVG_WER * 100}% of words wrong`, xs.length === n && avg <= MAX_AVG_WER, `${Math.round(avg * 100)}% over ${xs.length} sentences`);
      r.check(`${name}: all but at most one sentence under ${MAX_SENTENCE_WER * 100}% wrong`, good >= n - 1, `${good}/${n}`);
    }

    // Part 2: the parent taps Sage's mic and asks a question with a pause in it; all of it must be sent.
    // /api/chat is answered by the test (no AI run, nothing saved); what Sage sends is recorded.
    const u = await userPage(browser, DEMO.newMother, { width: 520, height: 900 }, { langs: "ur" });
    const sent = [];
    await u.page.setRequestInterception(true);
    u.page.on("request", (req) => {
      if (req.method() === "POST" && req.url().endsWith("/api/chat")) {
        sent.push({ message: JSON.parse(req.postData() || "{}").message || "", at: Date.now() });
        return req.respond({ status: 200, contentType: "application/x-ndjson", body: `${JSON.stringify({ type: "token", text: "(test)" })}\n${JSON.stringify({ type: "done", tookMs: 1 })}\n` });
      }
      return req.continue();
    });
    await u.page.evaluateOnNewDocument(feedSpeech);
    await u.page.goto(`${BASE}/sage`, { waitUntil: "networkidle2", timeout: 120000 });
    await sleep(1500);
    for (const [lang, text] of QUESTIONS) {
      const res = await fetch(`${BASE}/api/tts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lang }) });
      const b64 = Buffer.from(await res.arrayBuffer()).toString("base64");
      await u.page.evaluate(async (b) => {
        window.__speechCtx = window.__speechCtx || new AudioContext();
        await window.__speechCtx.resume();
        window.__speechBuf = await window.__speechCtx.decodeAudioData(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer);
      }, b64);
      await u.page.$eval(tid(lang === "ur" ? "mic-ur" : "mic-en"), (b) => b.click());
      const before = sent.length;
      await u.page.$eval(tid("sage-mic"), (b) => b.click());
      for (let k = 0; k < 60 && sent.length === before; k++) await sleep(500);
      const got = sent[before];
      const endsAt = await u.page.evaluate(() => window.__speechEndsAt || 0);
      const e = got ? wer(text, got.message) : 1;
      // When nothing was sent, say what the screen shows instead (the mic's message, the box, the mic's state).
      const why = got ? "" : await u.page.evaluate(() => JSON.stringify({
        problem: document.querySelector("[data-testid='mic-problem']")?.textContent || null,
        box: document.querySelector("[data-testid='sage-input']")?.value || "",
        phase: document.querySelector("[data-testid='sage-mic']")?.dataset.phase,
      }));
      r.check(`Sage's mic, ${lang}: the whole question with a pause is sent (${Math.round(e * 100)}% word errors)`, !!got && e <= 0.25,
        got ? `«${text}» → «${got.message}», sent ${((got.at - endsAt) / 1000).toFixed(1)} s after the parent stopped speaking` : `nothing was sent within 30 s; ${why}`);
      await u.page.waitForFunction(() => document.querySelector("[data-testid='sage-mic']").getAttribute("aria-pressed") === "false", { timeout: 10000, polling: 200 }).catch(() => {});
      await sleep(1000);
    }
  } finally { await close(); }
  r.done();
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
