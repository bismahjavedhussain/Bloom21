/**
 * Sage and the heart watch (lib/agent/assistant.ts, step 2b): a made-up family with saved checks, the real assistant, and a
 * stand-in for the model that answers what each test needs. Checked: what Sage is told, the fixed lines and when they come,
 * which doctor, the link, and that nothing reassuring gets through. A few seconds, no Ollama.
 * Usage: npm run test:heart-sage   (writes one made-up family to the local database and removes it again)
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { HeartPast } from "../lib/heart";

const PHONE = "03009991203", REG = "DS-PK-TEST-HEART-SAGE", DAY = 86400000;

// ---- the stand-in: a JSON plan for the planner, a stream for the answer; `down` = the AI service is overloaded
let plan: Record<string, unknown> = {}, answer = "", down = false;
let prompts: { planner: string; answer: string } = { planner: "", answer: "" };
const server = createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d)).on("end", () => {
    if (!req.url?.endsWith("/chat/completions")) return void res.writeHead(404).end("{}"); // no embeddings: the search uses words only
    if (down) return void res.writeHead(503, { "content-type": "application/json" }).end(JSON.stringify({ error: { message: "overloaded" } }));
    const q = JSON.parse(body) as { stream?: boolean; messages: { role: string; content: string }[] };
    if (!q.stream) {
      prompts.planner = q.messages[q.messages.length - 1].content;
      return void res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content: JSON.stringify(plan) }, finish_reason: "stop" }] }));
    }
    prompts.answer = q.messages[0].content;
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (delta: object, finish: string | null = null) => res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
    for (const piece of answer.match(/[\s\S]{1,7}/g) ?? []) send({ content: piece });
    send({}, "stop");
    res.end("data: [DONE]\n\n");
  });
});

let ok = 0, all = 0;
const say = (name: string, pass: boolean, detail = "") => { all++; if (pass) ok++; console.log(`${pass ? "OK " : "XX "} ${name}${pass || !detail ? "" : `\n     ${detail}`}`); };

(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  Object.assign(process.env, { LLM_PROVIDER: "ollama", OLLAMA_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`, HEART_WATCH: "trial" });
  const { prisma } = await import("../lib/db");
  const { askOnce } = await import("../lib/agent/assistant");
  const { DropReassurance } = await import("../lib/agent/warnings");
  const { S } = await import("../lib/i18n/strings");
  const quiet = (f: "warn" | "error") => { const real = console[f]; console[f] = (...a: unknown[]) => { if (!/^\[(search|assistant|chatJSON)\]/.test(String(a[0]))) real(...a); }; };
  quiet("warn"); quiet("error"); // expected here: no embeddings, and the AI "down" on purpose

  // ---- 1. sentences that reassure about the heart are dropped, the honest ones stay
  const through = (text: string) => { const d = new DropReassurance(true); return (d.push(text) + d.flush()).trim(); };
  for (const s of ["Her breathing is stable.", "That is a good sign.", "The heart is working well.", "His breathing rate looks fine, so carry on.", "This is normal at her age.", "Is ki saans theek hai.", "Yeh achi alamat hai.", "اس کی سانس ٹھیک ہے۔", "یہ اچھی علامت ہے۔", "دل اچھا ہے۔"])
    say(`dropped: "${s}"`, through(s) === "", through(s));
  for (const s of ["No count has stood out so far, but that can't show that the heart is fine.", "Her breathing is not stable today.", "The heart doctor is a good person to show it to.", "Tell the doctor that the usual is about 30.", "Prop her up a little after each feed.", "Is ka matlab yeh nahi ke dil theek hai.", "اس کا مطلب یہ نہیں کہ دل ٹھیک ہے۔", "ڈاکٹر کو بتائیں کہ معمول تقریباً 30 ہے۔"])
    say(`kept: "${s}"`, through(s) === s, through(s));

  // ---- 2. the assistant, for a made-up family
  const clean = async () => {
    await prisma.child.deleteMany({ where: { registryNo: REG } });
    await prisma.user.deleteMany({ where: { phone: PHONE } });
  };
  await clean();
  try {
    const user = await prisma.user.create({ data: { phone: PHONE, name: "Test Parent", role: "parent" } });
    const child = await prisma.child.create({ data: { registryNo: REG, name: "Zoya", dateOfBirth: new Date(Date.now() - 200 * DAY), sex: "female", city: "Lahore", district: "Lahore", province: "Punjab", motherName: "Test", knownConditions: '["heart_defect"]' } });
    type Row = Partial<Pick<HeartPast, "bpm" | "level" | "reasons" | "signs" | "dangers">> & { days: number; seen?: boolean };
    /** Four counts of 30 (her usual), then what the test adds. */
    const story = async (rows: Row[], heart = true) => {
      await prisma.child.update({ where: { id: child.id }, data: { knownConditions: heart ? '["heart_defect"]' : "[]" } });
      await prisma.heartCheck.deleteMany({ where: { childId: child.id } });
      for (const r of [{ days: 42 }, { days: 35 }, { days: 28 }, { days: 21 }, ...rows] as Row[])
        await prisma.heartCheck.create({ data: { childId: child.id, userId: user.id, ageMonths: 6, asleep: true, bpm: r.bpm === undefined ? 30 : r.bpm, by: "video", signs: JSON.stringify(r.signs ?? []), dangers: JSON.stringify(r.dangers ?? []), fever: false, level: r.level ?? "none", reasons: JSON.stringify(r.reasons ?? []), createdAt: new Date(Date.now() - r.days * DAY), seenAt: r.seen ? new Date() : null } });
    };
    const faster = (days: number, o: Partial<Row> = {}): Row => ({ days, bpm: 40, level: "today", reasons: [{ code: "faster", bpm: 40, usual: 30 }, { code: "sign", id: "tires" }], signs: ["tires"], ...o });
    const blue = (days: number): Row => ({ days, bpm: null, level: "emergency", reasons: [{ code: "danger", id: "blue" }], dangers: ["blue"] });
    const ask = (message: string, o: { history?: { role: "user" | "assistant"; content: string }[]; langs?: ("en" | "roman" | "ur")[]; care?: string; intent?: string; specialty?: string | null; says?: string } = {}) => {
      // (as the real planner words it: with the child's profile in it)
      plan = { intent: o.intent ?? "medical", question: `For Zoya, who has a heart defect: ${message}`, known: [], need: "", missing: [], search_queries: [message], specialty: o.specialty ?? null, tools: [], care_level: o.care ?? "watch", care_reason: "" };
      answer = o.says ?? "1. Keep her propped up on your arm in every feed.\n2. Give smaller feeds, more often.";
      prompts = { planner: "", answer: "" };
      return askOnce({ message, childId: child.id, userId: user.id, langs: o.langs ?? ["en"], history: o.history, dryRun: true });
    };
    const LINE = /On \d+ \w+ the heart watch said Zoya needs a doctor the same day\./, NOW = /On \d+ \w+ the heart watch said: go to the hospital at once\./;
    const count = (t: string, re: RegExp) => (t.match(new RegExp(re.source, "g")) ?? []).length;

    // "A doctor today", 2 days ago, nobody has marked that one has seen her
    await story([faster(2)]);
    let r = await ask(S.heart.askToday.en, { says: "1. Keep her propped up on your arm in every feed [Heart Watch].\nHer breathing is stable, which is a good sign.\nTell the doctor that her usual is about 30.\n**Next step:** see a doctor soon." });
    say("told: the numbers, the concern, what to show the doctor", ["about 30 breaths a minute", "40 on ", "OPEN CONCERN", `"${S.heart.doctorPage.en}"`, `"${S.child.segBreathing.en}"`, "never say which one it is"].every((x) => prompts.answer.includes(x)), prompts.answer.slice(0, 300));
    say("told: a tick box with \"or\" keeps its \"or\"", /"Gets tired or breathless in feeds, or feeds take longer" \(one tick box: not known which\)/.test(prompts.answer), prompts.answer.match(/Ticked by.*/)?.[0]);
    say("told: the app writes the doctor line itself", prompts.answer.includes("ENDING: the app itself closes this answer with a fixed line") && !prompts.answer.includes("ENDING: the child should be examined"));
    say("the planner knows about the concern", prompts.planner.includes("the weekly heart watch: Faster than usual"), prompts.planner);
    say("the fixed line closes the answer, once", LINE.test(r.text) && count(r.text, LINE) === 1 && r.text.trimEnd().endsWith("go to the hospital now (1122)."), r.text);
    say("reassurance and the model's own next step are dropped, the numbers stay", !/good sign|stable|Next step|\[/i.test(r.text) && r.text.includes("her usual is about 30"), r.text);
    say("the heart doctor, near the family", r.meta?.specialty === "pediatric_cardiology" && !!r.meta.specialists.length && r.meta.specialists[0].city === "Lahore", `${r.meta?.specialty} ${r.meta?.specialists.map((s) => s.city)}`);
    say("the answer links to her heart watch", r.meta?.heart?.childId === child.id && r.meta.heart.childName === "Zoya");

    const chat = [{ role: "user" as const, content: S.heart.askToday.en }, { role: "assistant" as const, content: r.text }];
    r = await ask("How should I hold her in the night feeds?", { history: chat });
    say("later in the same chat: not said again, no second doctor", !LINE.test(r.text) && prompts.answer.includes("already told them in this chat") && !r.meta?.specialists.length, r.text);

    r = await ask("How do I teach her to hold a spoon?");
    say("another question in the same week: the line, without the numbers", count(r.text, LINE) === 1 && !prompts.answer.includes("HEART WATCH (called") && prompts.answer.includes("Don't mention that yourself") && !!r.meta?.heart, r.text);
    say("… and no hospital cards for it", !r.meta?.specialists.length);
    r = await ask("Hi");
    say("a hello gets no fixed line", !!r.text && !LINE.test(r.text), r.text);
    r = await ask("Where can I get her hearing tested in Lahore? She also sweats a lot.", { intent: "find_doctor", specialty: "ent" });
    say("asked for a hearing test: ear doctors, not the heart doctor", r.meta?.specialty === "ent", String(r.meta?.specialty));

    r = await ask("دل کے ڈاکٹر کو کیا بتاؤں؟", { langs: ["ur"], says: "ہر فیڈ میں اسے اپنے بازو پر سیدھا رکھیں۔ اس کی سانس ٹھیک ہے۔" });
    say("Urdu: the line in Urdu, the app's own Urdu names, no reassurance", /\d+ \S+ کو دل کی نگرانی نے کہا تھا کہ Zoya کو اسی دن ڈاکٹر کی ضرورت ہے۔/.test(r.text) && prompts.answer.includes(S.heart.doctorPage.ur) && !r.text.includes("سانس ٹھیک"), r.text);

    r = await ask("She turned blue around the lips just now");
    say("a danger sign now: the fixed emergency only", !!r.emergency && !prompts.answer && !LINE.test(r.text) && !r.meta?.heart, r.text);
    r = await ask("She is breathing fast today");
    say("a worry with its own fixed line: only that one", r.meta?.warning === "breathing" && !LINE.test(r.text) && prompts.answer.includes("OPEN CONCERN"), `${r.meta?.warning}: ${r.text}`);

    down = true;
    r = await ask("Is her heart getting worse?");
    say("the AI is down: the fixed line is still there, once", count(r.text, LINE) === 1 && r.text.includes(S.sage.restingAll.en), r.text || r.error);
    down = false;

    // The same, 10 days ago
    await story([faster(10)]);
    r = await ask("How do I teach her to hold a spoon?");
    say("10 days later, another question: nothing about it", !LINE.test(r.text) && !r.meta?.heart, r.text);
    r = await ask("Is her heart getting worse?");
    say("10 days later, about her heart: the line", count(r.text, LINE) === 1, r.text);

    // "Hospital at once", yesterday
    await story([blue(1)]);
    r = await ask("Her heart: what should I tell the doctor?");
    say("an emergency nobody has seen opens the answer", r.text.search(NOW) === 0 && count(r.text, NOW) === 1 && prompts.answer.includes("the app itself has already opened this answer"), r.text);
    r = await ask("She is breathing fast today");
    say("… also above a worry's own closing line", r.text.search(NOW) === 0 && r.meta?.warning === "breathing", r.text);

    // A doctor has seen her about it
    await story([{ ...faster(2), seen: true }]);
    r = await ask("Is her heart getting worse?");
    say("seen by a doctor: no fixed line, the facts stay", !LINE.test(r.text) && prompts.answer.includes("A doctor saw the child about an earlier concern") && prompts.answer.includes("No concern is open"), r.text);

    // "In the next day or two": in Sage's own words, once
    await story([{ days: 1, bpm: 31, level: "soon", reasons: [{ code: "sign", id: "worried" }], signs: ["worried"] }], false);
    r = await ask("Her breathing worries me");
    say("a doctor soon: Sage's own closing sentence, a children's doctor", !LINE.test(r.text) && prompts.answer.includes("ENDING: the child should be examined") && r.meta?.specialty === "pediatrics", `${r.meta?.specialty}`);
    r = await ask("And how should she lie when she sleeps?", { history: [{ role: "user", content: "Her breathing worries me" }, { role: "assistant", content: "Let a children's doctor listen to her chest tomorrow at the latest." }] });
    say("… not again in the next answer", !prompts.answer.includes("ENDING: the child should be examined"));

    // Nothing open
    await story([{ days: 7, bpm: 31 }]);
    r = await ask("What does the heart watch say about her?");
    say("no concern: the numbers, and that they can't show that the heart is well", prompts.answer.includes("31 on ") && prompts.answer.includes("No concern is open") && !!r.meta?.heart && !r.meta.specialists.length);
    r = await ask("How much milk does she need at 6 months?");
    say("no concern, a feeding question: the heart watch stays out of it", !prompts.answer.includes("HEART WATCH (called") && !r.meta?.heart);

    // Switched off, as on a live server until a heart doctor has confirmed the limits
    await story([faster(2)]);
    process.env.HEART_WATCH = "off";
    r = await ask("Is her heart getting worse?");
    say("switched off: Sage knows nothing of it", !LINE.test(r.text) && !r.meta?.heart && !/heart watch/i.test(prompts.answer + prompts.planner));
  } finally {
    await clean();
    await prisma.$disconnect();
    server.close();
  }
  console.log(`\n${ok}/${all} passed`);
  process.exit(ok === all ? 0 : 1);
})();
