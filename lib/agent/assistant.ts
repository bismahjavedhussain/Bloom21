import { chatJSON, chatStream, failureKind } from "@/lib/llm/provider";
import { detectLang, type Lang } from "./lang";
import { triageRules, emergencyMessage, doctorBriefing, ifNowMessage, CATEGORY_SPECIALTY, type TriageResult } from "./triage";
import { formatAge } from "@/lib/care/schedule";
import { PLANNER_SYSTEM, PLANNER_EXAMPLES, answerSystem } from "./prompts";
import {
  searchKnowledge, findSpecialists, getChildContext, requestCallback, detectCity,
  SPECIALTY_LABEL, SPECIALTIES, type FacilityCard, type ChildContext,
} from "./tools";
import type { Hit } from "@/lib/rag/retrieve";
import { analyzePhoto, findingsContext, VISION_SIGNS, type VisionFindings, type VisionSign } from "./vision";
import { translate } from "@/lib/i18n/translate";
import { ScriptGuard } from "@/lib/i18n/script";
import { relevantResults } from "@/lib/reports/relevance";
import { appGuide, isAppQuestion, PAGE_NAME, type AppPage } from "./appHelp";
import { isParentCrisis, parentSupportFollowUp, parentSupportMessage } from "./parentSupport";
import { DropNextStep, DropReassurance, warningSigns, WARNING_NEXT, WARNING_PROMPT, WARNING_SPECIALTY, WARNING_TEXT, type WarningSign } from "./warnings";
import { MOMENT_CONTEXT, type MomentId } from "./moments";
import { fmt, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";

export interface Plan {
  intent: string;
  search_queries: string[];
  specialty: string | null;
  city: string | null;
  tools: string[];
  urgency: "emergency" | "urgent" | "routine";
  urgency_reason: string;
}

export interface SourceOut { n: number; title: string; titleUr: string | null; url: string | null; docId: string }

/** What the UI shows about an attached photo. signCodes let the screen label the signs in every chosen language. */
export interface PhotoOut { analysed: boolean; description: string; signs: string[]; signCodes: VisionSign[]; quality: "good" | "poor"; level: "emergency" | "urgent" | "none"; isChildPhoto: boolean }

/**
 * Streamed to the chat screen as NDJSON.
 *  - token: the answer in the first chosen language, as it is written.
 *  - lang_done: each further language, whole and checked (lib/i18n/translate.ts). ok:false means "translation unavailable".
 *  - emergency: one fixed, rules-only message per chosen language (never AI text).
 */
export type AssistantEvent =
  | { type: "meta"; lang: Lang; langs: Lang[]; triage: TriageResult & { llmUrgency?: string }; warning?: WarningSign | null; plan: Plan; specialists: FacilityCard[]; specialty: string | null; specialtyLabel: Msg | null; sources: SourceOut[]; checklist: ChildContext["overdue"] | null; callbackId?: string; photo?: PhotoOut | null; reports?: { count: number; childId: string; childName: string | null } | null; appHelp?: boolean; parentSupport?: boolean; question?: string; questionWhy?: string }
  | { type: "emergency"; text: string; lang: Lang }
  | { type: "token"; text: string }
  | { type: "lang_done"; lang: Lang; text: string; ok: boolean; why?: string }
  | { type: "done"; text: string; texts: Partial<Record<Lang, string>>; tookMs: number }
  | { type: "error"; message: string };

export interface AssistantInput {
  message: string;
  history?: { role: "user" | "assistant"; content: string }[];
  childId?: string | null;
  userId?: string | null;
  userCity?: string | null;
  voice?: boolean;
  lang?: Lang | null; // force output language
  /** The family's chosen languages, in order. When set, the answer comes in every one of them (first one streamed). */
  langs?: Lang[] | null;
  dryRun?: boolean; // evaluation: no side effects (no callbacks written)
  image?: string | null; // data:image/...;base64 — analysed in memory, never stored
  /** Use the child's saved test reports. Only when a parent of the child is asking (reports are private to parents). */
  withReports?: boolean;
  /** The screen the Sage helper was opened from (lib/agent/appHelp.ts). Questions about using the app are then
   *  answered from the app guide; anything else goes through Sage as usual. */
  page?: AppPage | null;
  /** The "right now" moment picked on Sage's welcome (lib/agent/moments.ts): a fixed note for the answer, never urgency. */
  moment?: MomentId | null;
}

const GREETING = /^\s*(salam|salaam|assalam|aoa|hi|hello|hey|shukriya|thank(s| you)|jazak|السلام|سلام|شکریہ|ہیلو)[\s\S]{0,25}$/i;

// Questions about stopping/changing a medicine always start with a fixed, unambiguous safety line
// (found in evaluation: the small model's Roman Urdu opening sentence on this topic could be misread).
const MED_CHANGE = /(stop|stopping|quit|skip|reduce|lower|increase|change|half|double|extra|less|fewer)\b.{0,40}\b(medicine|medication|dose|tablet|syrup|furosemide|lasix|thyroxine|eltroxin|drops)|(aadhi|adhi|aadha|adha|آدھی|آدھا|دگنی|ڈبل).{0,30}(goli|dawa|dawai|tablet|گولی|دوا)|(dawa|dawai|davai|medicine|dose|goli|syrup|tablet)\b.{0,30}\b(band|chor|chhor|kam|zyada|badal)|(دوا|دوائی|گولی|شربت).{0,30}(بند|چھوڑ|کم|زیادہ|بدل)/i;
const MED_SAFETY: Record<Lang, string> = {
  en: "Important: do not stop or change any medicine without asking the doctor who prescribed it — even if your child seems better.",
  roman: "Zaroori baat: koi bhi dawai doctor se poochay baghair band ya kam-zyada na karein — chahe bacha behtar lag raha ho.",
  ur: "ضروری بات: کوئی بھی دوا ڈاکٹر سے پوچھے بغیر بند یا کم زیادہ نہ کریں — چاہے بچہ بہتر لگ رہا ہو۔",
};

const ASK_CITY: Record<Lang, string> = {
  en: "Which city or district do you live in? Tell me and I can suggest the nearest hospital.",
  roman: "Aap kis shehar ya zila mein rehte hain? Batayein to main qareeb tareen hospital bata sakti hoon.",
  ur: "آپ کس شہر یا ضلع میں رہتے ہیں؟ بتائیں تو میں قریب ترین ہسپتال بتا سکتی ہوں۔",
};

// Parent explicitly asks to talk to a person / be called back.
const HUMAN_REQUEST = /(call me|talk to (a |some)?(person|human|someone|doctor|nurse)|speak to (a |some)?(person|human|someone)|call ?back|mujhe call|mujh se baat|kisi (insaan|banday|bande) se baat|kisi se baat karni|rabta karein|فون کریں|کال کریں|بات کرنی|رابطہ کریں)/i;

function defaultPlan(msg: string): Plan {
  return { intent: "medical", search_queries: [msg], specialty: null, city: null, tools: [], urgency: "routine", urgency_reason: "" };
}

function sanitizePlan(p: Partial<Plan> | null, msg: string): Plan {
  const base = defaultPlan(msg);
  if (!p || typeof p !== "object") return base;
  const tools = Array.isArray(p.tools) ? p.tools.filter((t) => typeof t === "string").slice(0, 4) : [];
  const qs = Array.isArray(p.search_queries) ? p.search_queries.filter((q) => typeof q === "string" && q.trim()).slice(0, 3) : [];
  const spec = typeof p.specialty === "string" && (SPECIALTIES as readonly string[]).includes(p.specialty) ? p.specialty : null;
  const urg = p.urgency === "emergency" || p.urgency === "urgent" ? p.urgency : "routine";
  return {
    intent: typeof p.intent === "string" ? p.intent : base.intent,
    search_queries: qs.length ? qs : base.search_queries,
    specialty: spec,
    city: typeof p.city === "string" && p.city && p.city !== "null" ? p.city : null,
    tools,
    urgency: urg,
    urgency_reason: typeof p.urgency_reason === "string" ? p.urgency_reason : "",
  };
}

/**
 * flagged: the child's saved results that are outside the lab's range. Given to the planner as background so a
 * question like "he is always sleepy" can also search the knowledge base for the thyroid, when the thyroid test
 * was high. Only the answer step quotes the reports to the parent.
 */
async function plan(message: string, history: AssistantInput["history"], flagged: string[] = []): Promise<Plan> {
  const recent = (history || []).slice(-4).map((h) => `${h.role === "user" ? "Parent" : "Sage"}: ${h.content.slice(0, 300)}`).join("\n");
  const background = flagged.length ? `\n\n(Background, use only if it relates to the message: the child's saved test reports show ${flagged.join("; ")}.)` : "";
  const msgs = [
    { role: "system" as const, content: PLANNER_SYSTEM },
    ...PLANNER_EXAMPLES.flatMap((e) => [
      { role: "user" as const, content: e.user },
      { role: "assistant" as const, content: JSON.stringify(e.plan) },
    ]),
    { role: "user" as const, content: (recent ? `Earlier conversation:\n${recent}\n\nLatest message: ` : "") + message + background },
  ];
  const p = await chatJSON<Partial<Plan>>(msgs, { maxTokens: 300, light: true });
  return sanitizePlan(p, message);
}

function buildContext(hits: Hit[], lang: Lang, child: ChildContext | null, specialists: FacilityCard[], specLabel: { en: string; ur: string } | null, includeAppointment: boolean, includeChecklist: boolean, city: string | null, relatedReports: string[] = []) {
  const parts: string[] = [];
  if (child) {
    parts.push(
      `CHILD PROFILE: ${child.name || "the child"}, age ${child.ageText}, sex ${child.sex}, ${child.city || child.district}. ` +
      `Diagnosis: ${child.diagnosisStatus}. Known conditions: ${child.conditions.join(", ") || "none recorded"}.`
    );
    if (includeChecklist || child.overdue.some((o) => o.critical)) {
      parts.push(`OVERDUE CHECKUPS: ${child.overdue.map((o) => o.title + (o.critical ? " (IMPORTANT)" : "")).join("; ") || "none"}. UPCOMING: ${child.upcoming.map((u) => `${u.title} on ${u.dueDate}`).join("; ") || "none"}.`);
    }
    if (child.appointments?.length) {
      parts.push(`APPOINTMENTS THE FAMILY SAVED: ${child.appointments.map((a) => `${a.when}, ${a.specialty} at ${a.place}`).join("; ")}. If relevant, remind them of the date and what to bring (CNIC, the child's B-form, earlier reports).`);
    }
    if (child.reports?.lines.length) {
      const today = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", year: "numeric" }).format(new Date());
      parts.push(
        `CHILD'S TEST REPORTS (saved by the parent, who checked each value against the paper; newest first; today is ${today}):\n${child.reports.lines.join("\n")}` +
        (child.reports.alerts.length ? `\nURGENT RESULTS (fixed safety rules): ${child.reports.alerts.join(" ")}` : "") +
        (relatedReports.length
          ? `\nRESULTS THAT RELATE TO THIS QUESTION (you MUST mention them): ${relatedReports.join(" | ")}. Say plainly that ${child.name || "the child"}'s saved report showed this and that the lab marked it. From the numbered CONTEXT, say that this kind of result CAN go together with what the parent describes. Do NOT say what the result means for ${child.name || "the child"} and do NOT say it is the cause (never "this means…", "because of this…", "is wajah se…"): only the doctor can say that, so advise showing the report to the child's doctor soon. Then still give the usual safe home steps and warning signs.`
          : "") +
        `\nHOW TO USE THE REPORTS: bring a result in only when it relates to the parent's question. Quote it plainly (test, value, date) and say whether the lab marked it above or below its range. Explain in simple words what that test checks, using the numbered CONTEXT, and say to show the report to the child's doctor.` +
        (child.reports.alerts.length ? " If an URGENT RESULT relates to the question, say clearly that they must see a doctor as the app told them." : "") +
        " Never call a result normal, fine or good, never diagnose from it, and never suggest starting, stopping or changing medicine."
      );
    }
  }
  hits.forEach((h, i) => {
    let text = h.text;
    // For English replies, drop Urdu-only text to save context; for Urdu keep it (helps fluent Urdu).
    if (lang === "en") text = text.replace(/A \(Urdu\):[\s\S]*$/, "").replace(/Q \(Urdu\):.*\n/, "");
    parts.push(`[${i + 1}] ${h.title}${h.section && h.section !== "FAQ" ? " — " + h.section : ""}\n${text.slice(0, lang === "en" ? 1100 : 1400)}`);
  });
  if (specialists.length) {
    parts.push(
      `RECOMMENDED SPECIALIST: ${specLabel ? `${specLabel.en} (${specLabel.ur})` : ""}\nHOSPITALS FROM OUR VERIFIED DIRECTORY (shown to the parent as cards; mention 1-2 by name). Only the departments listed are verified — do NOT claim a hospital offers a specific test (e.g. sleep study) unless the CONTEXT says so; tell the parent to ask the hospital:\n` +
      specialists.map((s) => `- ${s.name}, ${s.city}${s.phone ? `, phone ${s.phone}` : ""}${s.appointmentInfo ? `. Appointment: ${s.appointmentInfo}` : ""}`).join("\n")
    );
    if (!city) parts.push("CITY UNKNOWN: the hospitals above are examples from big cities. Ask the parent which city or district they live in, so the nearest hospital can be suggested.");
    else if (!specialists.some((sp) => sp.sameCity)) {
      const near = specialists[0];
      parts.push(`LOCATION: the parent is in ${city}. Our verified directory has no suitable hospital in ${city}; the nearest listed is in ${near.city}${near.distanceKm != null ? ` (about ${near.distanceKm} km away)` : ""}. Say this honestly, mention the nearest city, and suggest also asking the local District Headquarters (DHQ) hospital's children's department.`);
    }
  }
  if (includeAppointment) {
    parts.push(
      "HOW TO GET AN APPOINTMENT AT A PUBLIC HOSPITAL (general): go early in the morning to the OPD (outpatient) counter, get an OPD slip (parchi), first see the children's (pediatrics) OPD who can refer you to the specialist; bring the mother's/father's CNIC, the child's B-form or birth certificate, and all previous reports (e.g. echo, blood tests). Ask the hospital about Sehat Card coverage."
    );
  }
  return parts.join("\n\n");
}

export async function* runAssistant(input: AssistantInput): AsyncGenerator<AssistantEvent> {
  const t0 = Date.now();
  const typed = input.message.trim().slice(0, 2000);
  // What the parent typed, or (Roman Urdu from an Urdu family) its Urdu-script version: see step 1b.
  let message = typed;
  // The family's chosen languages win. Without them (evaluation, old clients): the question's own language.
  const langs: Lang[] = input.langs?.length
    ? input.langs
    : [input.voice ? (detectLang(message) === "en" ? "en" : "ur") : input.lang || detectLang(message)];
  const lang: Lang = langs[0];
  const extraLangs = langs.slice(1);

  let emergencySent = false;
  let warningSent = false; // a warning sign's fixed text (lib/agent/warnings.ts) is already in the answer
  try {
    const child = input.childId ? await getChildContext(input.childId, { withReports: !!input.withReports }) : null;

    // 1) Rules-first triage (deterministic): the child's danger signs, and a parent in crisis (fixed support text).
    const triage: TriageResult & { llmUrgency?: string } = triageRules(message, child?.ageMonths ?? null);
    const parentCrisis = isParentCrisis(message);
    // 1a) A sign that needs a doctor today, not an emergency on its own (lib/agent/warnings.ts, e.g. shivering): the
    //     answer opens with its fixed text (when to go now, see a doctor today), and the urgency is "urgent".
    const warning: WarningSign | null = triage.level === "none" && !parentCrisis ? warningSigns(message).signs[0] ?? null : null;
    if (warning) { triage.level = "urgent"; triage.source = "rules"; triage.matched = warningSigns(message).matched; }
    // 1a') A question ABOUT danger signs ("what do infantile spasms look like?"): a normal, helpful answer that opens
    //      with the fixed "if this is happening right now, go now or call 1122" line (triage.ts, tier 3).
    const asked = !warning && !parentCrisis && triage.level === "none" && triage.asked?.length ? triage.asked : null;

    // 2) Planner (LLM) — skipped for greetings and for rule-detected emergencies
    //    (an emergency must never wait for, or depend on, the model).
    const isGreeting = GREETING.test(message);
    const isRuleEmergency = triage.level === "emergency";

    // 1b) An Urdu family typed Roman Urdu ("bachay ko bukhar hai"): it becomes Urdu script before anything else reads
    //     it, the parent's bubble shows that version, and the answer is in Urdu (user, 2026-12-11). Never for a
    //     rule emergency or a parent in crisis (those answers are fixed and instant: no model may delay them); the
    //     danger-sign rules above already ran on exactly what was typed. If the conversion fails, the typed text is
    //     used (the answer is still in Urdu).
    let converted = false;
    let convertWhy: string | undefined; // why the conversion was rejected (in meta, for diagnosis)
    if (lang === "ur" && !isRuleEmergency && !parentCrisis && detectLang(typed) === "roman") {
      const tr = await translate(typed, "roman", "ur", { kind: "question" }).catch(() => null);
      if (tr?.ok && tr.text.trim()) { message = tr.text.trim(); converted = true; }
      else {
        convertWhy = tr?.why || "failed";
        console.warn(`[assistant] couldn't turn the Roman Urdu question into Urdu script (${convertWhy}); using it as typed`);
      }
    }
    // A photo is analysed FIRST, then the planner runs (skipped for rule emergencies — those must be instant).
    // Sequential on purpose: on a 6 GB GPU the vision and chat models cannot both stay loaded, and running
    // them in parallel makes Ollama swap models three times instead of once.
    const findings: VisionFindings | null = input.image && !isRuleEmergency && !parentCrisis ? await analyzePhoto(input.image, message) : null;
    // Asked from the helper about using the app (and no danger sign): answered from the app guide alone.
    const appHelp = !!input.page && triage.level === "none" && !parentCrisis && !input.image && !isGreeting && isAppQuestion(message);
    const p: Plan = parentCrisis && !isRuleEmergency
      ? { intent: "parent_support", search_queries: [], specialty: null, city: null, tools: [], urgency: "emergency", urgency_reason: "parent in crisis (rules)" }
      : isGreeting && !input.image
      ? { intent: "greeting", search_queries: [], specialty: null, city: null, tools: [], urgency: "routine", urgency_reason: "" }
      : appHelp
        ? { intent: "app_help", search_queries: [], specialty: null, city: null, tools: [], urgency: "routine", urgency_reason: "" }
        : isRuleEmergency
        ? { intent: "medical", search_queries: [message, ...triage.matched], specialty: null, city: null, tools: ["find_specialists"], urgency: "emergency", urgency_reason: triage.matched.join(", ") }
        : await plan(findings?.description ? `${message}\n(Photo shows: ${findings.description})` : message, input.history, child?.reports?.flagged ?? []);

    // Photo findings can only RAISE urgency (blue colour / chest pulling in → emergency).
    if (findings && findings.level !== "none" && findings.is_child_photo) {
      const labels = findings.signs.map((sg) => `photo (AI): ${VISION_SIGNS[sg].en}`);
      if (findings.level === "emergency" && triage.level !== "emergency") {
        triage.level = "emergency"; triage.source = "vision";
        triage.categories = [...new Set([...triage.categories, "breathing_heart" as const])];
        triage.matched = [...triage.matched, ...labels];
      } else if (findings.level === "urgent" && triage.level === "none") {
        triage.level = "urgent"; triage.source = "vision"; triage.matched = labels;
      }
    }
    const photo: PhotoOut | null = input.image
      ? findings
        ? { analysed: true, description: findings.description, signs: findings.signs.map((sg) => VISION_SIGNS[sg][lang]), signCodes: findings.signs, quality: findings.quality, level: findings.level, isChildPhoto: findings.is_child_photo }
        : { analysed: false, description: "", signs: [], signCodes: [], quality: "poor", level: "none", isChildPhoto: true }
      : null;

    // LLM may raise (never lower) urgency. (A parent in crisis is answered by rules below, not as the child's urgency.)
    triage.llmUrgency = p.urgency;
    if (!parentCrisis && triage.level === "none" && p.urgency === "emergency") { triage.level = "urgent"; triage.source = "llm"; triage.matched = [p.urgency_reason || "model flagged as possibly urgent"]; }

    // 3) Tools.
    // Location comes only from real sources: this message, the parent's earlier messages, the child's
    // registration, or the user's profile. The planner's own "city" is NOT trusted — in testing it invented
    // "Lahore" for a question that named no place, which would send a family to the wrong hospitals.
    const earlierUserText = (input.history || []).filter((h) => h.role === "user").map((h) => h.content).join(" . ");
    const city = detectCity(message) || detectCity(earlierUserText) || child?.city || input.userCity || null;
    let specialty = p.specialty;
    // For a rule-detected emergency, route to the service that matches the danger sign.
    if (triage.categories.length) specialty = CATEGORY_SPECIALTY[triage.categories[0]];
    else if (warning) specialty = WARNING_SPECIALTY[warning]; // likewise for a sign that needs a doctor today
    // In an emergency, hospital cards only help if we know where the family is; otherwise the
    // message says "nearest hospital emergency" and the UI shows the 1122 button.
    const wantSpecialists = triage.level === "emergency"
      ? !!city
      : p.tools.includes("find_specialists") || ["find_doctor", "appointment"].includes(p.intent);
    const wantAppointment = p.tools.includes("appointment_guide") || p.intent === "appointment";
    const wantChecklist = p.tools.includes("care_checklist");

    // Saved results that relate to this worry (fixed links, lib/reports/relevance.ts): their topic is also searched,
    // so Sage can explain the link from a cited source.
    const related = child?.reports && !isGreeting && !appHelp && !parentCrisis ? relevantResults(message, child.reports.items) : null;
    const queries = isGreeting || appHelp || (parentCrisis && !isRuleEmergency) ? [] : [...p.search_queries, message, ...(related?.searches ?? [])]; // app questions: the app guide only
    const [hits, specialists] = await Promise.all([
      queries.length ? searchKnowledge(queries, 5) : Promise.resolve([] as Hit[]),
      wantSpecialists ? findSpecialists({ city, specialty: specialty || "pediatrics", limit: 3 }) : Promise.resolve([] as FacilityCard[]),
    ]);

    // A human callback is queued for emergencies, or when the parent explicitly asks for a person
    // (the planner alone is not trusted to trigger it — small models over-use this tool).
    const asksForHuman = HUMAN_REQUEST.test(message);
    let callbackId: string | undefined;
    if (!input.dryRun && (triage.level === "emergency" || parentCrisis || asksForHuman || (p.tools.includes("request_callback") && triage.level === "urgent"))) {
      // Staff see why to call, never the parent's own words: chats are the family's alone (owner, 2026-12-16). The
      // danger signs are the rules' fixed labels ("blue lips"), not text from the message.
      const why = [
        triage.level === "emergency" ? `EMERGENCY: Sage gave emergency advice (danger signs: ${triage.matched.join(", ")}). Call the family now.` : null,
        parentCrisis ? "PARENT SUPPORT: the parent may be in crisis (Sage sent the fixed support reply). Call gently." : null,
        !parentCrisis && triage.level !== "emergency" ? (asksForHuman ? "The family asked Sage to talk to a person." : "Sage noticed an urgent worry; the family may need a call.") : null,
      ].filter(Boolean).join(" ");
      const cb = await requestCallback({
        reason: why,
        priority: triage.level === "emergency" || parentCrisis ? "urgent" : "normal",
        childId: child?.id, userId: input.userId,
      });
      callbackId = cb.id;
    }

    const specLabel = specialty ? SPECIALTY_LABEL[specialty] || null : null;
    const sources: SourceOut[] = hits.map((h, i) => ({ n: i + 1, title: h.title, titleUr: h.titleUr, url: h.sources[0]?.url || null, docId: h.docId }));

    yield { type: "meta", lang, langs, triage, warning, plan: p, specialists, specialty: specialty || null, specialtyLabel: specLabel, sources, checklist: wantChecklist && child ? child.overdue : null, callbackId, photo, appHelp, parentSupport: parentCrisis,
      // The question in Urdu script, when Roman Urdu was converted (the parent's bubble then shows it)
      question: converted ? message : undefined,
      ...(convertWhy ? { questionWhy: convertWhy } : {}),
      // The "Sage also looked at the reports" link appears only when a saved result relates to this question (or is urgent).
      reports: child?.reports && (related?.lines.length || child.reports.alerts.length) ? { count: child.reports.count, childId: child.id, childName: child.name } : null };

    // 4) Deterministic emergency message first (never depends on the LLM), followed by a
    //    deterministic "what to tell the doctor" briefing. No free-text generation in emergencies.
    //    Both exist in all three languages, so every chosen language gets them at once.
    let full = "";
    // A parent in crisis: the fixed support message (coral panel, 1122 button) and a fixed line under it. No model.
    if (parentCrisis && triage.level !== "emergency") {
      emergencySent = true;
      for (const l of langs) yield { type: "emergency", lang: l, text: parentSupportMessage(l, !!callbackId) };
      const follow = parentSupportFollowUp(lang);
      yield { type: "token", text: follow };
      const texts: Partial<Record<Lang, string>> = { [lang]: follow };
      for (const l of extraLangs) { texts[l] = parentSupportFollowUp(l); yield { type: "lang_done", lang: l, text: texts[l]!, ok: true }; }
      yield { type: "done", text: follow, texts, tookMs: Date.now() - t0 };
      return;
    }
    if (triage.level === "emergency") {
      emergencySent = true;
      for (const l of langs) yield { type: "emergency", lang: l, text: emergencyMessage(triage, l) + (parentCrisis ? `\n\n${parentSupportMessage(l, !!callbackId)}` : "") };
      const age = (l: Lang) => (child ? formatAge(new Date(Date.now() - child.ageMonths * 30.44 * 86400000), l) : null);
      const brief = doctorBriefing(triage, lang, age(lang));
      yield { type: "token", text: brief };
      const texts: Partial<Record<Lang, string>> = { [lang]: brief };
      for (const l of extraLangs) {
        texts[l] = doctorBriefing(triage, l, age(l));
        yield { type: "lang_done", lang: l, text: texts[l]!, ok: true };
      }
      yield { type: "done", text: brief, texts, tookMs: Date.now() - t0 };
      return;
    }

    // 5) Grounded answer (streamed).
    let context = buildContext(hits, lang, child, specialists, specLabel, wantAppointment, wantChecklist, city, related?.lines ?? []);
    if (input.image) {
      context = (findings
        ? findingsContext(findings)
        : "PHOTO: the parent attached a photo but it could not be analysed. Say so kindly, answer from their words, and suggest describing what they see.") + "\n\n" + context;
    }
    if (appHelp && input.page) {
      // In the answer's language, so each button is named exactly as this parent's screen shows it.
      context = `APP GUIDE (how Bloom 21 works; every button is written as it appears on screen):\n${appGuide(input.page, lang)}` + (context ? `\n\n${context}` : "");
    } else if (input.page) {
      context = `The parent is using the Bloom 21 app's ${PAGE_NAME[input.page]} screen.` + (context ? `\n\n${context}` : "");
    }
    if (input.moment && !appHelp) context = `PARENT'S MOMENT: ${MOMENT_CONTEXT[input.moment]}` + (context ? `\n\n${context}` : "");
    const sys = answerSystem(lang, !!input.voice);
    const extra =
      warning
        ? `\n\nIMPORTANT: This may be urgent. ${WARNING_PROMPT[warning]}`
      : triage.level === "urgent"
        ? "\n\nIMPORTANT: This may be urgent. Advise seeing a doctor today, and going to emergency (1122) at once if there is trouble breathing, blue lips, fits, or the child is hard to wake."
      : asked
        ? "\n\nThe parent is asking ABOUT warning signs, not saying they are happening now. A fixed line shown before your words already says to go to the hospital now or call 1122 if these signs are happening right now: do not repeat it. Answer the question itself helpfully and concretely: what the signs look like, how common they are and why they matter in Down syndrome, what the parent can do, and when to see a doctor."
        : isGreeting
          ? "\n\nThe parent is just greeting or thanking you. Reply warmly in 1-2 sentences and invite them to ask anything about their child."
          : appHelp && input.page
            ? `\n\nThe parent opened you from the Bloom 21 app's "${PAGE_NAME[input.page]}" screen and is asking how to use the app. Answer ONLY from the APP GUIDE in the CONTEXT, in 2-5 short numbered steps. Name each button exactly as the guide writes it in the language you are answering in, and say where on the screen it is. Do not invent buttons, screens or features that are not in the guide; if the guide does not cover the question, say so and suggest asking in the full Sage section. No medical advice, no warning signs, no [n] citations.`
            : hits.length === 0
              ? "\n\nNo relevant context was found. Say kindly that you don't have verified information on this and suggest asking their child's doctor. Offer to help find a doctor."
              : "";

    const history = (input.history || []).slice(-4).map((h) => ({ role: h.role, content: h.content.slice(0, 600) }));
    // The question's script differs from the answer's language (a spoken Urdu question for a family reading Roman
    // Urdu or English, or the other way round): the free Gemini model then tends to answer in the question's script,
    // whatever the system prompt says, and the parent saw "part of this answer didn't come out right" (2026-12-11).
    // A one-line reminder next to the question itself is followed far more reliably.
    const urduScriptQ = /[؀-ۿ]/.test(message);
    const scriptNote = lang !== "ur" && urduScriptQ
      ? `\n\n(Write your whole answer in ${lang === "roman" ? "Roman Urdu, using English letters a-z only" : "English"}. Do not use Urdu script.)`
      : lang === "ur" && !urduScriptQ
        ? "\n\n(Write your whole answer in Urdu script.)"
        : "";
    const msgs = [
      { role: "system" as const, content: sys + extra + (context ? `\n\nCONTEXT:\n${context}` : "") },
      ...history,
      { role: "user" as const, content: message + scriptNote },
    ];
    const medLine = MED_CHANGE.test(message) || MED_CHANGE.test(typed); // the rule sees what was typed, too
    if (medLine) {
      const line = MED_SAFETY[lang] + "\n\n";
      full += line;
      yield { type: "token", text: line };
    }
    // A question about danger signs: the fixed "if this is happening right now" line opens the answer.
    if (asked) {
      const line = ifNowMessage(asked, lang) + "\n\n";
      full += line;
      yield { type: "token", text: line };
    }
    // A sign that needs a doctor today: its fixed text opens the answer (after the medicine line), never the model's.
    if (warning) {
      const line = WARNING_TEXT[warning][lang] + "\n\n";
      full += line;
      warningSent = true;
      yield { type: "token", text: line };
    }
    // Saved reports: an urgent result from the last 7 days always opens the answer with the fixed "see a doctor"
    // text (rules, like the emergency triage), and an answer that used the reports always ends with a fixed reminder
    // that only the doctor can say what results mean. Neither is written or translated by the model.
    const recentUrgent = child?.reports?.urgent.filter((u) => u.recent) ?? [];
    const urgentMsg: Msg | null = recentUrgent.length
      ? fmt(recentUrgent.some((u) => u.when === "today") ? S.reports.alertToday : S.reports.alertSoon, { tests: recentUrgent.map((u) => u.text).join(", ") })
      : null;
    const doctorMsg: Msg | null = child && (related?.lines.length || urgentMsg) ? fmt(S.reports.onlyDoctor, { name: child.name || "your child" }) : null;
    if (urgentMsg) {
      const line = urgentMsg[lang] + "\n\n";
      full += line;
      yield { type: "token", text: line };
    }
    let body = ""; // only the model's words: the fixed lines are never machine-translated
    // Each piece is kept in the answer's own script (lib/i18n/script.ts): the free Gemini model sometimes writes
    // "lậtayen" or "sلاتay" in Roman Urdu. SCRIPT_GUARD=off shows the model's raw text (the eval's before/after).
    const guard = process.env.SCRIPT_GUARD !== "off" ? new ScriptGuard(lang) : null;
    const dropNext = warning ? new DropNextStep() : null; // a warning sign's "Next step" is fixed (added below)
    const calm = warning ? new DropReassurance() : null; // and never "this is normal" under its note
    for await (const raw of chatStream(msgs, { maxTokens: 650, temperature: 0.3 })) {
      const guarded = guard ? guard.push(raw) : raw;
      const stepped = dropNext ? dropNext.push(guarded) : guarded;
      const tok = calm ? calm.push(stepped) : stepped;
      if (!tok) continue; // Urdu text held back until the guard sees where it ends
      full += tok;
      body += tok;
      yield { type: "token", text: tok };
      // Stop a model that gets stuck repeating one word, instead of streaming hundreds of copies.
      // (Spaces, not \b, around the word: \b only knows ASCII letters, and Urdu loops must be caught too.)
      if (/(?:^|\s)([\p{L}\p{N}']+)(?:\s+\1){5}\s*$/u.test(body.slice(-300))) break;
    }
    if (guard || dropNext || calm) {
      const held = guard ? guard.flush() : "";
      const stepped = dropNext ? dropNext.push(held) + dropNext.flush() : held;
      const rest = calm ? calm.push(stepped) + calm.flush() : stepped;
      if (rest) { full += rest; body += rest; yield { type: "token", text: rest }; }
    }
    if (guard) {
      // Most of a Roman/English answer came in Urdu script and was dropped: translate it properly instead of
      // leaving the parent a near-empty answer (rare; one extra request).
      if (guard.dropped && guard.latinShown < 120) {
        const tr = await translate(guard.dropped, "ur", lang, { sourceCount: sources.length }).catch(() => null);
        // If the translation fails too, the real answer in Urdu script is far better than an error line (the parent
        // spoke Urdu, and it can be read aloud): show it as the model wrote it. The fixed "didn't come out right"
        // line only when there is nothing to show. (2026-12-11: a parent got only that line after a spoken question.)
        const fallback = guard.dropped.trim() || S.sage.answerIncomplete[lang];
        const add = (body.trim() ? "\n\n" : "") + (tr?.ok && tr.text ? tr.text : fallback);
        if (!(tr?.ok && tr.text)) console.warn(`[assistant] the ${lang} answer came mostly in Urdu script and couldn't be translated (${tr?.why || "translation failed"}): showing it in Urdu script`);
        full += add; body += add;
        yield { type: "token", text: add };
      }
      if (guard.fixes) console.warn(`[assistant] kept the ${lang} answer in its script: ${guard.fixes} character(s) fixed${guard.dropped ? `, ${guard.dropped.length} dropped` : ""}`);
    }
    if (warning) {
      const next = "\n\n" + WARNING_NEXT[warning][lang];
      full += next;
      yield { type: "token", text: next };
    }
    if (doctorMsg) {
      const note = "\n\n" + doctorMsg[lang];
      full += note;
      yield { type: "token", text: note };
    }
    // The small model often ignores "ask for the city", so ask deterministically.
    const askCity = specialists.length > 0 && !city;
    if (askCity) {
      const ask = "\n\n" + ASK_CITY[lang];
      full += ask;
      yield { type: "token", text: ask };
    }
    // 6) The same answer in every other chosen language: translated faithfully and checked before it is shown.
    //    One after another, since one GPU can't run two generations at once.
    const texts: Partial<Record<Lang, string>> = { [lang]: full.trim() };
    for (const l of extraLangs) {
      const tr = await translate(body.trim(), lang, l, { sourceCount: sources.length });
      const text = tr.ok
        ? `${medLine ? MED_SAFETY[l] + "\n\n" : ""}${asked ? ifNowMessage(asked, l) + "\n\n" : ""}${warning ? WARNING_TEXT[warning][l] + "\n\n" : ""}${urgentMsg ? urgentMsg[l] + "\n\n" : ""}${tr.text}${warning ? "\n\n" + WARNING_NEXT[warning][l] : ""}${doctorMsg ? "\n\n" + doctorMsg[l] : ""}${askCity ? "\n\n" + ASK_CITY[l] : ""}`
        : "";
      if (tr.ok) texts[l] = text;
      else console.warn(`[assistant] ${l} translation rejected: ${tr.why}`);
      // why: the check that rejected it ("length looks wrong", ...), so a failure can be diagnosed from outside
      yield { type: "lang_done", lang: l, text, ok: tr.ok, ...(tr.ok ? {} : { why: tr.why }) };
    }
    yield { type: "done", text: full.trim(), texts, tookMs: Date.now() - t0 };
  } catch (e) {
    console.error("[assistant]", e);
    // Even if the LLM is down, emergencies are still handled by rules, in every chosen language.
    const triage = triageRules(message);
    if (triage.level === "emergency" && !emergencySent) for (const l of langs) yield { type: "emergency", lang: l, text: emergencyMessage(triage, l) };
    // A warning sign's fixed text needs no AI either: it stays in the reply (shown first if it wasn't yet).
    const warn = triage.level === "emergency" || isParentCrisis(message) ? null : warningSigns(message).signs[0] ?? null;
    const askedNow = !warn && triage.level !== "emergency" && triage.asked?.length ? triage.asked : null; // tier 3
    const warnText = (l: Lang) => (warn ? WARNING_TEXT[warn][l] + "\n\n" : askedNow ? ifNowMessage(askedNow, l) + "\n\n" : "");
    if ((warn && !warningSent) || askedNow) yield { type: "token", text: warnText(lang) };
    // Every free model used up or overloaded for now (free plan): a fixed, warm "resting" reply, not an error.
    const kind = failureKind(e);
    if (kind === "daily" || kind === "busy") {
      const texts = Object.fromEntries(langs.map((l) => [l, warnText(l) + S.sage.restingAll[l]])) as Partial<Record<Lang, string>>;
      yield { type: "token", text: S.sage.restingAll[lang] };
      for (const l of extraLangs) yield { type: "lang_done", lang: l, text: texts[l]!, ok: true };
      yield { type: "done", text: texts[lang]!, texts, tookMs: Date.now() - t0 };
      return;
    }
    yield { type: "error", message: (e as Error).message };
  }
}

/** Non-streaming helper (used by eval). */
export async function askOnce(input: AssistantInput) {
  let meta: Extract<AssistantEvent, { type: "meta" }> | null = null;
  let emergency = "";
  let text = "";
  let error = "";
  let tookMs = 0;
  for await (const ev of runAssistant(input)) {
    if (ev.type === "meta") meta = ev;
    else if (ev.type === "emergency") emergency = emergency || ev.text; // the first (primary) language
    else if (ev.type === "done") { text = ev.text; tookMs = ev.tookMs; }
    else if (ev.type === "error") error = ev.message;
  }
  return { meta, emergency, text, error, tookMs };
}
