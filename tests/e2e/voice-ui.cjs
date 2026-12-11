/**
 * Voice UI test: with a stand-in speech recogniser (real recognisers refuse automated browsers), check that
 * Sage turns a spoken Urdu question into a message, answers in Urdu, and reads the answer aloud.
 *   node tests/e2e/voice-ui.cjs
 * Signed in as the demo new mother with Urdu chosen (she prefers Urdu and voice). Deletes only the chat it creates.
 */
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const SPOKEN = "میرا بچہ دودھ ٹھیک سے نہیں پیتا";
const r = reporter("Voice UI");
const tid = (id) => `[data-testid='${id}']`;

function fakeVoice(spoken) {
  class FakeRecognition {
    constructor() { this.lang = ""; this.onresult = null; this.onend = null; this.onerror = null; }
    start() {
      window.__micLang = this.lang;
      setTimeout(() => {
        const result = [{ transcript: spoken }]; result.isFinal = true;
        if (this.onresult) this.onresult({ resultIndex: 0, results: [result] });
        setTimeout(() => { if (this.onend) this.onend(); }, 100);
      }, 500);
    }
    stop() { if (this.onend) this.onend(); }
    abort() {}
  }
  window.SpeechRecognition = FakeRecognition; window.webkitSpeechRecognition = FakeRecognition;
  // record what the device voice is asked to say (the app prefers an installed Urdu voice over the server)
  // (the success path above never fires onstart: a recogniser that only delivers results must still count as working)
  window.__spoken = [];
  if (window.speechSynthesis) {
    const orig = window.speechSynthesis.speak.bind(window.speechSynthesis);
    window.speechSynthesis.speak = (u) => { window.__spoken.push(u.text); try { orig(u); } catch { /* headless */ } };
  }
}

/**
 * A stand-in browser (Google Chrome or Microsoft Edge, by its client-hint brand) with a stand-in recogniser that
 * fails the way the test sets before each tap. window.__behavior: an error code the recogniser reports
 * ("not-allowed", "network", ...), "silent" (start() does nothing at all), or "hang" (starts, never ends, ignores
 * Stop). window.__perm: what the microphone-permission query answers.
 */
function fakeBrowser(brand) {
  const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" + (brand === "Microsoft Edge" ? " Edg/140.0.0.0" : "");
  Object.defineProperty(navigator, "userAgent", { get: () => ua, configurable: true });
  Object.defineProperty(navigator, "userAgentData", { get: () => ({ brands: [{ brand }, { brand: "Chromium" }], mobile: false, platform: "Windows" }), configurable: true });
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d && d.name === "microphone" && window.__perm ? Promise.resolve({ state: window.__perm }) : query(d));
  class FakeRecognition {
    constructor() { this.lang = ""; this.onstart = null; this.onaudiostart = null; this.onresult = null; this.onerror = null; this.onend = null; }
    start() {
      const b = window.__behavior;
      if (b === "silent") return;
      setTimeout(() => {
        if (this.onstart) this.onstart();
        if (b === "hang") return;
        setTimeout(() => { if (this.onerror) this.onerror({ error: b }); setTimeout(() => { if (this.onend) this.onend(); }, 50); }, 200);
      }, 100);
    }
    stop() { if (window.__behavior !== "hang" && this.onend) this.onend(); }
    abort() {}
  }
  window.SpeechRecognition = FakeRecognition; window.webkitSpeechRecognition = FakeRecognition;
}

/**
 * The browser-voice-typing checks need the server's speech-to-text OFF, whatever this PC's .env says: with a
 * GEMINI_API_KEY the app (rightly) records instead of using Edge's voice typing, and the fake recogniser is never
 * used (the test then timed out, 2026-12-11). The server-speech-to-text checks below stub it ON instead.
 */
async function withoutServerStt(page) {
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    if (req.isInterceptResolutionHandled()) return;
    if (req.url().endsWith("/api/stt") && req.method() === "GET") return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ available: false }) });
    req.continue();
  });
}

