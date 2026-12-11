import OpenAI from "openai";

/**
 * One OpenAI-compatible client for every provider.
 * Ollama, Gemini and OpenAI all expose the Chat Completions + Embeddings API,
 * so switching providers is just an env change.
 */
export type Provider = "ollama" | "gemini" | "openai";

export function getProvider(): Provider {
  const p = (process.env.LLM_PROVIDER || "ollama").toLowerCase();
  if (p === "gemini" || p === "openai") return p;
  return "ollama";
}

let cached: { key: string; client: OpenAI } | null = null;

export function getClient(): OpenAI {
  const provider = getProvider();
  if (cached && cached.key === provider) return cached.client;
  let client: OpenAI;
  if (provider === "gemini") {
    client = new OpenAI({
      apiKey: process.env.GEMINI_API_KEY || "missing",
      baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
      maxRetries: 0, // withRetry below waits as long as Google asks (the SDK's short backoff can't clear a per-minute limit)
    });
  } else if (provider === "openai") {
    client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || "missing" });
  } else {
    client = new OpenAI({
      apiKey: "ollama",
      baseURL: process.env.OLLAMA_BASE_URL || "http://localhost:11434/v1",
    });
  }
  cached = { key: provider, client };
  return client;
}

/**
 * Free Gemini keys have per-minute limits per model (15 requests/min for Flash-Lite, 2026-12), and Google says how
 * long to wait ("Please retry in 13.9s"). A busy model answers 503. Wait and try again instead of failing the
 * parent's question: up to 3 tries, at most 25 s per wait (a parent won't wait much longer; then it fails as before).
 * Only the request itself is retried; a stream that has started is never restarted.
 */
