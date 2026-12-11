/**
 * Community voice notes: WhatsApp-style, several users at once, end to end.
 *   node tests/e2e/voice-notes.cjs
 * The browser gets a fake microphone (a test tone) and a fake speech recogniser, so the test decides what was
 * "said" and can check that Bloom 21's safety moderation reads voice notes the way it reads text.
 * Users: A = mentor mother (Ayesha), B = new mother (Fatima), a moderator (registry admin), and a signed-out visitor.
 * It only ever deletes the messages it created itself.
 */
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const MARK = `VN-${Date.now().toString(36).toUpperCase()}`; // base-36: a 13-digit number would be masked as a CNIC
const GROUP = "toddler";
const ANDROID_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const r = reporter("Voice notes");
const created = new Set();

/** Replaces the browser's speech recogniser: whatever is in window.__fakeTranscript is "heard". */
function fakeSpeech() {
  class FakeRecognition {
    constructor() { this.lang = ""; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; this.onresult = null; this.onerror = null; this.onend = null; this._t = null; }
    start() {
      window.__recStarts = (window.__recStarts || 0) + 1;
      const text = window.__fakeTranscript;
      if (!text) return;
      this._t = setTimeout(() => {
        const alt = [{ transcript: text }];
        alt.isFinal = true;
        if (this.onresult) this.onresult({ results: [alt], resultIndex: 0 });
      }, 300);
    }
    stop() { clearTimeout(this._t); setTimeout(() => { if (this.onend) this.onend(); }, 30); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = FakeRecognition;
  window.webkitSpeechRecognition = FakeRecognition;
}

async function openGroup(page) {
  await page.goto(`${BASE}/community/${GROUP}`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector("[data-testid=community-input]", { timeout: 60000 });
  await sleep(1200); // let the live (SSE) connection open and React attach its handlers
}

/** Tap 🎙️, "speak" for a few seconds, then Send (or Stop and listen, then Send). Returns the upload response. */
async function recordVoice(page, { say = "", seconds = 2.5, via = "send" } = {}) {
  await page.evaluate((t) => { window.__fakeTranscript = t; }, say);
  const rec = await page.waitForSelector("button[aria-label='Record a voice message']:not([disabled])", { timeout: 20000 });
  await rec.click();
  await page.waitForSelector("[aria-label='Recording a voice message']", { timeout: 15000 });
  await sleep(seconds * 1000);
  const uploaded = page.waitForResponse((res) => res.url().endsWith(`/api/community/${GROUP}/voice`) && res.request().method() === "POST", { timeout: 90000 }).catch(() => null);
  if (via === "review") {
    await (await page.waitForSelector("button[aria-label='Stop and listen']")).click();
    await page.waitForSelector("[aria-label='Voice message ready to send']", { timeout: 15000 });
  }
  await (await page.waitForSelector("button[aria-label='Send voice message']")).click();
  const res = await uploaded;
  if (!res) return { status: 0, body: null };
  const body = await res.json().catch(() => null);
  if (body?.post?.id) created.add(body.post.id);
  await page.waitForSelector("button[aria-label='Record a voice message']", { timeout: 20000 }).catch(() => null); // back to idle
  return { status: res.status(), body };
}

/** Click via the DOM (no mouse coordinates): reliable for buttons inside long, scrolling lists. */
async function domClick(page, selector) {
  const el = await page.waitForSelector(selector, { timeout: 20000 });
  await el.evaluate((b) => b.click());
}

const bubbleText = (page, id) => page.evaluate((x) => document.querySelector(`[data-post-id='${x}']`)?.innerText || null, id);
const waitBubble = (page, id, ms = 20000) => page.waitForSelector(`[data-post-id='${id}']`, { timeout: ms }).then(() => true).catch(() => false);

(async () => {
  const { browser, close } = await launchBrowser({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  const desktopUA = await browser.userAgent();
  try {
    const A = await userPage(browser, DEMO.mentor);
    const B = await userPage(browser, DEMO.newMother);
    const anon = await userPage(browser, null);
    for (const u of [A, B]) {
      try { await u.ctx.overridePermissions(BASE, ["microphone"]); } catch { /* the fake-UI flag grants it anyway */ }
      await u.page.evaluateOnNewDocument(fakeSpeech);
    }
    const aPosts = [];
    A.page.on("request", (req) => { if (req.method() === "POST" && req.url().endsWith("/voice")) aPosts.push(req.url()); });
    await openGroup(A.page);
    await openGroup(B.page);
    // Groups are members-only, so the signed-out visitor only gets as far as the sign-in screen
    await anon.page.goto(BASE + "/community/" + GROUP, { waitUntil: "domcontentloaded", timeout: 120000 });

    // 1. Composer: like WhatsApp, the mic replaces Send while the text box is empty
    r.check("The record button shows when the text box is empty", !!(await A.page.$("button[aria-label='Record a voice message']")));
    const input = await A.page.$("[data-testid=community-input]");
    await input.type("x");
    const sendShown = !!(await A.page.waitForSelector("[data-testid=community-send]", { timeout: 5000 }).catch(() => null));
    r.check("Typing swaps the record button for Send", sendShown && !(await A.page.$("button[aria-label='Record a voice message']")));
    await input.click({ clickCount: 3 });
    await A.page.keyboard.press("Backspace");

    // 2. Record and send; the moderated transcript is stored with it
    const v1 = await recordVoice(A.page, { say: `${MARK} mera beta ab sahara le kar khara hota hai`, seconds: 3 });
    const p1 = v1.body?.post;
    r.check("A's voice note uploads", v1.status === 200 && !!p1?.voice, `HTTP ${v1.status}`);
    r.check("Its length is measured (about 3 s)", p1?.voice?.durationSec >= 2 && p1?.voice?.durationSec <= 6, `${p1?.voice?.durationSec} s`);
    r.check("The live transcript was checked and kept", p1?.voice?.transcribed === true && (p1?.content || "").includes(MARK));
    const clip1 = p1 ? await prisma.voiceClip.findUnique({ where: { postId: p1.id } }) : null;
    r.check("It is stored as a small compressed recording", !!clip1 && ["audio/webm", "audio/ogg"].includes(clip1.mime) && clip1.sizeBytes > 1000 && clip1.sizeBytes < 200000, clip1 ? `${clip1.mime}, ${(clip1.sizeBytes / 1024).toFixed(1)} KB` : "missing");
    const mineRight = p1 && await A.page.evaluate((x) => {
      const el = document.querySelector(`[data-post-id='${x}']`);
      return !!el && el.getAttribute("data-mine") === "true" && !!el.querySelector("button[aria-label='Play voice message']");
    }, p1.id);
    r.check("A sees it on the right with a play button", !!mineRight);

    // 3. Live delivery to B, then playback
    const t0 = Date.now();
    const arrived = p1 && await B.page.waitForSelector(`[data-post-id='${p1.id}'] button[aria-label='Play voice message']`, { timeout: 15000 }).then(() => true).catch(() => false);
    r.check("B receives it live, without reloading", !!arrived, arrived ? `${((Date.now() - t0) / 1000).toFixed(1)} s` : "never arrived");
    const t1 = p1 ? await bubbleText(B.page, p1.id) : "";
    r.check("B sees the length and the automatic transcript", !!t1 && /0:0[2-6]/.test(t1) && t1.includes("Transcript (automatic)") && t1.includes(MARK));
    const play = p1 && await B.page.evaluate(async (x) => {
      const el = document.querySelector(`[data-post-id='${x}']`);
      el.querySelector("button[aria-label='Play voice message']").click();
      const a = el.querySelector("audio");
      const t0 = Date.now(); // a busy machine can take a few seconds to start playback
      while (Date.now() - t0 < 10000 && a.currentTime <= 0.3 && !a.error) await new Promise((res) => setTimeout(res, 250));
      return { t: a.currentTime, err: a.error ? a.error.code : null, ms: Date.now() - t0 };
    }, p1.id);
    r.check("B can play it (the audio advances with no media error)", !!play && play.t > 0.3 && play.err === null, play ? `played ${play.t.toFixed(2)} s after ${(play.ms / 1000).toFixed(1)} s, error ${play.err}` : "");
    r.check("Members can't report their own messages", !!p1 && !(await A.page.$(`[data-post-id='${p1.id}'] button[aria-label='Report this message']`)));

    // 4. Privacy: a voice is personal, and the group is members-only
    const clipUrl = p1 ? `/api/community/${GROUP}/voice/${p1.voice.id}` : "";
    const anonAt = anon.page.url();
    const anonSees = p1 ? !!(await anon.page.$(`[data-post-id='${p1.id}']`)) : true;
    r.check("Signed-out visitors can't open the group (sent to sign in) and see no notes", /\/join/.test(anonAt) && !anonSees, anonAt.replace(BASE, ""));
    r.check("The audio file itself needs sign-in (401)", (await anon.page.evaluate(async (u) => (await fetch(u)).status, clipUrl)) === 401);
    const rng = await B.page.evaluate(async (u) => {
      const res = await fetch(u, { headers: { Range: "bytes=0-99" } });
      const b = await res.arrayBuffer();
      return { s: res.status, n: b.byteLength, cr: res.headers.get("content-range") };
    }, clipUrl);
    r.check("Range requests work (206, needed for iPhone playback)", rng.s === 206 && rng.n === 100 && /^bytes 0-99\/\d+$/.test(rng.cr || ""), `${rng.s} ${rng.cr}`);
    r.check("A note can't be fetched through another group's address", p1 && (await B.page.evaluate(async (u) => (await fetch(u)).status, `/api/community/mothers/voice/${p1.voice.id}`)) === 404);

    // 5. Safety: moderation reads voice notes like text
    const v2 = await recordVoice(A.page, { say: `${MARK} chhotay bachay ko shehad aur ghutti zaroor dein` });
    const p2 = v2.body?.post;
    const t2 = p2 && (await waitBubble(B.page, p2.id)) ? await bubbleText(B.page, p2.id) : "";
    r.check("Harmful advice in a voice note gets Bloom 21's safety note (honey/ghutti)", !!t2 && t2.includes("Bloom 21 safety note") && /botulism/i.test(t2), `moderation: ${v2.body?.moderation?.status}`);
    const v3 = await recordVoice(A.page, { say: `${MARK} bachay ke hont neelay ho gaye hain aur saans bohat tez hai` });
    const p3 = v3.body?.post;
    const t3 = p3 && (await waitBubble(B.page, p3.id)) ? await bubbleText(B.page, p3.id) : "";
    r.check("An emergency described in a voice note shows the 1122 note to everyone", !!t3 && t3.includes("1122"));
    const clipsBefore = await prisma.voiceClip.count();
    const v4 = await recordVoice(A.page, { say: `${MARK} tum pagal ho`, seconds: 2 });
    r.check("An abusive voice note is neither posted nor stored", v4.body?.moderation?.status === "hidden" && v4.body?.post === null && (await prisma.voiceClip.count()) === clipsBefore);
    r.check("The sender is told why it was not posted", await A.page.evaluate(() => document.body.innerText.includes("not posted")));

    // 6. Phones: recorded without speech recognition, labelled "not checked", and can be reported
    await A.page.setUserAgent(ANDROID_UA);
    await openGroup(A.page);
    const v5 = await recordVoice(A.page, { say: `${MARK} phone note`, seconds: 2.5 });
    const p5 = v5.body?.post;
    const recStarts = await A.page.evaluate(() => window.__recStarts || 0);
    r.check("On a phone the note is recorded without running speech recognition", v5.status === 200 && recStarts === 0 && p5?.voice?.transcribed === false, `recogniser starts: ${recStarts}`);
    const t5 = p5 && (await waitBubble(B.page, p5.id)) ? await bubbleText(B.page, p5.id) : "";
    r.check("Others see it labelled 'not checked by Bloom 21'", !!t5 && t5.includes("not checked by Bloom 21"));
    const reportAs = async (page, id) => {
      page.once("dialog", (d) => d.accept());
      await domClick(page, `[data-post-id='${id}'] button[aria-label='Report this message']`);
      return page.waitForFunction((x) => (document.querySelector(`[data-post-id='${x}']`)?.innerText || "").includes("A member reported this message"), { polling: 500, timeout: 15000 }, id).then(() => true).catch(() => false);
    };
    if (p5) {
      const noted = await reportAs(B.page, p5.id);
      const row = await prisma.post.findUnique({ where: { id: p5.id } });
      r.check("B can report it and everyone sees a 'reported' note", noted && row?.status === "flagged" && (row?.modReason || "").includes("reported"));
    }
    if (p1) { // a second report, to test "Keep"
      const noted = await reportAs(B.page, p1.id);
      r.check("A transcribed note can be reported too", noted);
    }

    // 7. A moderator reviews reports on the registry dashboard
    const M = await userPage(browser, DEMO.admin);
    await M.page.goto(`${BASE}/admin`, { waitUntil: "networkidle2", timeout: 120000 });
    await sleep(1500); // let React hydrate before clicking
    const listed = p5 && await M.page.waitForSelector(`#moderation [data-post-id='${p5.id}'] button[aria-label='Play voice message']`, { timeout: 60000 }).then(() => true).catch(() => false);
    r.check("The report reaches the moderator's review list, with the recording", !!listed);
    if (p5 && listed) {
      await domClick(M.page, `#moderation [data-post-id='${p5.id}'] button[aria-label='Hide this message']`);
      await M.page.waitForFunction((x) => !document.querySelector(`#moderation [data-post-id='${x}']`), { polling: 500, timeout: 30000 }, p5.id).catch(() => null);
      const row = await prisma.post.findUnique({ where: { id: p5.id } });
      r.check("The moderator can hide it", row?.status === "hidden");
      r.check("A hidden voice note is no longer served (404)", (await B.page.evaluate(async (u) => (await fetch(u)).status, `/api/community/${GROUP}/voice/${p5.voice.id}`)) === 404);
      await B.page.reload({ waitUntil: "domcontentloaded" });
      await sleep(1500);
      r.check("…and it is gone from the group for everyone", !(await B.page.$(`[data-post-id='${p5.id}']`)));
    }
    if (p1 && (await M.page.$(`#moderation [data-post-id='${p1.id}']`))) {
      await domClick(M.page, `#moderation [data-post-id='${p1.id}'] button[aria-label='Keep this message']`);
      await M.page.waitForFunction((x) => !document.querySelector(`#moderation [data-post-id='${x}']`), { polling: 500, timeout: 30000 }, p1.id).catch(() => null);
      const row = await prisma.post.findUnique({ where: { id: p1.id } });
      r.check("'Keep' restores a reported note and removes the 'reported' label", row?.status === "visible" && row?.modNote === null);
    } else r.check("'Keep' restores a reported note and removes the 'reported' label", false, "report not listed");

    // 8. Listen before sending, cancel, silent microphone
    await A.page.setUserAgent(desktopUA);
    await openGroup(A.page);
    const v6 = await recordVoice(A.page, { say: `${MARK} listened before sending`, seconds: 2, via: "review" });
    r.check("'Stop and listen' lets the parent hear it first, then send", v6.status === 200 && !!v6.body?.post?.voice);
    const postsBefore = aPosts.length;
    await (await A.page.waitForSelector("button[aria-label='Record a voice message']:not([disabled])")).click();
    await A.page.waitForSelector("[aria-label='Recording a voice message']");
    await sleep(1500);
    await A.page.click("button[aria-label='Cancel voice message']");
    await A.page.waitForSelector("button[aria-label='Record a voice message']", { timeout: 15000 });
    await sleep(1000);
    r.check("Cancel throws the recording away (nothing is sent)", aPosts.length === postsBefore);
    await A.page.evaluate(() => {
      const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => {
        if (!window.__silentMic) return real(c);
        const ac = new AudioContext();
        const dest = ac.createMediaStreamDestination();
        const osc = ac.createOscillator(); const gain = ac.createGain(); gain.gain.value = 0;
        osc.connect(gain).connect(dest); osc.start();
        return dest.stream;
      };
      window.__silentMic = true;
    });
    await (await A.page.waitForSelector("button[aria-label='Record a voice message']:not([disabled])")).click();
    await A.page.waitForSelector("[aria-label='Recording a voice message']");
    await sleep(2000);
    await A.page.click("button[aria-label='Send voice message']");
    const warned = await A.page.waitForFunction(() => document.body.innerText.includes("couldn't hear anything"), { polling: 500, timeout: 15000 }).then(() => true).catch(() => false);
    const shown = await A.page.evaluate(() => document.querySelector("[role='status']")?.innerText || "");
    r.check("A silent microphone is caught before sending, with a clear message", warned && aPosts.length === postsBefore, warned ? "" : `notice: "${shown.slice(0, 80)}"`);
    await A.page.evaluate(() => { window.__silentMic = false; });

    // 9. The server checks every upload itself
    const val = await A.page.evaluate(async (g) => {
      const post = async (blob, dur = "3") => { const fd = new FormData(); fd.append("audio", blob, "x.webm"); fd.append("durationSec", dur); return (await fetch(`/api/community/${g}/voice`, { method: "POST", body: fd })).status; };
      const webmHeader = (n) => { const b = new Uint8Array(n); b.set([0x1a, 0x45, 0xdf, 0xa3]); return b; };
      return {
        notAudio: await post(new Blob(["<html>not a recording</html>".repeat(80)], { type: "audio/webm" })),
        tooBig: await post(new Blob([webmHeader(3_200_000)], { type: "audio/webm" })),
        badDuration: await post(new Blob([webmHeader(5000)], { type: "audio/webm" }), "999"),
      };
    }, GROUP);
    r.check("The server rejects files that aren't audio recordings", val.notAudio === 400, `HTTP ${val.notAudio}`);
    r.check("The server rejects recordings over the size limit", val.tooBig === 413, `HTTP ${val.tooBig}`);
    r.check("The server rejects impossible lengths", val.badDuration === 400, `HTTP ${val.badDuration}`);
    const anonUpload = await anon.page.evaluate(async (g) => { const fd = new FormData(); fd.append("audio", new Blob([new Uint8Array(4000)]), "x.webm"); fd.append("durationSec", "3"); return (await fetch(`/api/community/${g}/voice`, { method: "POST", body: fd })).status; }, GROUP);
    r.check("Signed-out visitors can't upload", anonUpload === 401, `HTTP ${anonUpload}`);

    // 10. Group list preview
    await B.page.goto(`${BASE}/community`, { waitUntil: "domcontentloaded" });
    await sleep(800);
    const preview = await B.page.evaluate((g) => document.querySelector(`a[href='/community/${g}']`)?.innerText || "", GROUP);
    const micIcon = await B.page.evaluate((g) => !!document.querySelector(`a[href='/community/${g}'] svg.lucide-mic`), GROUP);
    r.check("The group list previews a voice note with a mic icon and its length", micIcon && /0:0\d/.test(preview), preview.replace(/\s+/g, " ").slice(0, 90));

    const errs = [A, B, anon, M].flatMap((u) => u.page.__errors);
    r.check("No page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  } finally {
    const del = await prisma.post.deleteMany({ where: { OR: [{ id: { in: [...created] } }, { content: { contains: MARK } }] } });
    console.log(`(cleaned up ${del.count} test messages and their recordings)`);
    await prisma.$disconnect();
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
