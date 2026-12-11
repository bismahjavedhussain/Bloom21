/**
 * Checks a Gemini API key before deploying: which models it can use, whether a small JSON answer comes back
 * (Gemini "thinking" can eat a small token budget), which GEMINI_REASONING_EFFORT values the model accepts,
 * streaming, and embeddings (with and without GEMINI_EMBED_DIMS). Prints the .env lines to use.
 * The key is read from GEMINI_API_KEY (put it in .env, which is never committed) and is never printed.
 * Usage: npm run gemini:check
 *        npm run gemini:check -- --chat gemini-x-flash --light gemini-x-flash-lite --embed gemini-embedding-001
 */
import OpenAI from "openai";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error("GEMINI_API_KEY is not set. Add a line GEMINI_API_KEY=... to umeed/.env (create the key at https://aistudio.google.com/apikey).");
  process.exit(1);
}
const client = new OpenAI({ apiKey: key, baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/", maxRetries: 0 });
const short = (e: unknown) => {
  const x = e as { status?: number; message?: string };
  return `${x.status ?? ""} ${(x.message || String(e)).replace(/\s+/g, " ").slice(0, 160)}`.trim();
};

async function listModels(): Promise<string[]> {
  try {
    const ids: string[] = [];
    for await (const m of client.models.list()) ids.push(m.id.replace(/^models\//, ""));
    return ids;
  } catch (e) {
    console.log(`  could not list models: ${short(e)}`);
    return [];
  }
}

/** A planner-sized JSON request with a small budget: the case thinking breaks. */
async function tryJSON(model: string, effort?: string) {
  const t = Date.now();
  try {
    const res = await client.chat.completions.create({
      model,
      messages: [
        { role: "system", content: 'Return JSON only: {"intent": "question" | "greeting", "city": string | null}.' },
        { role: "user", content: "Assalam o alaikum, mera beta Lahore mein hai, uski feeding ke baare mein poochna hai." },
      ],
      temperature: 0,
      max_tokens: 300,
      response_format: { type: "json_object" },
      ...(effort ? { reasoning_effort: effort } : {}),
    } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming);
    const text = res.choices[0]?.message?.content?.trim() || "";
    let valid = false;
    try { JSON.parse(text.replace(/^```(?:json)?|```$/g, "")); valid = true; } catch { /* not JSON */ }
    return { ok: valid, note: valid ? `${Date.now() - t} ms` : text ? `not JSON: ${text.slice(0, 60)}` : "EMPTY (thinking used the budget)" };
  } catch (e) {
    return { ok: false, note: short(e) };
  }
}

async function tryStream(model: string, effort?: string) {
  try {
    const stream = await client.chat.completions.create({
      model, stream: true, max_tokens: 2400,
      messages: [{ role: "user", content: "In two short sentences in Roman Urdu: why is tummy time good for a baby?" }],
      ...(effort ? { reasoning_effort: effort } : {}),
    } as OpenAI.Chat.Completions.ChatCompletionCreateParamsStreaming);
    let out = "";
    for await (const p of stream) out += p.choices[0]?.delta?.content || "";
    return out.trim() ? { ok: true, note: out.trim().slice(0, 90).replace(/\s+/g, " ") + "…" } : { ok: false, note: "EMPTY" };
  } catch (e) {
    return { ok: false, note: short(e) };
  }
}

async function tryEmbed(model: string, dims?: number) {
  try {
    const res = await client.embeddings.create({ model, input: ["feeding a baby with Down syndrome", "بچے کو دودھ پلانا"], ...(dims ? { dimensions: dims } : {}) });
    const n = res.data[0]?.embedding.length || 0;
    return { ok: n > 0 && (!dims || n === dims), note: `${n} numbers per vector` };
  } catch (e) {
    return { ok: false, note: short(e) };
  }
}

const mark = (ok: boolean) => (ok ? "OK  " : "FAIL");

async function main() {
  console.log("Models this key can see:");
  const ids = await listModels();
  const chatIds = ids.filter((m) => /gemini/i.test(m) && !/embed|image|tts|live|audio|vision-only/i.test(m));
  const embedIds = ids.filter((m) => /embed/i.test(m));
  if (ids.length) {
    console.log(`  chat:       ${chatIds.join(", ") || "(none)"}`);
    console.log(`  embeddings: ${embedIds.join(", ") || "(none)"}`);
  }

  // Fixed versions only (not "-latest" aliases, which can change under the app), no previews.
  const stable = (m: string) => !/preview|exp|latest/i.test(m);
  const flashLites = chatIds.filter((m) => /flash-lite/i.test(m) && stable(m)).sort().reverse();
  // The model list can name models this key may not use: new keys get "404 no longer available to new users" for
  // the 2.5 models although they are listed. So each candidate is actually tried, and a 404 is skipped.
  // Usable = answers a small JSON request correctly within 8 s. Overloaded models (503, or 20–170 s answers, seen
  // for some Flash models on the free tier) would leave parents waiting, so they are skipped too.
  const usable = async (m: string) => {
    const r = await tryJSON(m);
    const ms = Number(r.note.match(/^(\d+) ms$/)?.[1]);
    return r.ok && ms < 8000;
  };
  async function firstUsable(cands: (string | undefined)[], label: string) {
    for (const m of [...new Set(cands.filter((x): x is string => !!x))]) {
      if (await usable(m)) return m;
      console.log(`  (skipping ${m} for ${label}: this key can't use it, or it's overloaded right now)`);
    }
    return undefined;
  }
  // Defaults: the newest Flash-Lite for answers, and a DIFFERENT Flash-Lite for the helper steps. Free limits are per
  // model (15 a minute), so two models take twice as many questions. Full Flash models were overloaded in 2026-12.
  const chat = arg("chat") || (await firstUsable([process.env.GEMINI_CHAT_MODEL, ...flashLites, "gemini-3.5-flash-lite"], "answers")) || "gemini-3.5-flash-lite";
  const light = arg("light") || (await firstUsable([process.env.GEMINI_LIGHT_MODEL, ...flashLites.filter((m) => m !== chat)], "helper steps")) || chat;
  const embedM = arg("embed") || process.env.GEMINI_EMBED_MODEL || embedIds.find((m) => /gemini-embedding/.test(m)) || "gemini-embedding-001";
  console.log(`\nTesting main=${chat}  light=${light}  embed=${embedM}\n`);

  const efforts = [undefined, "none", "minimal", "low"];
  const results: Record<string, Record<string, boolean>> = {};
  for (const model of [...new Set([chat, light])]) {
    results[model] = {};
    for (const eff of efforts) {
      const r = await tryJSON(model, eff);
      results[model][eff ?? "(default)"] = r.ok;
      console.log(`  ${mark(r.ok)} ${model} JSON, reasoning_effort=${eff ?? "(default)"}: ${r.note}`);
    }
  }
  // An effort value that works for every model we use (the app sends one value to all of them).
  const effort = ["none", "minimal", "low"].find((e) => Object.values(results).every((r) => r[e]));
  const defaultOk = Object.values(results).every((r) => r["(default)"]);

  const s = await tryStream(chat, effort);
  console.log(`  ${mark(s.ok)} ${chat} streaming${effort ? ` (effort ${effort})` : ""}: ${s.note}`);
  const e1 = await tryEmbed(embedM);
  console.log(`  ${mark(e1.ok)} ${embedM} embeddings: ${e1.note}`);
  const e2 = await tryEmbed(embedM, 768);
  console.log(`  ${mark(e2.ok)} ${embedM} embeddings with dimensions=768: ${e2.note}`);

  console.log("\nPut these in the server's environment (Render → Environment), with your key as GEMINI_API_KEY:\n");
  console.log("LLM_PROVIDER=gemini");
  console.log(`GEMINI_CHAT_MODEL=${chat}`);
  console.log(`GEMINI_LIGHT_MODEL=${light}`);
  if (light === chat) console.log("# tip: a different light model doubles the questions per minute (free limits are per model)");
  console.log(`GEMINI_EMBED_MODEL=${embedM}`);
  if (e2.ok) console.log("GEMINI_EMBED_DIMS=768");
  if (effort) console.log(`GEMINI_REASONING_EFFORT=${effort}`);
  else if (!defaultOk) console.log("# ! No setting gave a JSON answer for every model: try other models with --chat / --light.");
  const allOk = s.ok && e1.ok && (effort || defaultOk);
  console.log(allOk ? "\nAll checks passed." : "\nSome checks failed (see FAIL lines above).");
  process.exit(allOk ? 0 : 1);
}

main();