export async function withRetry<T>(fn: () => Promise<T>, label = "llm"): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const err = e as { status?: number; message?: string };
      const retryable = err.status === 429 || err.status === 503;
      // A daily limit ("per day") won't clear in seconds: fail at once.
      const daily = /per ?day|PerDay/i.test(err.message || "");
      if (!retryable || daily || attempt >= 3 || getProvider() === "ollama") throw e;
      const asked = Number((err.message || "").match(/retry in ([\d.]+)s/i)?.[1]);
      const wait = Math.min(25000, Number.isFinite(asked) && asked > 0 ? asked * 1000 + 500 : 4000 * attempt);
      console.warn(`[${label}] ${err.status}: waiting ${(wait / 1000).toFixed(1)} s, then trying again (${attempt}/2)`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

/**
 * Backup models (Gemini): free limits are PER MODEL (500 requests a day, 15 a minute, 2026-12), and on
 * 2026-12-11 the main model ran out for the day and the whole live Sage stopped. When a model's daily limit is
 * used up, the key can't use it (404), or it stays overloaded (503 after withRetry), the next one in
 * GEMINI_FALLBACK_MODELS is used. Default: gemini-3.1-flash-lite (quick; tested for answers and speech-to-text),
 * then gemini-3.5-flash (slower). A model that ran out is skipped for an hour, so it costs one request an hour
 * to notice it's back (the daily limit resets at midnight Pacific time).
 */
const FALLBACK_DEFAULT = "gemini-3.1-flash-lite,gemini-3.5-flash";
const resting = new Map<string, number>(); // model -> skip it until this time (ms)
export const modelResting = (m: string) => (resting.get(m) ?? 0) > Date.now();
export function restModel(m: string, ms: number, why: string) {
  resting.set(m, Date.now() + ms);
  console.warn(`[llm] ${m} ${why}: using a backup model for ${Math.round(ms / 60000)} min`);
}
export function fallbackModels(): string[] {
  if (getProvider() !== "gemini") return [];
  return (process.env.GEMINI_FALLBACK_MODELS ?? FALLBACK_DEFAULT).split(",").map((s) => s.trim()).filter(Boolean);
}
/** The models to try, in order: the configured one first, then the backups; ones resting are left out (unless all are). */
export function modelChain(first: string, light = false): string[] {
  const all = [...new Set([first, ...(light ? [chatModel(false)] : []), ...fallbackModels()])];
  const awake = all.filter((m) => !modelResting(m));
  return awake.length ? awake : all;
}

/** Why a model failed, as the chain needs it. */
export function failureKind(e: unknown): "thinking" | "daily" | "unavailable" | "busy" | "other" {
  const err = e as { status?: number; message?: string };
  const msg = err.message || "";
  if (err.status === 400 && /thinking|reasoning/i.test(msg)) return "thinking";
  if (err.status === 429 && /per ?day|PerDay/i.test(msg)) return "daily";
  if (err.status === 404) return "unavailable";
  if (err.status === 503 || err.status === 429) return "busy";
  return "other";
}

/**
 * One model call with the backups (Gemini): make(model, effort) builds the request; effort=false leaves out the
 * reasoning/thinking setting (some models reject a value others need: "Thinking level MINIMAL is not supported").
 */
export async function callModels<T>(first: string, light: boolean, label: string, make: (model: string, effort: boolean) => Promise<T>): Promise<T> {
  let last: unknown;
  for (const model of modelChain(first, light)) {
    for (const effort of [true, false]) {
      try {
        return await withRetry(() => make(model, effort), label);
      } catch (e) {
        last = e;
        const kind = failureKind(e);
        if (kind === "thinking" && effort && getProvider() === "gemini") { console.warn(`[${label}] ${model} rejected the thinking setting; trying without it`); continue; }
        if (getProvider() !== "gemini") throw e;
        if (kind === "daily") { restModel(model, 60 * 60000, "used up its free daily limit"); break; }
        if (kind === "unavailable") { restModel(model, 6 * 60 * 60000, "isn't available to this key"); break; }
        if (kind === "busy") { restModel(model, 2 * 60000, "is overloaded"); break; }
        throw e;
      }
    }
  }
  throw last;
}

/**
 * light = the cheap helper steps (planner, translation, moderation). Free Gemini limits are per model, so a
 * DIFFERENT light model (GEMINI_LIGHT_MODEL) doubles how many questions the app can take per minute.
 * Unset = the main model. Defaults: Flash-Lite, the free model that answered quickly in 2026-12 (Flash was
 * overloaded, and the 2.5 models are closed to new keys).
 */
export function chatModel(light = false): string {
  const p = getProvider();
  if (p === "gemini") {
    const main = process.env.GEMINI_CHAT_MODEL || "gemini-3.5-flash-lite";
    return (light && process.env.GEMINI_LIGHT_MODEL) || main;
  }
  if (p === "openai") {
    const main = process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini";
    return (light && process.env.OPENAI_LIGHT_MODEL) || main;
  }
  return process.env.OLLAMA_CHAT_MODEL || "qwen3:4b";
}

/**
 * Gemini Flash models "think" before answering by default, and those hidden tokens count against max_tokens:
 * a 300-token planner budget can come back empty. GEMINI_REASONING_EFFORT (e.g. "none", "minimal", "low"; which
 * values a model accepts varies, `npm run gemini:check` finds one) turns it down. Without it we leave room instead.
 */
function providerExtras(maxTokens: number, withEffort = true): { max_tokens: number; reasoning_effort?: string } {
  if (getProvider() !== "gemini") return { max_tokens: maxTokens };
  const effort = withEffort ? process.env.GEMINI_REASONING_EFFORT?.trim() : undefined;
  if (effort) return { max_tokens: effort === "none" ? maxTokens : maxTokens + 1024, reasoning_effort: effort };
  return { max_tokens: maxTokens + 2048 };
}

export function embedModel(): string {
  const p = getProvider();
  if (p === "gemini") return process.env.GEMINI_EMBED_MODEL || "gemini-embedding-001";
  if (p === "openai") return process.env.OPENAI_EMBED_MODEL || "text-embedding-3-small";
  return process.env.OLLAMA_EMBED_MODEL || "bge-m3";
}

/** Model used to look at photos. Gemini and GPT-4o-mini are multimodal; locally a vision model such as qwen3-vl. */
export function visionModel(): string {
  const p = getProvider();
  if (p === "gemini") return process.env.GEMINI_VISION_MODEL || process.env.GEMINI_CHAT_MODEL || "gemini-3.5-flash-lite";
  if (p === "openai") return process.env.OPENAI_VISION_MODEL || process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini";
  return process.env.OLLAMA_VISION_MODEL || "qwen3-vl:4b-instruct";
}

/**
 * One vision call that must return JSON. Returns null on any failure (callers fall back safely).
 * Locally we use Ollama's NATIVE /api/chat with think:false: the qwen3-vl tag is a thinking build and,
 * through the OpenAI-compatible endpoint, spends its whole token budget reasoning and returns nothing.
 */
/** opts.numCtx / timeoutMs: a full lab report needs more room than a photo question (about 2,000 image tokens). */
export async function visionJSON<T>(prompt: string, imageDataUrl: string, opts: { maxTokens?: number; numCtx?: number; timeoutMs?: number } = {}): Promise<T | null> {
  if (getProvider() === "ollama") {
    try {
      const base = (process.env.OLLAMA_BASE_URL || "http://localhost:11434/v1").replace(/\/v1\/?$/, "");
      const b64 = imageDataUrl.replace(/^data:image\/[a-z]+;base64,/, "");
      // Thinking builds may ignore think:false and reason first — give them room to finish.
      const thinkingBuild = !/instruct/i.test(visionModel());
      const res = await fetch(`${base}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: visionModel(), stream: false, think: false, format: "json",
          options: { temperature: 0, num_predict: thinkingBuild ? Math.max(1600, opts.maxTokens ?? 0) : opts.maxTokens ?? 500, num_ctx: opts.numCtx ?? 4096 },
          messages: [{ role: "user", content: prompt, images: [b64] }],
        }),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 120000),
      });
      if (!res.ok) throw new Error(`ollama ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const j = (await res.json()) as { message?: { content?: string } };
      return parseLooseJSON<T>(stripThink(j.message?.content || ""));
    } catch (e) {
      console.error("[visionJSON/ollama] failed:", (e as Error).message);
      return null;
    }
  }
  try {
    const res = await callModels(visionModel(), false, "vision", (model, effort) => getClient().chat.completions.create({
      model,
      messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: imageDataUrl } }] }],
      temperature: 0,
      ...providerExtras(opts.maxTokens ?? 500, effort),
      response_format: { type: "json_object" },
    } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming));
    return parseLooseJSON<T>(stripThink(res.choices[0]?.message?.content || ""));
  } catch (e) {
    console.error("[visionJSON] failed:", (e as Error).message);
    return null;
  }
}