/** One tap of the mic that ends in a problem: returns what the screen says, and how long the button stayed on. */
async function micProblem(page, behavior, perm, stopAfterMs = 0) {
  await page.evaluate((b, p) => { window.__behavior = b; window.__perm = p; }, behavior, perm);
  if (await page.$(tid("mic-problem"))) {
    await page.$eval(tid("mic-problem-close"), (b) => b.click());
    await page.waitForFunction(() => !document.querySelector("[data-testid='mic-problem']"), { timeout: 5000, polling: 100 });
  }
  const t0 = Date.now();
  await page.$eval(tid("sage-mic"), (b) => b.click());
  if (stopAfterMs) { await sleep(stopAfterMs); await page.$eval(tid("sage-mic"), (b) => b.click()); }
  await page.waitForFunction(() => !!document.querySelector("[data-testid='mic-problem']") && document.querySelector("[data-testid='sage-mic']").getAttribute("aria-pressed") === "false",
    { timeout: 25000, polling: 200 }).catch(() => {});
  const shown = await page.$eval(tid("mic-problem"), (e) => ({ problem: e.dataset.problem, text: e.innerText, role: e.getAttribute("role") })).catch(() => ({ problem: "(none)", text: "", role: null }));
  const pressed = await page.$eval(tid("sage-mic"), (b) => b.getAttribute("aria-pressed"));
  return { ...shown, ms: Date.now() - t0, idle: pressed === "false" };
}

