/**
 * Unit tests for the Sage helper and the speech-to-text fallback (no server, no model, no API key):
 *   npx tsx scripts/test-helper-stt.ts
 * 1. Which helper questions are about using the app (answered from the app guide) and which go to Sage's medical answers.
 * 2. The app guide: every screen has one, built from the app's own labels in all three languages.
 * 3. The phone's WAV (components/recorder.ts) and the server's WAV check (lib/stt.ts) agree.
 * 4. The Gemini request (audio, language rules, model) and every kind of reply, with a stand-in fetch.
 */
import { APP_PAGES, appGuide, isAppQuestion } from "../lib/agent/appHelp";
import { S } from "../lib/i18n/strings";
import { downsample, encodeWav } from "../components/recorder";
import { SttError, sttConfigured, transcribeGemini, wavInfo } from "../lib/stt";
import type { Lang } from "../lib/i18n";

let pass = 0, fail = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${detail ? ` — ${detail}` : ""}`);
};
const H = S.helper;
const LANGS: Lang[] = ["en", "roman", "ur"];

async function main() {
  console.log("Helper questions: app or health?");
  const app = [H.qDoctors1, H.qChild1, H.qChild3, H.qChildNew1, H.qChildNew2, H.qChildNew3, H.qProfile1, H.qProfile3,
    H.qCommunity1, H.qCommunity2, H.qCommunity3, H.qGroup1, H.qGroup2, H.qGroup3, H.qSettings1, H.qSettings2, H.qSettings3, H.qOther1, H.qOther2];
  const health = [H.qDoctors2, H.qDoctors3, H.qChild2, H.qProfile2, H.qOther3];
  for (const l of LANGS) {
    const missed = app.filter((q) => !isAppQuestion(q[l])).map((q) => q[l]);
    check(`every "how do I use the app" question is recognised (${l})`, missed.length === 0, missed.join(" | "));
    const caught = health.filter((q) => isAppQuestion(q[l])).map((q) => q[l]);
    check(`questions about the child's care are left to Sage (${l})`, caught.length === 0, caught.join(" | "));
  }
  const medical = [
    "How do I add solid food?", "How do I change his diaper?", "How can I save money for therapy?", "How do I give him medicine?",
    "Where can I get an echo in Lahore?", "How can I help him sit?", "How do I know if his breathing is fast?", "How do I read his thyroid report?",
    "Mera bacha doodh kaise peeye?", "Bukhar kaise kam karoon?", "بچے کو بخار کیسے کم کروں؟", "دودھ کیسے پلاؤں؟", "How do I record his breathing?",
  ];
  const wrong = medical.filter(isAppQuestion);
  check("health questions with app-like words still go to Sage", wrong.length === 0, wrong.join(" | "));
  // The heart watch by its name is a part of the app; what it says about the child is a health question
  const watch = ["How do I use the heart watch?", "Where is the heart watch?", "Dil ki nigrani kaise karoon?", "دل کی نگرانی کیسے کروں؟"].filter((q) => !isAppQuestion(q));
  check("how to use the heart watch: from the app guide", watch.length === 0, watch.join(" | "));
  const said = [...LANGS.map((l) => S.heart.askToday[l]), "The heart watch says her breathing is fast. How do I help her?", "How do I know if his heart is struggling?"].filter(isAppQuestion);
  check("what the heart watch says about the child: Sage", said.length === 0, said.join(" | "));

  console.log("\nThe app guide");
  for (const p of APP_PAGES) {
    const g = appGuide(p);
    check(`${p}: a guide with the app's layout`, g.includes("THE APP:") && g.includes("THIS SCREEN"), `${g.length} chars`);
  }
  for (const l of LANGS) {
    const doc = appGuide("doctors", l), others = LANGS.filter((x) => x !== l);
    const named = [S.doctors.saveAppt, S.doctors.addAppt, S.doctors.useLocation].every((m) => doc.includes(m[l]));
    const onlyThis = [S.doctors.saveAppt, S.doctors.addAppt].every((m) => others.every((o) => m[o] === m[l] || !doc.includes(m[o])));
    check(`Doctors guide in ${l}: buttons named as that screen shows them, no other language mixed in`, named && onlyThis);
  }
  check("Child page guide covers mark done, reports and the breathing check", ["Mark done", "Add a report", "New breathing check"].every((x) => appGuide("child-profile").includes(x)));
  for (const l of LANGS) {
    const on = [S.heart.title, S.heart.start, S.heart.filmNow, S.heart.doctorPage].every((m) => APP_PAGES.every((p) => appGuide(p, l, true).includes(m[l])));
    check(`heart watch in the guide (${l}): on every screen when it is on, nowhere when it is off`, on && !APP_PAGES.some((p) => appGuide(p, l).includes(S.heart.title[l])));
  }
  check("guides never mention a feature the app doesn't have (no booking online)", !APP_PAGES.some((p) => /book (an )?appointment online|online booking/i.test(appGuide(p))));

  console.log("\nWAV: what the phone records, what the server accepts");
  const second = new Float32Array(48000).map((_, i) => Math.sin((2 * Math.PI * 440 * i) / 48000) * 0.5);
  const down = downsample(second, 48000, 16000);
  check("48 kHz → 16 kHz keeps the length in time", down.length === 16000, `${down.length} samples`);
  const wav = Buffer.from(await encodeWav(down, 16000).arrayBuffer());
  const info = wavInfo(wav);
  check("the phone's WAV is read back as 16 kHz mono 16-bit, 1 s", !!info && info.rate === 16000 && info.channels === 1 && info.bits === 16 && Math.abs(info.seconds - 1) < 0.01, JSON.stringify(info));
  check("not a WAV → rejected", wavInfo(Buffer.from("hello, this is not audio at all, just text that is long enough")) === null);
  check("a WAV that isn't plain PCM → rejected", wavInfo(Buffer.concat([wav.subarray(0, 20), Buffer.from([3, 0]), wav.subarray(22)])) === null);

  console.log("\nGemini speech-to-text (stand-in fetch)");
  let seen: { url: string; init: RequestInit } | null = null;
  const fake = (status: number, body: unknown) => (async (url: string | URL | Request, init?: RequestInit) => {
    seen = { url: String(url), init: init || {} };
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  const reply = (transcript: string) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ transcript }) }] } }] });

  const text = await transcribeGemini(wav, "ur", { fetchImpl: fake(200, reply("  میرا بچہ  دودھ ٹھیک سے نہیں پیتا ")), key: "test-key", model: "gemini-2.5-flash" });
  check("the transcript comes back, spaces tidied", text === "میرا بچہ دودھ ٹھیک سے نہیں پیتا", text);
  const sent = seen as unknown as { url: string; init: RequestInit };
  const body = JSON.parse(String(sent.init.body));
  check("asks the chosen model's generateContent", sent.url.endsWith("/models/gemini-2.5-flash:generateContent"), sent.url);
  check("the key goes in a header, not the URL", (sent.init.headers as Record<string, string>)["x-goog-api-key"] === "test-key" && !sent.url.includes("test-key"));
  const parts = body.contents[0].parts;
  check("sends the WAV itself, unchanged", parts[0].inlineData.mimeType === "audio/wav" && Buffer.from(parts[0].inlineData.data, "base64").equals(wav));
  check("Urdu: asks for Urdu script and digits", /Urdu script/.test(parts[1].text) && /digits/.test(parts[1].text));
  check("never answers or translates (system instruction)", /Never answer the question, translate it/.test(body.systemInstruction.parts[0].text));
  check("JSON reply with a transcript field, temperature 0, no thinking on Flash",
    body.generationConfig.responseMimeType === "application/json" && body.generationConfig.temperature === 0 && body.generationConfig.thinkingConfig?.thinkingBudget === 0);
  await transcribeGemini(wav, "en", { fetchImpl: fake(200, reply("my baby is not feeding well")), key: "k", model: "gemini-2.5-pro" });
  const en = JSON.parse(String((seen as unknown as { init: RequestInit }).init.body));
  check("English: asks for English; no thinking setting sent to a non-Flash model", /speaking English/.test(en.contents[0].parts[1].text) && !en.generationConfig.thinkingConfig);
  check("nothing said → empty transcript", (await transcribeGemini(wav, "ur", { fetchImpl: fake(200, reply("")), key: "k" })) === "");
  check("a plain-text reply is used as it is", (await transcribeGemini(wav, "en", { fetchImpl: fake(200, { candidates: [{ content: { parts: [{ text: "hello" }] } }] }), key: "k" })) === "hello");
  const code = async (status: number) => { try { await transcribeGemini(wav, "ur", { fetchImpl: fake(status, { error: {} }), key: "k" }); return "no error"; } catch (e) { return e instanceof SttError ? `${e.code}/${e.status}` : String(e); } };
  check("too many requests → stt_busy (429)", (await code(429)) === "stt_busy/429");
  check("a bad or blocked key → stt_key (503)", (await code(403)) === "stt_key/503");
  check("audio Gemini can't use → stt_bad_audio (422)", (await code(400)) === "stt_bad_audio/422");
  check("Gemini down → stt_failed (502)", (await code(500)) === "stt_failed/502");
  // A model that rejects the thinking setting (Gemini 3.x differ; 2026-12-11 the live app showed "bad audio"):
  // the same model is asked again without it.
  const tries: { url: string; thinking: boolean }[] = [];
  const picky = (async (url: string | URL | Request, init?: RequestInit) => {
    const b = JSON.parse(String(init?.body));
    tries.push({ url: String(url), thinking: !!b.generationConfig.thinkingConfig });
    if (b.generationConfig.thinkingConfig) return new Response(JSON.stringify({ error: { message: "Thinking budget is not supported for this model." } }), { status: 400 });
    return new Response(JSON.stringify(reply("ٹھیک ہے")), { status: 200 });
  }) as typeof fetch;
  const pickyText = await transcribeGemini(wav, "ur", { fetchImpl: picky, key: "k", model: "gemini-x-flash-lite" });
  check("a model that rejects the thinking setting → asked again without it, and answers", pickyText === "ٹھیک ہے" && tries.length === 2 && tries[0].thinking && !tries[1].thinking, JSON.stringify(tries));
  // The main model used up its free daily limit → the backup model writes it down (and the main one rests).
  const saved = { p: process.env.LLM_PROVIDER, c: process.env.GEMINI_CHAT_MODEL, s: process.env.GEMINI_STT_MODEL, f: process.env.GEMINI_FALLBACK_MODELS };
  Object.assign(process.env, { LLM_PROVIDER: "gemini", GEMINI_CHAT_MODEL: "main-flash-lite", GEMINI_FALLBACK_MODELS: "backup-flash-lite" });
  delete process.env.GEMINI_STT_MODEL;
  const asked: string[] = [];
  const dailyOut = (async (url: string | URL | Request) => {
    asked.push(String(url).match(/models\/([^:]+)/)?.[1] || "");
    if (String(url).includes("main-flash-lite")) return new Response(JSON.stringify({ error: { message: "Quota exceeded for metric: generate_content_free_tier_requests, quotaId GenerateRequestsPerDayPerProjectPerModel-FreeTier" } }), { status: 429 });
    return new Response(JSON.stringify(reply("backup heard it")), { status: 200 });
  }) as typeof fetch;
  const fromBackup = await transcribeGemini(wav, "en", { fetchImpl: dailyOut, key: "k" });
  check("the main model's daily limit is used up → the backup model writes it down", fromBackup === "backup heard it" && asked[0] === "main-flash-lite" && asked.includes("backup-flash-lite"), asked.join(" → "));
  asked.length = 0;
  await transcribeGemini(wav, "en", { fetchImpl: dailyOut, key: "k" });
  check("…and the next request goes straight to the backup (the main one rests for an hour)", asked[0] === "backup-flash-lite", asked.join(" → "));
  // A model that rejects the request with some other 400 (the live gemini-3.5-flash-lite did, for clean audio):
  // the backup is tried, and only if every model says 400 is it "bad audio".
  Object.assign(process.env, { GEMINI_CHAT_MODEL: "picky-lite", GEMINI_FALLBACK_MODELS: "good-lite" });
  const asked400: string[] = [];
  const reject400 = (async (url: string | URL | Request) => {
    asked400.push(String(url).match(/models\/([^:]+)/)?.[1] || "");
    if (String(url).includes("picky-lite")) return new Response(JSON.stringify({ error: { message: "Request contains an invalid argument." } }), { status: 400 });
    return new Response(JSON.stringify(reply("the backup wrote it down")), { status: 200 });
  }) as typeof fetch;
  check("a model answering 400 for clean audio → the backup model writes it down", (await transcribeGemini(wav, "en", { fetchImpl: reject400, key: "k" })) === "the backup wrote it down", asked400.join(" → "));
  let allBad = "";
  try { await transcribeGemini(wav, "en", { fetchImpl: fake(400, { error: { message: "Invalid audio" } }), key: "k" }); } catch (e) { allBad = e instanceof SttError ? `${e.code}:${e.detail}` : String(e); }
  check("…and if every model says 400, it's 'bad audio', with Google's reason kept", allBad === "stt_bad_audio:Invalid audio", allBad);
  for (const [k, v] of [["LLM_PROVIDER", saved.p], ["GEMINI_CHAT_MODEL", saved.c], ["GEMINI_STT_MODEL", saved.s], ["GEMINI_FALLBACK_MODELS", saved.f]] as const) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  const offline = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
  let netErr = "";
  try { await transcribeGemini(wav, "ur", { fetchImpl: offline, key: "k" }); } catch (e) { netErr = e instanceof SttError ? e.code : String(e); }
  check("no connection to Gemini → stt_failed", netErr === "stt_failed");
  let noKey = "";
  try { await transcribeGemini(wav, "ur", { fetchImpl: fake(200, reply("x")), key: "" }); } catch (e) { noKey = e instanceof SttError ? e.code : String(e); }
  check("no API key → stt_unavailable, and nothing is sent", noKey === "stt_unavailable");

  const keep = { key: process.env.GEMINI_API_KEY, provider: process.env.STT_PROVIDER };
  process.env.GEMINI_API_KEY = ""; check("off without a key", !sttConfigured());
  process.env.GEMINI_API_KEY = "x"; delete process.env.STT_PROVIDER; check("on with a key (Gemini by default)", sttConfigured());
  process.env.STT_PROVIDER = "none"; check("STT_PROVIDER=none turns it off", !sttConfigured());
  process.env.GEMINI_API_KEY = keep.key ?? ""; if (keep.provider === undefined) delete process.env.STT_PROVIDER; else process.env.STT_PROVIDER = keep.provider;

  console.log(`\nHelper and speech-to-text: ${pass}/${pass + fail} checks passed`);
  if (fail) process.exitCode = 1;
}
main().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