/**
 * Thinking control.
 * - Recommended local model is Qwen3-4B-Instruct-2507 (no thinking mode at all) → nothing to do.
 * - Original hybrid Qwen3 models honour the "/no_think" soft switch → appended to the system prompt.
 * - Thinking-only models (e.g. Qwen3-4B-Thinking-2507) cannot be switched off; Ollama returns their
 *   reasoning in a separate field which we ignore. Any inline <think> blocks are stripped.
 * Set LLM_NO_THINK_SWITCH=false to stop appending "/no_think".
 */
function wantsNoThinkSwitch(model: string) {
  if (process.env.LLM_NO_THINK_SWITCH === "false") return false;
  return /qwen3/i.test(model) && !/instruct|2507/i.test(model) && getProvider() === "ollama";
}

export function stripThink(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/^[\s\S]*?<\/think>/, "").trim();
}

type Msg = OpenAI.Chat.Completions.ChatCompletionMessageParam;

function prepareMessages(messages: Msg[], model: string): Msg[] {
  if (!wantsNoThinkSwitch(model)) return messages;
  return messages.map((m, i) =>
    i === 0 && m.role === "system" ? { ...m, content: `${m.content}\n/no_think` } : m
  );
}


type ChatOpts = { temperature?: number; maxTokens?: number; light?: boolean };

