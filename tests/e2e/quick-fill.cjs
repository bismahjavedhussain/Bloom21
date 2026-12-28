/**
 * "Quick fill by voice" on the registration form (/child/new): the button always answers, the mic explains every
 * failure, and the words end up in the form.   node tests/e2e/quick-fill.cjs
 * The recogniser, /api/stt and /api/register/extract are stand-ins: no AI run, and nothing is saved.
 */
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter, scanPage } = require("./helpers.cjs");

const r = reporter("Quick fill");
const tid = (id) => `[data-testid='${id}']`;
const SPOKEN = "baby girl born in Lahore";

/** Chrome or Edge with a recogniser that says window.__say, or fails with the code in window.__fail. */
function fakeBrowser(brand) {
  const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" + (brand === "Microsoft Edge" ? " Edg/140.0.0.0" : "");
  Object.defineProperty(navigator, "userAgent", { get: () => ua, configurable: true });
  Object.defineProperty(navigator, "userAgentData", { get: () => ({ brands: [{ brand }, { brand: "Chromium" }], mobile: false, platform: "Windows" }), configurable: true });
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d && d.name === "microphone" ? Promise.resolve({ state: window.__perm || "granted" }) : query(d));
  class Fake {
    start() {
      setTimeout(() => {
        if (this.onstart) this.onstart();
        if (window.__fail) return setTimeout(() => { if (this.onerror) this.onerror({ error: window.__fail }); if (this.onend) this.onend(); }, 100);
        if (window.__say) this.onresult({ results: [Object.assign([{ transcript: window.__say }], { isFinal: true })] });
      }, 50);
    }
    stop() { window.__stopped = (window.__stopped || 0) + 1; setTimeout(() => { if (this.onend) this.onend(); }, 50); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = Fake; window.webkitSpeechRecognition = Fake;
}

(async () => {
  const { browser, close } = await launchBrowser({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  const pages = [];
  /** The form in one browser, with or without the server's speech-to-text. `sent` = the texts given to the intake. */
  const open = async (brand, { stt = false, langs = "en", size = "100", viewport = { width: 390, height: 844 } } = {}) => {
    const { page } = await userPage(browser, DEMO.healthWorker, viewport, { langs });
    const sent = [];
    if (brand) await page.evaluateOnNewDocument(fakeBrowser, brand);
    else await page.evaluateOnNewDocument(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
    await page.setCookie({ name: "b21_text", value: size, url: BASE });
    await page.setRequestInterception(true);
    page.on("request", (q) => {
      const u = q.url(), json = (b) => q.respond({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
      if (u.endsWith("/api/stt") && q.method() === "GET") return json({ available: stt });
      if (u.includes("/api/stt?")) return json({ text: SPOKEN });
      if (u.endsWith("/api/register/extract")) { sent.push(JSON.parse(q.postData() || "{}").text); return json({ fields: { sex: "female", childName: "Test Baby" }, missing: ["dateOfBirth"], followUp: null }); }
      return q.continue();
    });
    await page.goto(`${BASE}/child/new`, { waitUntil: "networkidle0", timeout: 120000 });
    await sleep(800);
    pages.push(page);
    return { page, sent };
  };
  const click = (p, id) => p.$eval(tid(id), (b) => b.click());
  const see = (p, id, ms = 12000) => p.waitForSelector(tid(id), { timeout: ms }).then((e) => e.evaluate((x) => x.innerText)).catch(() => "");
  const box = (p) => p.$eval(tid("reg-quick-text"), (e) => e.value);
  const phase = (p, want, ms = 12000) => p.waitForFunction((w) => document.querySelector("[data-testid='reg-sage-mic']")?.dataset.phase === w, { timeout: ms, polling: 100 }, want).then(() => true).catch(() => false);
  try {
    // ---- typing
    const a = await open("Google Chrome");
    r.check("The button can be pressed with an empty box", await a.page.$eval(tid("reg-quick-fill"), (b) => !b.disabled));
    await click(a.page, "reg-quick-fill");
    const hint = await see(a.page, "reg-quick-empty");
    r.check("…and then says what to do first; nothing is sent", /first type or say/i.test(hint) && a.sent.length === 0, hint);
    await a.page.type(tid("reg-quick-text"), "Girl, Lahore");
    r.check("Typing clears that message", !(await a.page.$(tid("reg-quick-empty"))));
    await click(a.page, "reg-quick-fill");
    await see(a.page, "reg-quick-result");
    r.check("With text, the form is filled", a.sent[0] === "Girl, Lahore" && (await a.page.$eval(tid("reg-childName"), (e) => e.value)) === "Test Baby" && (await a.page.$eval(tid("reg-sex-female"), (e) => e.getAttribute("aria-checked"))) === "true", a.sent.join("|"));

    // ---- speaking (Chrome): added after what was typed; Fill while the mic is on waits for the words
    await a.page.evaluate((t) => { window.__say = t; }, SPOKEN);
    await click(a.page, "reg-sage-mic");
    await phase(a.page, "listening");
    await a.page.waitForFunction((t) => document.querySelector("[data-testid='reg-quick-text']").value.includes(t), { timeout: 5000, polling: 100 }, SPOKEN).catch(() => {});
    r.check("Speech is added after the typed words", (await box(a.page)) === `Girl, Lahore ${SPOKEN}`, await box(a.page));
    a.sent.length = 0;
    await click(a.page, "reg-quick-fill");
    await phase(a.page, "idle");
    await sleep(400);
    r.check("'Fill the form' while the mic is on stops it and fills once, with every word", a.sent.length === 1 && a.sent[0] === `Girl, Lahore ${SPOKEN}`, JSON.stringify(a.sent));

    // ---- speaking alone fills the form: no button (owner, 2026-12-28)
    const s = await open("Google Chrome");
    await s.page.evaluate((t) => { window.__say = t; }, SPOKEN);
    await click(s.page, "reg-sage-mic");
    await phase(s.page, "listening");
    await click(s.page, "reg-sage-mic"); // done speaking
    const told = await see(s.page, "reg-quick-result");
    r.check("When the parent stops speaking the form fills by itself, once", s.sent.length === 1 && s.sent[0] === SPOKEN && (await s.page.$eval(tid("reg-childName"), (e) => e.value)) === "Test Baby", JSON.stringify(s.sent));
    r.check("…and says what was filled in", /Filled in:.*name/i.test(told), told);
    await s.page.$eval(tid("reg-childName"), (el) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, "Corrected"); el.dispatchEvent(new Event("input", { bubbles: true })); });
    await s.page.evaluate(() => { window.__say = "mother Sana"; });
    await click(s.page, "reg-sage-mic");
    await phase(s.page, "listening");
    await click(s.page, "reg-sage-mic");
    await phase(s.page, "idle");
    await sleep(600);
    r.check("Speaking again sends all the words and keeps a name corrected by hand", s.sent.length === 2 && s.sent[1] === `${SPOKEN} mother Sana` && (await s.page.$eval(tid("reg-childName"), (e) => e.value)) === "Corrected", JSON.stringify(s.sent));
    await s.page.evaluate(() => { window.__say = "phone zero three double zero triple five one two three four"; });
    await click(s.page, "reg-sage-mic");
    await phase(s.page, "listening");
    await s.page.waitForFunction(() => document.querySelector("[data-testid='reg-quick-text']").value.includes("0300"), { timeout: 5000, polling: 100 }).catch(() => {});
    r.check("A phone number said aloud shows in digits while speaking", (await box(s.page)).endsWith("phone 03005551234"), await box(s.page));
    await click(s.page, "reg-sage-mic");
    await phase(s.page, "idle");
    await sleep(600);
    r.check("…and the digits are what is sent", s.sent.length === 3 && s.sent[2].endsWith("phone 03005551234"), JSON.stringify(s.sent[2]));
    await s.page.evaluate(() => { window.__say = ""; });
    await click(s.page, "reg-sage-mic");
    await phase(s.page, "listening");
    await click(s.page, "reg-sage-mic");
    await phase(s.page, "idle");
    await sleep(400);
    r.check("Stopping the mic without a word sends nothing", s.sent.length === 3);

    // ---- each failure is explained, in words that fit a form
    const fail = async (p, code, perm = "granted") => {
      await p.evaluate((c, m) => { window.__fail = c; window.__perm = m; }, code, perm);
      await click(p, "reg-sage-mic");
      const text = await see(p, "reg-mic-problem");
      const kind = await p.$eval(tid("reg-mic-problem"), (e) => e.dataset.problem).catch(() => "");
      const idle = await phase(p, "idle", 3000);
      await p.$eval(tid("reg-mic-problem-close"), (b) => b.click()).catch(() => {});
      return { text, kind, idle };
    };
    for (const [code, perm, want, kind] of [["not-allowed", "denied", /blocked/i, "blocked"], ["network", "granted", /didn't work/i, "service"], ["no-speech", "granted", /nothing was heard/i, "noSpeech"], ["audio-capture", "granted", /no microphone/i, "notFound"]]) {
      const x = await fail(a.page, code, perm);
      r.check(`Mic failure "${code}" is explained and the mic goes back to idle`, want.test(x.text) && x.kind === kind && x.idle && !/Sage|question/.test(x.text), `${x.kind}: ${x.text}`);
    }
    // ---- the mic never stays on after leaving the step
    await a.page.evaluate(() => { window.__fail = ""; window.__say = ""; window.__stopped = 0; });
    await click(a.page, "reg-sage-mic");
    await phase(a.page, "listening");
    await a.page.$eval(tid("reg-dateOfBirth"), (el) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, "2026-12-01"); el.dispatchEvent(new Event("input", { bubbles: true })); });
    await click(a.page, "reg-next");
    await a.page.waitForSelector(tid("reg-panel-2"), { timeout: 5000 });
    r.check("Going to the next step stops the mic", (await a.page.evaluate(() => window.__stopped)) >= 1);

    // ---- no voice typing at all, no server: the mic is off with a reason; typing still works
    const n = await open(null);
    r.check("Without any voice typing the mic is off and says why", (await n.page.$eval(tid("reg-sage-mic"), (b) => b.disabled)) && /Chrome/.test(await see(n.page, "reg-no-mic", 3000)));

    // ---- Edge in Urdu: a warning without the server; with it, the backup recording
    const e1 = await open("Microsoft Edge", { langs: "ur" });
    r.check("Edge in Urdu warns before the parent tries", /کروم/.test(await see(e1.page, "reg-mic-hint", 3000)));
    const e2 = await open("Microsoft Edge", { stt: true, langs: "ur" });
    r.check("…but not when Bloom 21 can record instead", !(await e2.page.$(tid("reg-mic-hint"))));
    await click(e2.page, "reg-sage-mic");
    const recording = await phase(e2.page, "recording");
    const privacy = await see(e2.page, "reg-mic-privacy", 3000);
    await sleep(2500);
    await click(e2.page, "reg-quick-fill"); // straight from recording to a filled form
    await see(e2.page, "reg-quick-result", 20000);
    r.check("Edge records, says who writes it down, and 'Fill the form' uses the words", recording && /جیمنائی/.test(privacy) && e2.sent.length === 1 && e2.sent[0] === SPOKEN && (await box(e2.page)) === SPOKEN, JSON.stringify(e2.sent));

    const e3 = await open("Microsoft Edge", { stt: true, langs: "ur" });
    await click(e3.page, "reg-sage-mic");
    await phase(e3.page, "recording");
    await sleep(2500);
    await click(e3.page, "reg-sage-mic");
    await see(e3.page, "reg-quick-result", 20000);
    r.check("Edge's recording also fills the form by itself", e3.sent.length === 1 && e3.sent[0] === SPOKEN, JSON.stringify(e3.sent));

    // ---- nothing cut with the messages showing: 360px phone, largest text; and a PC
    for (const [langs, size, viewport] of [["en", "140", { width: 360, height: 740 }], ["ur", "140", { width: 360, height: 740 }], ["en", "100", { width: 1366, height: 800 }]]) {
      const t = await open("Google Chrome", { langs, size, viewport });
      await click(t.page, "reg-quick-fill");
      await see(t.page, "reg-quick-empty");
      const issues = await t.page.evaluate(scanPage);
      if (process.env.SHOTS) await (await t.page.$(tid("reg-quick"))).screenshot({ path: `${process.env.SHOTS}/quick-${langs}-${viewport.width}.png` });
      // the mic just above the Back/Next bar: its message would open under the bar
      await t.page.evaluate(() => {
        window.__fail = "network";
        const bar = document.querySelector("[data-testid='reg-next']").getBoundingClientRect().top;
        window.scrollBy(0, document.querySelector("[data-testid='reg-sage-mic']").getBoundingClientRect().bottom - bar + 30);
      });
      // Sage's one-time greeting bubble floats over the page for a new visitor: close it, as a parent would
      await t.page.$eval(`${tid("helper-bubble")} button[aria-label]`, (b) => b.click()).catch(() => {});
      await sleep(300);
      await click(t.page, "reg-sage-mic");
      await see(t.page, "reg-mic-problem");
      await sleep(900); // the smooth scroll
      const inView = await t.page.$eval("[data-testid='reg-mic-problem']", (e) => { const b = e.getBoundingClientRect(); return [b.top + 6, b.bottom - 6].every((y) => e.contains(document.elementFromPoint(b.left + b.width / 2, y))); });
      if (process.env.SHOTS) await t.page.screenshot({ path: `${process.env.SHOTS}/view-${langs}-${viewport.width}.png` });
      r.check(`The mic's message is not hidden under the Next bar (${langs}, ${viewport.width}px, ${size}%)`, inView);
      issues.push(...(await t.page.evaluate(scanPage)));
      if (process.env.SHOTS) await (await t.page.$(tid("reg-quick"))).screenshot({ path: `${process.env.SHOTS}/quick-problem-${langs}-${viewport.width}.png` });
      r.check(`No text is cut with the messages showing (${langs}, ${viewport.width}px, ${size}%)`, issues.length === 0, issues.slice(0, 3).join(" | "));
    }
    const errs = pages.flatMap((p) => p.__errors || []);
    r.check("No page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