(async () => {
  // A fake microphone (it beeps) so the recording fallback can run in the test browser.
  const { browser, close } = await launchBrowser({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  const startedAt = new Date();
  const mother = await prisma.user.findUnique({ where: { phone: DEMO.newMother } });
  try {
    const { page } = await userPage(browser, DEMO.newMother, { width: 520, height: 1100 }, { langs: "ur" });
    const ttsCalls = []; page.on("request", (q) => { if (q.url().includes("/api/tts")) ttsCalls.push(q.postData() || ""); });
    await page.evaluateOnNewDocument(fakeVoice, SPOKEN);
    await withoutServerStt(page);
    await page.goto(`${BASE}/sage`, { waitUntil: "networkidle0", timeout: 120000 });
    await sleep(1200);
    // "Read answers aloud" (quick settings) is on unless the parent turns it off: a spoken question gets a spoken answer
    r.check("Quick settings: 'Read answers aloud' is on by default", await (async () => {
      await page.$eval(tid("account"), (b) => b.click());
      const on = await page.waitForSelector(tid("qs-aloud"), { timeout: 5000 }).then(() => page.$eval(tid("qs-aloud"), (b) => b.getAttribute("aria-checked"))).catch(() => null);
      await page.keyboard.press("Escape");
      return on === "true";
    })());
    await page.$eval(tid("sage-mic"), (b) => b.click());
    await page.waitForFunction((t) => [...document.querySelectorAll("[data-testid='user-msg']")].some((el) => el.innerText.includes(t)), { timeout: 15000, polling: 500 }, SPOKEN);
    r.check("For an Urdu reader the mic uses Urdu (ur-PK) recognition by default", (await page.evaluate(() => window.__micLang)) === "ur-PK");
    r.check("What the parent said appears as their message (sent automatically)", true);

    // wait until the reply has finished streaming (the Listen button appears only then)
    await page.waitForSelector(`${tid("sage-answer")} [data-testid^='listen-']`, { timeout: 240000 });
    await sleep(1500);
    const answer = await page.evaluate(() => [...document.querySelectorAll("[data-testid='sage-answer-text']")].pop()?.innerText || "");
    const urduShare = (answer.match(/[؀-ۿ]/g) || []).length / Math.max(1, (answer.match(/[A-Za-z؀-ۿ]/g) || []).length);
    r.check("The answer to a spoken question is in Urdu script", urduShare > 0.7, `${Math.round(urduShare * 100)}% Urdu letters`);
    await sleep(12000); // server voice takes a few seconds to synthesise
    const spoken = await page.evaluate(() => window.__spoken || []);
    r.check("The answer is read aloud in voice mode (device voice or server voice)", ttsCalls.length + spoken.length > 0, `${spoken.length} via the device voice, ${ttsCalls.length} via the server`);
    r.check("Spoken text has no citation numbers or markdown", [...ttsCalls, ...spoken].every((b) => !/\[\d+\]|\*\*/.test(b)));

    // browsers without voice typing get a clear message instead of a dead button
    const p2 = await userPage(browser, DEMO.newMother);
    await p2.page.evaluateOnNewDocument(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
    await withoutServerStt(p2.page);
    await p2.page.goto(`${BASE}/sage`, { waitUntil: "networkidle0" });
    await sleep(800);
    const noMic = await p2.page.$eval(tid("no-mic"), (e) => e.innerText).catch(() => "");
    r.check("Browsers without voice typing show a clear 'open in Chrome' hint", /Chrome/.test(noMic), noMic);
    r.check("…and the mic button is disabled rather than dead", await p2.page.$eval(tid("sage-mic"), (b) => b.disabled).catch(() => false));

    // Every way voice typing fails gets a plain explanation, and the mic never stays stuck on "listening".
    const ch = await userPage(browser, DEMO.newMother, { width: 520, height: 1000 }, { langs: "en" });
    await ch.page.evaluateOnNewDocument(fakeBrowser, "Google Chrome");
    await withoutServerStt(ch.page);
    await ch.page.goto(`${BASE}/sage`, { waitUntil: "networkidle0", timeout: 120000 });
    await sleep(1200);
    r.check("Chrome (which has a speech service) gets no 'use Chrome' warning", !(await ch.page.$(tid("mic-hint"))));
    let x = await micProblem(ch.page, "not-allowed", "prompt");
    r.check("Microphone refused → says it is blocked and how to allow it, as an alert", x.problem === "blocked" && /blocked/i.test(x.text) && x.role === "alert", `${x.problem}: ${x.text.slice(0, 70)}`);
    r.check("…in the screen's language (English here; one language since 2026-12-11)", /microphone/i.test(x.text) && !/مائیکروفون/.test(x.text));
    x = await micProblem(ch.page, "not-allowed", "granted");
    r.check("Refused although the microphone is allowed → the speech service, not the parent's setting", x.problem === "service", x.problem);
    x = await micProblem(ch.page, "network", "granted");
    r.check("Speech service unreachable (online) → 'not responding, check the internet'", x.problem === "service" && /internet/i.test(x.text), x.problem);
    x = await micProblem(ch.page, "no-speech", "granted");
    r.check("Nothing heard → 'Sage didn't hear anything'", x.problem === "noSpeech" && /didn't hear/i.test(x.text), x.problem);
    x = await micProblem(ch.page, "hang", "granted", 3000);
    r.check("A recogniser that ignores Stop is ended anyway: the button goes back to idle", x.idle && x.problem === "noSpeech", `${x.problem}, idle=${x.idle}, ${x.ms} ms`);
    await ch.page.type(tid("sage-input"), "a");
    r.check("Typing a question clears the voice-typing message", !(await ch.page.$(tid("mic-problem"))));

    const ed = await userPage(browser, DEMO.newMother, { width: 520, height: 1000 }, { langs: "en" });
    await ed.page.evaluateOnNewDocument(fakeBrowser, "Microsoft Edge");
    await withoutServerStt(ed.page);
    await ed.page.goto(`${BASE}/sage`, { waitUntil: "networkidle0", timeout: 120000 });
    await sleep(1200);
    const edHint = await ed.page.$eval(tid("mic-hint"), (e) => e.innerText).catch(() => "");
    r.check("Microsoft Edge gets a warning before the parent tries, naming Edge and Chrome", /Microsoft Edge/.test(edHint) && /Chrome/.test(edHint), edHint);
    x = await micProblem(ed.page, "language-not-supported", "granted");
    r.check("Edge's 'language not supported' → 'Microsoft Edge can't turn speech into text… use Chrome'", x.problem === "browser" && /Microsoft Edge/.test(x.text) && /Google Chrome/.test(x.text), `${x.problem}: ${x.text.slice(0, 60)}`);
    x = await micProblem(ed.page, "no-speech", "granted");
    r.check("In Edge, 'heard nothing' blames the browser's service, not the parent's voice", x.problem === "browser" && /Google Chrome/.test(x.text), x.problem);
    x = await micProblem(ed.page, "silent", "granted");
    r.check("A browser that never starts listening is caught after a few seconds, not left 'listening'", x.idle && x.problem === "browser" && x.ms < 15000, `${x.problem}, ${x.ms} ms`);
    // What real Edge does with Urdu (seen 2026-12-10): "network" within 2 s, whatever the microphone hears.
    await ed.page.$eval(tid("mic-problem-close"), (b) => b.click());
    await ed.page.$eval(tid("mic-ur"), (b) => b.click());
    const edUrHint = await ed.page.$eval(tid("mic-hint"), (e) => e.innerText).catch(() => "");
    r.check("With the mic on Urdu, Edge's warning says Urdu voice typing needs Chrome", /in Urdu/.test(edUrHint) && /Google Chrome/.test(edUrHint), edUrHint);
    x = await micProblem(ed.page, "network", "granted");
    r.check("Edge + Urdu 'network' error → 'Microsoft Edge can't do voice typing in Urdu… open in Google Chrome'", x.problem === "browser" && /can't do voice typing in Urdu/.test(x.text) && /Google Chrome/.test(x.text), x.text.slice(0, 80));

    // ---- The server can write speech down (Gemini): the phone records instead of the browser's voice typing.
    // /api/stt and /api/chat are answered by the test (no API key, no AI run, nothing saved).
    const stt = { posts: [] };
    const withServerStt = async (p) => {
      // The request body is binary, which the test's request hook can't read: look at the WAV in the page as it is sent.
      await p.evaluateOnNewDocument(() => {
        const send = window.fetch.bind(window);
        window.fetch = async (input, init) => {
          const url = typeof input === "string" ? input : input.url;
          if (url.includes("/api/stt?") && init && init.body instanceof Blob) {
            const b = new Uint8Array(await init.body.arrayBuffer()), dv = new DataView(b.buffer);
            const str = (a, z) => String.fromCharCode(...b.slice(a, z));
            window.__sttWav = { head: str(0, 4), wave: str(8, 12), channels: dv.getUint16(22, true), rate: dv.getUint32(24, true), bits: dv.getUint16(34, true), seconds: Math.round(((b.length - 44) / 32000) * 10) / 10 };
          }
          return send(input, init);
        };
      });
      await p.setRequestInterception(true);
      p.on("request", (req) => {
        const u = req.url();
        if (u.endsWith("/api/stt") && req.method() === "GET") return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ available: true }) });
        if (u.includes("/api/stt?") && req.method() === "POST") {
          const raw = req.postData() || "";
          stt.posts.push({ type: req.headers()["content-type"], head: raw.slice(0, 4), wave: raw.slice(8, 12), lang: new URL(u).searchParams.get("lang"), bytes: raw.length });
          return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ text: SPOKEN }) });
        }
        if (u.endsWith("/api/chat") && req.method() === "POST") {
          stt.sent = JSON.parse(req.postData() || "{}").message;
          return req.respond({ status: 200, contentType: "application/x-ndjson", body: `${JSON.stringify({ type: "token", text: "(test)" })}\n${JSON.stringify({ type: "done", tookMs: 1 })}\n` });
        }
        return req.continue();
      });
    };
    const recordOnce = async (p) => {
      await p.$eval(tid("sage-mic"), (b) => b.click());
      const recording = await p.waitForFunction(() => document.querySelector("[data-testid='sage-mic']").dataset.phase === "recording", { timeout: 10000, polling: 200 }).then(() => true).catch(() => false);
      const privacy = await p.$eval(tid("mic-privacy"), (e) => e.innerText).catch(() => "");
      await sleep(2500);
      await p.$eval(tid("sage-mic"), (b) => b.click()); // stop
      const sent = await p.waitForFunction((t) => [...document.querySelectorAll("[data-testid='user-msg']")].some((el) => el.innerText.includes(t)), { timeout: 20000, polling: 300 }, SPOKEN).then(() => true).catch(() => false);
      return { recording, privacy, sent };
    };

    const er = await userPage(browser, DEMO.newMother, { width: 520, height: 1000 }, { langs: "ur" });
    await er.page.evaluateOnNewDocument(fakeBrowser, "Microsoft Edge");
    await withServerStt(er.page);
    await er.page.goto(`${BASE}/sage`, { waitUntil: "networkidle0", timeout: 120000 });
    await sleep(1500);
    r.check("With the server's speech-to-text, Edge gets no 'use Chrome' warning (it will record instead)", !(await er.page.$(tid("mic-hint"))));
    let rec = await recordOnce(er.page);
    r.check("Edge: tapping the mic records (it doesn't try Edge's own voice typing, which rejects Urdu)", rec.recording);
    r.check("…and says who writes the voice down and that the recording isn't kept", /جیمنائی/.test(rec.privacy) && /محفوظ نہیں/.test(rec.privacy), rec.privacy);
    const post = stt.posts[0] || {};
    const wav = await er.page.evaluate(() => window.__sttWav || null);
    r.check("Stop sends a WAV (16 kHz, mono, 16-bit) to the server, for Urdu",
      post.type === "audio/wav" && post.lang === "ur" && wav && wav.head === "RIFF" && wav.wave === "WAVE" && wav.rate === 16000 && wav.channels === 1 && wav.bits === 16 && wav.seconds >= 1.5,
      JSON.stringify({ ...wav, type: post.type, lang: post.lang }));
    r.check("The server's transcript becomes the parent's question, sent at once", rec.sent && stt.sent === SPOKEN, stt.sent);

    const cr = await userPage(browser, DEMO.newMother, { width: 520, height: 1000 }, { langs: "en" });
    await cr.page.evaluateOnNewDocument(fakeBrowser, "Google Chrome");
    await withServerStt(cr.page);
    await cr.page.goto(`${BASE}/sage`, { waitUntil: "networkidle0", timeout: 120000 });
    await sleep(1500);
    x = await micProblem(cr.page, "network", "granted");
    r.check("Chrome: when its voice typing fails, the parent is told Bloom 21 will record instead", x.problem === "useRecorder" && /record your voice/i.test(x.text), x.problem);
    await cr.page.$eval(tid("mic-problem-close"), (b) => b.click());
    stt.posts.length = 0; stt.sent = null;
    rec = await recordOnce(cr.page);
    r.check("…and the next tap records and sends the question", rec.recording && rec.sent && stt.posts[0]?.lang === "en", JSON.stringify(stt.posts[0] || {}));

    const errs = [page, p2.page, ch.page, ed.page, er.page, cr.page].flatMap((p) => p.__errors || []);
    r.check("No page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    if (mother) {
      const convs = await prisma.conversation.findMany({ where: { userId: mother.id, createdAt: { gte: startedAt }, messages: { some: { role: "user", content: { contains: SPOKEN } } } }, select: { id: true } });
      const del = await prisma.conversation.deleteMany({ where: { id: { in: convs.map((c) => c.id) } } });
      console.log(`(cleaned up ${del.count} test conversation)`);
    }
    await prisma.$disconnect();
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