export async function chatJSON<T>(messages: Msg[], opts: ChatOpts = {}): Promise<T | null> {
  try {
    const res = await callModels(chatModel(opts.light), !!opts.light, "chatJSON", (model, effort) => getClient().chat.completions.create({
      model,
      messages: prepareMessages(messages, model),
      temperature: opts.temperature ?? 0,
      ...providerExtras(opts.maxTokens ?? 400, effort),
      response_format: { type: "json_object" },
    } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming));
    const raw = stripThink(res.choices[0]?.message?.content || "");
    return parseLooseJSON<T>(raw);
  } catch (e) {
    console.error("[chatJSON] failed:", (e as Error).message);
    return null;
  }
}

export async function chatText(messages: Msg[], opts: ChatOpts = {}): Promise<string> {
  const res = await callModels(chatModel(opts.light), !!opts.light, "chatText", (model, effort) => getClient().chat.completions.create({
    model,
    messages: prepareMessages(messages, model),
    temperature: opts.temperature ?? 0.3,
    ...providerExtras(opts.maxTokens ?? 700, effort),
  } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming));
  return stripThink(res.choices[0]?.message?.content || "");
}

/** Streams text deltas, removing any <think>...</think> block on the fly. */
/** What we ask when a stream was cut off (the model then carries on from the exact point, tested 2026-12). */
const CONTINUE = "Your answer was cut off. Continue it from exactly where it stopped, in the same language. Do not repeat anything already written and do not start over.";
const MAX_CONTINUATIONS = 2;

export async function* chatStream(messages: Msg[], opts: ChatOpts = {}): AsyncGenerator<string> {
  const filter = new ThinkFilter();
  // The model and thinking setting that answered (a backup, if the main one ran out): the rest of a cut-off
  // answer is asked from the same one.
  let model = chatModel(opts.light), useEffort = true;
  const stream = await callModels(model, !!opts.light, "stream", (m, effort) => {
    model = m; useEffort = effort;
    return getClient().chat.completions.create({
      model: m,
      messages: prepareMessages(messages, m),
      temperature: opts.temperature ?? 0.3,
      ...providerExtras(opts.maxTokens ?? 800, effort),
      stream: true,
    } as OpenAI.Chat.Completions.ChatCompletionCreateParamsStreaming);
  });

  let soFar = "", finish: string | null = null;
  for await (const chunk of stream) {
    finish = chunk.choices[0]?.finish_reason ?? finish;
    const delta = chunk.choices[0]?.delta?.content || "";
    if (!delta) continue;
    soFar += delta;
    const out = filter.push(delta);
    if (out) yield out;
  }
  // Another reason than "stop" (length, safety, recitation…): log it, keep what we have.
  if (finish && finish !== "stop") console.warn(`[chatStream] ${model} stopped early: finish_reason=${finish} after ${soFar.length} characters`);

  // No finish reason at all = Gemini closed the stream part-way, with no error. On the free tier it does this
  // often (2026-12: 2–3 of 8 streams, one after 20 characters). Non-streamed requests were never cut off in the
  // same test (overload comes back as a clear 503, which withRetry waits out), so fetch the REST in one
  // non-streamed request and show it at once. Up to 2 tries; then report it, so the parent sees "try again".
  if (!finish && getProvider() === "gemini") {
    for (let k = 1; ; k++) {
      console.warn(`[chatStream] ${model} closed the stream after ${soFar.length} characters; fetching the rest (${k}/${MAX_CONTINUATIONS})`);
      try {
        const res = await withRetry(() => getClient().chat.completions.create({
          model,
          messages: prepareMessages([...messages, { role: "assistant", content: soFar }, { role: "user", content: CONTINUE }], model),
          temperature: opts.temperature ?? 0.3,
          ...providerExtras(opts.maxTokens ?? 800, useEffort),
        } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming), "rest");
        let more = stripThink(res.choices[0]?.message?.content || "");
        if (more) {
          // The rest restarts at a word boundary without its space ("Aap" + "ko pareshan" -> "Aapko"): add it.
          if (/\S$/.test(soFar) && /^[\p{L}\p{N}]/u.test(more)) more = " " + more;
          soFar += more;
          const out = filter.push(more);
          if (out) yield out;
        }
        if (res.choices[0]?.finish_reason === "stop" && more) break;
      } catch (e) {
        console.warn(`[chatStream] fetching the rest failed: ${(e as Error).message.slice(0, 120)}`);
      }
      if (k >= MAX_CONTINUATIONS) throw new Error("The answer stopped part-way (the AI service closed the connection). Please ask again.");
    }
  }
  const rest = filter.flush();
  if (rest) yield rest;
}

/**
 * Removes <think>...</think> blocks from a token stream, even when tags are split across chunks.
 * Text is emitted immediately unless the tail could be the start of a "<think>" tag.
 * Leading whitespace of the answer is trimmed.
 */
export class ThinkFilter {
  private buf = "";
  private inThink = false;
  private started = false;

  push(delta: string): string {
    this.buf += delta;
    let out = "";
    for (;;) {
      if (this.inThink) {
        const end = this.buf.indexOf("</think>");
        if (end === -1) { this.buf = this.buf.slice(-7); return this.emit(out); }
        this.buf = this.buf.slice(end + 8);
        this.inThink = false;
        continue;
      }
      const start = this.buf.indexOf("<think>");
      if (start !== -1) {
        out += this.buf.slice(0, start);
        this.buf = this.buf.slice(start + 7);
        this.inThink = true;
        continue;
      }
      const keep = partialTagSuffix(this.buf, "<think>");
      out += this.buf.slice(0, this.buf.length - keep);
      this.buf = this.buf.slice(this.buf.length - keep);
      return this.emit(out);
    }
  }

  flush(): string {
    const rest = this.inThink ? "" : this.buf;
    this.buf = "";
    return this.emit(rest);
  }

  private emit(s: string): string {
    if (!this.started) {
      s = s.replace(/^\s+/, "");
      if (s) this.started = true;
    }
    return s;
  }
}

function partialTagSuffix(s: string, tag: string): number {
  for (let k = Math.min(tag.length - 1, s.length); k > 0; k--) {
    if (tag.startsWith(s.slice(-k))) return k;
  }
  return 0;
}

/**
 * GEMINI_EMBED_DIMS (e.g. 768) asks for shorter vectors: less memory on a small server. Changing it means
 * re-running ingest (the stored vectors and the query vector must have the same length).
 * opts.patient: retry rate limits for minutes, not seconds (the one-off ingest on a free key's per-minute token limit).
 */
export async function embed(texts: string[], opts: { patient?: boolean } = {}): Promise<number[][]> {
  const client = getClient();
  const model = embedModel();
  const gemini = getProvider() === "gemini";
  const dims = gemini && Number(process.env.GEMINI_EMBED_DIMS) > 0 ? Number(process.env.GEMINI_EMBED_DIMS) : undefined;
  const out: number[][] = [];
  const batch = gemini ? 20 : 32;
  for (let i = 0; i < texts.length; i += batch) {
    const input = texts.slice(i, i + batch);
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await client.embeddings.create({ model, input, ...(dims ? { dimensions: dims } : {}) });
        for (const d of res.data) out.push(d.embedding as number[]);
        break;
      } catch (e) {
        const status = (e as { status?: number }).status;
        if (!opts.patient || status !== 429 || attempt >= 8) throw e;
        const wait = 15000 * (attempt + 1);
        console.warn(`  rate limited, waiting ${wait / 1000}s (batch ${i / batch + 1})`);
        await new Promise((r) => setTimeout(r, wait));
      }
    }
  }
  return out;
}

export function parseLooseJSON<T>(raw: string): T | null {
  if (!raw) return null;
  const cleaned = raw.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) {
      try { return JSON.parse(m[0]) as T; } catch { /* ignore */ }
    }
    return null;
  }
}
