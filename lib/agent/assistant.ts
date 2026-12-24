import { chatJSON, chatStream, failureKind, getProvider } from "@/lib/llm/provider";
import { detectLang, type Lang } from "./lang";
import { triageRules, emergencyMessage, doctorBriefing, feverLine, ifNowMessage, CATEGORY_SPECIALTY, type TriageResult } from "./triage";
import {
  PLANNER_SYSTEM, PLANNER_EXAMPLES, DOSE_NOTE, OFF_TOPIC_NOTE, answerSystem, asksDose, asksOtherFamilies, endingNote, heartEnding, heartNote, isCareLevel,
  otherFamiliesNote, questionNote, situationNote, whereNote, type CareLevel,
} from "./prompts";
import { mayAskBack, smallTalk, yesTo } from "./followup";
import { CleanCitations } from "./citations";
import {
  searchKnowledge, findSpecialists, getChildContext, requestCallback, detectCity,
  SPECIALTY_LABEL, SPECIALTIES, type FacilityCard, type ChildContext,
} from "./tools";
import type { Hit } from "@/lib/rag/retrieve";
import { analyzePhoto, findingsContext, VISION_SIGNS, type VisionFindings, type VisionSign } from "./vision";
import { translate } from "@/lib/i18n/translate";
import { ScriptGuard } from "@/lib/i18n/script";
import { relevantResults } from "@/lib/reports/relevance";
import { aboutHeart, day } from "@/lib/heart-facts";
import { heartWatch } from "@/lib/heart-log";
import { appGuide, isAppQuestion, PAGE_NAME, type AppPage } from "./appHelp";
import { isParentCrisis, parentSupportFollowUp, parentSupportMessage } from "./parentSupport";
import { DangerNeverWaits, DropNextStep, DropReassurance, isAccident, warningLine, warningSigns, WARNING_PROMPT, WARNING_SPECIALTY, WARNING_TEXT, type WarningSign } from "./warnings";
import { ageWords, statedAge, statedAgeMonths } from "./signs";
import { MOMENT_CONTEXT, type MomentId } from "./moments";
import { fmt, fmtDate, type Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";

export interface Plan {
  intent: string;
  search_queries: string[];
  specialty: string | null;
  city: string | null;
  tools: string[];
  urgency: "emergency" | "urgent" | "routine";
  urgency_reason: string;
  /** The planner's reading of this parent (prompts.ts): their full question, what they told us, what they need. */
  question?: string;
  known?: string[];
  need?: string;
  /** Details that would change the advice; Sage may ask for them (followup.ts). */
  missing?: string[];
  /** The planner didn't answer in time: "where do I go" is then read from the parent's own words. */
  failed?: boolean;
  /** How the answer ends: no doctor line, or one, by how much care this really needs (prompts.ts CareLevel). */
  care: CareLevel;
}

/** refs: the organisations an article is based on ("Mayo Clinic", "NHS"), each with its own page and that page's title. */
export interface SourceOut { n: number; title: string; titleUr: string | null; url: string | null; docId: string; refs?: { name: string; url: string; title?: string }[] }

/** "Cleveland Clinic - Hypotonia in Babies" → "Cleveland Clinic"; "AAP 2022 – Health Supervision…" → "AAP". */
const HOST_NAME: Record<string, string> = {
  "pmc.ncbi.nlm.nih.gov": "PubMed Central (NIH)", "pubmed.ncbi.nlm.nih.gov": "PubMed (NIH)", "cdn.who.int": "WHO", "aapos.org": "AAPOS",
  "epi.gov.pk": "EPI Pakistan", "pmhealthprogram.gov.pk": "PM Health Programme", "sciencedirect.com": "ScienceDirect",
};
export function sourceRefs(sources: Hit["sources"]): { name: string; url: string; title?: string }[] {
  const seen = new Set<string>();
  const out: { name: string; url: string; title?: string }[] = [];
  for (const s of sources) {
    let name = s.title.split(/\s+[–—-]\s+|:\s+/)[0].replace(/\s+(19|20)\d\d$/, "").trim();
    if (!name || name.length > 45 || name.startsWith("http")) { try { name = new URL(s.url).hostname.replace(/^www\./, ""); name = HOST_NAME[name] ?? name; } catch { continue; } }
    if (seen.has(name)) continue;
    seen.add(name);
    // What the page itself is called ("Hypotonia in Babies"), so a reader knows what they will open
    const title = s.title.replace(/^.*?(?:\s+[–—-]\s+|:\s+)/, "").trim();
    out.push({ name, url: s.url, ...(title && title !== name && !title.startsWith("http") ? { title } : {}) });
  }
  return out;
}

/** What the UI shows about an attached photo. signCodes let the screen label the signs in every chosen language. */
export interface PhotoOut { analysed: boolean; description: string; signs: string[]; signCodes: VisionSign[]; quality: "good" | "poor"; level: "emergency" | "urgent" | "none"; isChildPhoto: boolean }

/**
 * Streamed to the chat screen as NDJSON.
 *  - token: the answer in the first chosen language, as it is written.
 *  - lang_done: each further language, whole and checked (lib/i18n/translate.ts). ok:false means "translation unavailable".
 *  - emergency: one fixed, rules-only message per chosen language (never AI text).
 */
export type AssistantEvent =
  | { type: "meta"; lang: Lang; langs: Lang[]; triage: TriageResult & { llmUrgency?: string }; warning?: WarningSign | null; plan: Plan; specialists: FacilityCard[]; specialty: string | null; specialtyLabel: Msg | null; sources: SourceOut[]; checklist: ChildContext["overdue"] | null; callbackId?: string; photo?: PhotoOut | null; reports?: { count: number; childId: string; childName: string | null } | null; heart?: { childId: string; childName: string | null } | null; appHelp?: boolean; parentSupport?: boolean; question?: string; questionWhy?: string; asksWhere?: boolean }
  | { type: "emergency"; text: string; lang: Lang }
  | { type: "token"; text: string }
  | { type: "lang_done"; lang: Lang; text: string; ok: boolean; why?: string }
  /** cited: the source numbers the answer used (a spoken answer has none in its text). */
  | { type: "done"; text: string; texts: Partial<Record<Lang, string>>; tookMs: number; cited?: number[] }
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
  /** The language of the app's screens, when the answer is in another one: buttons are named as this parent sees them. */
  screenLang?: Lang | null;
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

// Parent asks where to go. The planner adds hospital cards to ordinary questions too (months of constipation), so its
// "find_specialists" counts only with these words, or with its find_doctor / appointment intent.
const ASKS_WHERE = /\b(where|which|who|nearest|near ?by|near me|find|recommend|suggest)\b[\s\S]{0,60}\b(doctors?|hospitals?|clinics?|specialists?|surgeons?|therapists?|cardiologists?|cent(re|er)s?|tests?|scans?|echo|labs?)\b|\b(kahan|kahaan|kidhar|konsa|kaunsa|kon ?sa|kaun ?sa|kis (doctor|hospital|ke paas|ko dikha))|کہاں|کدھر|کون سا|کونسا|کون سے|کس (ڈاکٹر|ہسپتال|کے پاس|کو دکھا)/i;

// …and in these words the cards don't wait for the planner's agreement: "Who is the best paediatric cardiologist in Multan?"
// came back with no specialty and no hospital, though the directory has one (QA report, 2026-12-23). A test alone ("which
// tests does he need?") is not a place to go.
const DOCTOR_WORD = "(?:doctors?|dr|hospitals?|clinics?|specialists?|surgeons?|therapists?|cardiologists?|p(?:a)?ediatricians?|neurologists?|endocrinologists?|dentists?|audiologists?|physiotherapists?|ent|daktar|haspatal)";
const ASKS_DOCTOR = [
  new RegExp(`\\b(?:where|which|who|nearest|near ?by|near me|recommend|suggest|best|good|acha|achha|behtareen|konsa|kaunsa|kahan|kidhar)\\b[^.!?\\n]{0,40}\\b${DOCTOR_WORD}\\b`, "i"),
  new RegExp(`\\bfind\\s+(?:me\\s+)?(?:a|an|the|any|some|good)\\s+(?:\\w+\\s+){0,2}${DOCTOR_WORD}\\b`, "i"),
  new RegExp(`\\b${DOCTOR_WORD}\\b[^.!?\\n]{0,40}\\b(?:near me|phone|number|contact|address|kahan|kidhar|batayein|bata dein)\\b`, "i"),
  /(?:کون سا|کونسا|کون سے|کہاں|بہترین|اچھا|اچھے)[^۔!؟\n]{0,40}(?:ڈاکٹر|ہسپتال|کلینک|اسپیشلسٹ|ماہر)|(?:ڈاکٹر|ہسپتال|کلینک|اسپیشلسٹ|ماہر)[^۔!؟\n]{0,40}(?:کا نمبر|کہاں|بتائیں|پتہ)/,
];
const DOCTOR_AND_CITY = new RegExp(`\\b${DOCTOR_WORD}\\b|ڈاکٹر|ہسپتال|کلینک`, "i"); // typed like a search: "cardiologist in Multan"
export const asksForDoctor = (t: string) => ASKS_DOCTOR.some((re) => re.test(t)) || (t.length <= 45 && DOCTOR_AND_CITY.test(t) && !!detectCity(t));

/** Thinking level for Sage's answer on Gemini (undefined elsewhere): GEMINI_ANSWER_EFFORT, or "low". */
const ANSWER_EFFORT = () => (getProvider() === "gemini" ? process.env.GEMINI_ANSWER_EFFORT?.trim() || "low" : undefined);

function defaultPlan(msg: string): Plan {
  return { intent: "medical", search_queries: [msg], specialty: null, city: null, tools: [], urgency: "routine", urgency_reason: "", care: "watch" };
}

// Which specialist a "where do I go" question names, for when the planner is down or leaves it out (2026-12-23: "hearing
// test in Karachi" while Gemini was overloaded got no hospital cards). Otherwise a child doctor.
const NAMED: [RegExp, (typeof SPECIALTIES)[number]][] = [
  [/\b(heart|cardi\w*|echo|dil)\b|دل|ایکو/i, "pediatric_cardiology"],
  [/\b(hearing|ears?|ent|kaan|sun(?:ne|ta|ti|nay|ai))\b|سماعت|کان|سنن|سنائی/i, "ent"],
  [/\b(thyroid|hormones?|diabetes|sugar)\b|تھائ|ہارمون/i, "endocrinology"],
  [/\b(eyes?|vision|aankh\w*|ankh\w*|nazar)\b|آنکھ|نظر/i, "ophthalmology"],
  [/\b(speech|talk\w*|bol\w*)\b|بول|اسپیچ/i, "speech_therapy"],
  [/\b(physio\w*|walk\w*|chal(?:na|ta|ti))\b|فزیو|چلن/i, "physiotherapy"],
  [/\b(karyotype|genetic\w*|chromosom\w*)\b|جینیات|کروموسوم/i, "genetics"],
];

/** The older urgency field (stored, used for call-backs) follows the care level. */
const URGENCY: Record<CareLevel, Plan["urgency"]> = { none: "routine", watch: "routine", visit: "routine", today: "urgent", now: "emergency" };
const strings = (x: unknown, max: number, len = 200) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string" && !!v.trim()).map((v) => v.trim().slice(0, len)).slice(0, max) : []);

function sanitizePlan(p: (Partial<Plan> & { care_level?: unknown; care_reason?: unknown }) | null, msg: string): Plan {
  const base = defaultPlan(msg);
  const named = NAMED.find(([re]) => re.test(msg))?.[1] ?? null;
  if (!p || typeof p !== "object") return { ...base, specialty: named, failed: true };
  const tools = Array.isArray(p.tools) ? p.tools.filter((t) => typeof t === "string").slice(0, 4) : [];
  const qs = strings(p.search_queries, 4);
  const spec = typeof p.specialty === "string" && (SPECIALTIES as readonly string[]).includes(p.specialty) ? p.specialty : null;
  const care: CareLevel = isCareLevel(p.care_level) ? p.care_level : base.care;
  return {
    intent: typeof p.intent === "string" ? p.intent : base.intent,
    search_queries: qs.length ? qs : base.search_queries,
    specialty: spec ?? (p.intent === "find_doctor" || p.intent === "appointment" || asksForDoctor(msg) ? named : null),
    city: typeof p.city === "string" && p.city && p.city !== "null" ? p.city : null,
    tools,
    urgency: URGENCY[care],
    urgency_reason: typeof p.care_reason === "string" ? p.care_reason.slice(0, 200) : "",
    question: typeof p.question === "string" ? p.question.trim().slice(0, 500) : "",
    known: strings(p.known, 8),
    need: typeof p.need === "string" ? p.need.trim().slice(0, 200) : "",
    missing: strings(p.missing, 2),
    care,
  };
}

/**
 * The child's saved results that are outside the lab's range, and an open concern of the heart watch, go to the planner as
 * background, so a question like "he is always sleepy" can also search the knowledge base for the thyroid, when the
 * thyroid test was high. Only the answer step quotes them to the parent.
 */
async function plan(message: string, history: AssistantInput["history"], child: ChildContext | null = null): Promise<Plan> {
  // The end of Sage's last answers matters (a question she asked): keep both ends of a long one.
  const short = (t: string) => (t.length > 700 ? `${t.slice(0, 350)} … ${t.slice(-300)}` : t);
  const recent = (history || []).slice(-6).map((h) => `${h.role === "user" ? "Parent" : "Sage"}: ${short(h.content)}`).join("\n");
  const profile = child ? `Child's profile: ${child.name || "the child"}, ${child.ageText}, ${child.sex}, known conditions: ${child.conditions.join(", ") || "none recorded"}.\n\n` : "";
  const flagged = [child?.reports?.flagged.length ? `the child's saved test reports show ${child.reports.flagged.join("; ")}` : "", child?.heart?.flagged ?? ""].filter(Boolean);
  const background = flagged.length ? `\n\n(Background, use only if it relates to the message: ${flagged.join(". Also ")}.)` : "";
  const msgs = [
    { role: "system" as const, content: PLANNER_SYSTEM },
    ...PLANNER_EXAMPLES.flatMap((e) => [
      { role: "user" as const, content: e.user },
      { role: "assistant" as const, content: JSON.stringify(e.plan) },
    ]),
    { role: "user" as const, content: profile + (recent ? `Earlier conversation:\n${recent}\n\nLatest message: ` : "") + message + background },
  ];
  // The plan makes the answer better, but a parent shouldn't wait for a busy model: 12 s per model, 20 s in all, then
  // the answer goes on without it.
  const asked = chatJSON<Partial<Plan>>(msgs, { maxTokens: 600, light: true, timeoutMs: 12000 });
  const p = getProvider() === "ollama" ? await asked : await Promise.race([asked, new Promise<null>((r) => setTimeout(() => r(null), 20000))]);
  return sanitizePlan(p, message);
}

function buildContext(hits: Hit[], lang: Lang, child: ChildContext | null, specialists: FacilityCard[], specLabel: { en: string; ur: string } | null, includeAppointment: boolean, includeChecklist: boolean, city: string | null, relatedReports: string[] = [], heart = "") {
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
    if (heart) parts.push(heart);
  }
  hits.forEach((h, i) => {
    let text = h.text;
    // For English replies, drop Urdu-only text to save context; for Urdu keep it (helps fluent Urdu).
    if (lang === "en") text = text.replace(/A \(Urdu\):[\s\S]*$/, "").replace(/Q \(Urdu\):.*\n/, "");
    // The FAQ answers each end with "Your next step: ask your child's doctor…": the model copied that ending into every
    // answer. How an answer ends is decided per question (endingNote), so those lines are left out here.
    if (h.category === "faq") text = text.replace(/\s*(Your next step|Next step)\s*:[^\n]*/gi, "").replace(/\s*(آپ کا )?اگلا قدم\s*:[^\n]*/g, "");
    const size = getProvider() === "ollama" ? (lang === "en" ? 1100 : 1400) : 2600; // the local model's window is small
    parts.push(`[${i + 1}] ${h.title}${h.section && h.section !== "FAQ" ? " — " + h.section : ""}\n${text.slice(0, size)}`);
  });
  if (specialists.length) {
    // With a real match ("heart", Multan), only the matches are described: the next best place in town has other departments
    // (rehabilitation), and Sage suggested one for a heart problem. The cards still show it.
    const places = specialists.some((s) => s.exact) ? specialists.filter((s) => s.exact) : specialists;
    parts.push(
      `RECOMMENDED SPECIALIST: ${specLabel ? `${specLabel.en} (${specLabel.ur})` : ""}\nHOSPITALS FROM OUR VERIFIED DIRECTORY (shown to the parent as cards under your answer; name 1-2 of them only if the parent asked where to go). Only the departments listed are verified — do NOT claim a hospital offers a specific test (e.g. sleep study) unless the CONTEXT says so; tell the parent to ask the hospital:\n` +
      places.map((s) => `- ${s.name}, ${s.city}${s.phone ? `, phone ${s.phone}` : ""}${s.appointmentInfo ? `. Appointment: ${s.appointmentInfo}` : ""}`).join("\n")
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
  let warningSent = false; // a sign's fixed closing line (lib/agent/warnings.ts, triage.ts) is already in the answer
  let knownAge: number | null = null; // in months: the registered child's, or said earlier in this chat
  let heartMsg: Msg | null = null, heartSent = false; // the heart watch's fixed line (step 2b), and whether it's in the answer
  try {
    const child = input.childId ? await getChildContext(input.childId, { withReports: !!input.withReports }) : null;

    // 1) Rules-first triage (deterministic): the child's danger signs, and a parent in crisis (fixed support text).
    //    A plain "yes" to Sage's own question ("any blue tint around his lips?") is read with that question.
    const said = [message, yesTo(input.history, message)].filter(Boolean).join(". ");
    const triage: TriageResult & { llmUrgency?: string } = triageRules(said, child?.ageMonths ?? null);
    const parentCrisis = isParentCrisis(message);
    // 1a) A sign that needs a doctor today, not an emergency on its own (lib/agent/warnings.ts, e.g. shivering): the
    //     answer opens with its fixed text (when to go now, see a doctor today), and the urgency is "urgent".
    const warning: WarningSign | null = triage.level === "none" && !parentCrisis ? warningSigns(said).signs[0] ?? null : null;
    if (warning) { triage.level = "urgent"; triage.source = "rules"; triage.matched = warningSigns(said).matched; }
    // 1a') A question ABOUT danger signs ("what do infantile spasms look like?"): a normal, helpful answer that opens
    //      with the fixed "if this is happening right now, go now or call 1122" line (triage.ts, tier 3).
    const asked = !warning && !parentCrisis && triage.level === "none" && triage.asked?.length ? triage.asked : null;
    // 1a'') A fever, and nobody has said how old the child is: the answer closes with the fixed line about babies under
    //       3 months (triage.ts feverLine), once in a chat.
    knownAge = child?.ageMonths ?? statedAgeMonths((input.history ?? []).filter((h) => h.role === "user").map((h) => h.content).join(". "));
    const fever = (l: Lang) => {
      const line = warning || asked || parentCrisis || triage.level !== "none" ? "" : feverLine(said, knownAge, l);
      return line && input.history?.some((h) => h.role === "assistant" && h.content.includes(line)) ? "" : line;
    };

    // 2) Planner (LLM) — skipped for greetings and for rule-detected emergencies
    //    (an emergency must never wait for, or depend on, the model).
    const talk = input.image ? null : smallTalk(message, input.history);
    let isGreeting = !!talk;
    const isRuleEmergency = triage.level === "emergency";
    // 1a'') A small burn or a bump on the head: the checked first aid is the answer, at once and word for word, like an
    //       emergency (minutes matter, and a parent shouldn't wait for the AI to hear "cool running water"). Asked more
    //       about it afterwards, or with a photo, Sage answers as usual with that text as her guide.
    const given = (w: WarningSign) => (input.history ?? []).some((h) => h.role === "assistant" && (["en", "roman", "ur"] as const).some((l) => h.content.includes(WARNING_TEXT[w][l].slice(0, 60))));
    const firstAid = isAccident(warning) && !input.image && !given(warning) ? warning : null;

    // 1b) An Urdu family typed Roman Urdu ("bachay ko bukhar hai"): it becomes Urdu script before anything else reads
    //     it, the parent's bubble shows that version, and the answer is in Urdu (user, 2026-12-11). Never for a
    //     rule emergency or a parent in crisis (those answers are fixed and instant: no model may delay them); the
    //     danger-sign rules above already ran on exactly what was typed. If the conversion fails, the typed text is
    //     used (the answer is still in Urdu).
    let converted = false;
    let convertWhy: string | undefined; // why the conversion was rejected (in meta, for diagnosis)
    if (lang === "ur" && !isRuleEmergency && !parentCrisis && !firstAid && detectLang(typed) === "roman") {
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
      ? { intent: "parent_support", search_queries: [], specialty: null, city: null, tools: [], urgency: "emergency", urgency_reason: "parent in crisis (rules)", care: "none" }
      : firstAid
      ? { intent: "medical", search_queries: [], specialty: WARNING_SPECIALTY[firstAid], city: null, tools: ["find_specialists"], urgency: "urgent", urgency_reason: triage.matched.join(", "), care: "today" }
      : isGreeting
      ? { intent: "greeting", search_queries: [], specialty: null, city: null, tools: [], urgency: "routine", urgency_reason: "", care: "none" }
      : appHelp
        ? { intent: "app_help", search_queries: [], specialty: null, city: null, tools: [], urgency: "routine", urgency_reason: "", care: "none" }
        : isRuleEmergency
        ? { intent: "medical", search_queries: [message, ...triage.matched], specialty: null, city: null, tools: ["find_specialists"], urgency: "emergency", urgency_reason: triage.matched.join(", "), care: "now" }
        : await plan(findings?.description ? `${message}\n(Photo shows: ${findings.description})` : message, input.history, child);

    // A thank-you in other words, or something Bloom 21 isn't for ("write me a cover letter"): no search, no sources, a short
    // kind reply. Only when no rule saw a sign and the planner saw no need for care.
    const calmTurn = triage.level === "none" && !asked && !warning && !input.image && !appHelp && p.care === "none";
    if (calmTurn && p.intent === "greeting" && message.length < 80) isGreeting = true;
    const offTopic = calmTurn && !isGreeting && p.intent === "off_topic";
    const otherFamilies = calmTurn && !isGreeting && asksOtherFamilies(message);
    const chat = isGreeting || offTopic || otherFamilies; // answered without the library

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

    // 2b) The heart watch (lib/heart-facts.ts). When the question has to do with it, the answer puts what the films and the
    //     parent's ticks show together with what the parent says now. When it asked for a doctor and nobody has marked that
    //     one has seen the child, the answer also carries a fixed line about that (rules, never the model): once in a chat,
    //     for a week under any question, then only under one about the heart.
    const watch = child?.heart && !chat && !appHelp && !parentCrisis && !firstAid && triage.level !== "emergency" ? child.heart : null;
    // (Only the parent's own words decide: the planner's wording brings in the heart condition from the child's profile.)
    const aboutWatch = !!watch && [said, message].some((t) => aboutHeart(t, !!watch.flagged));
    const sageSaid = (input.history ?? []).filter((h) => h.role === "assistant").map((h) => h.content);
    // Under a sign's own closing line (1a, 1a') only "hospital at once" is said as well.
    const due = watch?.due && (aboutWatch || watch.due.recent) && (watch.due.level === "emergency" || (!warning && !asked)) ? watch.due : null;
    const dueMsg = due && child ? fmt(due.level === "emergency" ? S.heart.sageNow : S.heart.sageToday, { date: fmtDate(due.at, ["roman", "ur"], { day: "numeric", month: "long" }), name: child.name || S.heart.yourChild }) : null;
    const dueSaid = !!dueMsg && (["en", "roman", "ur"] as const).some((l) => sageSaid.some((t) => t.includes(dueMsg[l])));
    heartMsg = dueSaid ? null : dueMsg;
    // It asked for a doctor, and this chat hasn't sent them to one yet.
    const seeDoctor = aboutWatch && watch!.doctor && !(dueMsg ? dueSaid : sageSaid.some((t) => /\bdoctors?\b|ڈاکٹر/i.test(t)));

    // How the answer ends. The rules can only raise it: a warning sign, a photo that shows one, or an open concern of the
    // heart watch needs a doctor today.
    const care: CareLevel = p.care !== "now" && (warning || triage.level === "urgent" || seeDoctor) ? "today" : p.care;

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
    // Otherwise hospital cards come only when the parent asks where to go, or when the child should be seen today and
    // we know the city (owner, 2026-12-23: cards and "which city do you live in?" came under almost every answer).
    const seenToday = care === "today" || care === "now";
    const asksWhere = !chat && !appHelp && (["find_doctor", "appointment"].includes(p.intent) || asksForDoctor(message) || ((p.failed || p.tools.includes("find_specialists")) && ASKS_WHERE.test(message)));
    if (seeDoctor && !triage.categories.length && !warning && !(asksWhere && specialty)) specialty = watch!.specialty;
    const wantSpecialists = triage.level === "emergency" ? !!city : asksWhere || (seenToday && !!city);
    const wantAppointment = !chat && (p.tools.includes("appointment_guide") || p.intent === "appointment");
    const wantChecklist = !chat && p.tools.includes("care_checklist");

    // Saved results that relate to this worry (fixed links, lib/reports/relevance.ts): their topic is also searched,
    // so Sage can explain the link from a cited source.
    const related = child?.reports && !chat && !appHelp && !parentCrisis && !firstAid ? relevantResults(message, child.reports.items) : null;
    // An emergency's reply is fixed text too: it doesn't wait for a search it won't use.
    const queries = chat || appHelp || parentCrisis || firstAid || triage.level === "emergency" ? [] : [...p.search_queries, message, ...(p.question && p.question !== message ? [p.question] : []), ...(related?.searches ?? []), ...(aboutWatch ? watch!.searches : [])]; // app questions: the app guide only
    const [hits, specialists] = await Promise.all([
      queries.length ? searchKnowledge(queries, getProvider() === "ollama" ? 5 : 7) : Promise.resolve([] as Hit[]),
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
    const sources: SourceOut[] = hits.map((h, i) => ({ n: i + 1, title: h.title, titleUr: h.titleUr, url: h.sources[0]?.url || null, docId: h.docId, refs: sourceRefs(h.sources) }));

    yield { type: "meta", lang, langs, triage, warning, plan: p, specialists, specialty: specialty || null, specialtyLabel: specLabel, sources, checklist: wantChecklist && child ? child.overdue : null, callbackId, photo, appHelp, parentSupport: parentCrisis,
      // The question in Urdu script, when Roman Urdu was converted (the parent's bubble then shows it)
      question: converted ? message : undefined,
      ...(convertWhy ? { questionWhy: convertWhy } : {}),
      // They asked where to go: the screen offers the Doctors tab, also when the directory has no match.
      ...(asksWhere ? { asksWhere } : {}),
      // The "Sage also looked at the reports" link appears only when a saved result relates to this question (or is urgent).
      reports: child?.reports && (related?.lines.length || child.reports.alerts.length) ? { count: child.reports.count, childId: child.id, childName: child.name } : null,
      // Likewise the link to the heart watch, where a parent can mark that a doctor has seen the child.
      heart: child && (aboutWatch || heartMsg) ? { childId: child.id, childName: child.name } : null };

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
      const told = { said: typed, ageMonths: child?.ageMonths };
      const brief = doctorBriefing(triage, lang, told);
      yield { type: "token", text: brief };
      const texts: Partial<Record<Lang, string>> = { [lang]: brief };
      for (const l of extraLangs) {
        texts[l] = doctorBriefing(triage, l, told);
        yield { type: "lang_done", lang: l, text: texts[l]!, ok: true };
      }
      yield { type: "done", text: brief, texts, tookMs: Date.now() - t0 };
      return;
    }

    // 4b) Fixed text, in every chosen language, at once: first aid for a small burn or a bump on the head (1a''), or a warm
    //     line back to a "hi" or a "thank you" (which took the AI 9 seconds, and isn't counted as a question).
    const fixed: Msg | null = firstAid ? WARNING_TEXT[firstAid] : talk && !parentCrisis
      ? { hello: S.sage.helloBack, salam: S.sage.salamBack, thanks: S.sage.thanksBack, ok: S.sage.okBack, bye: S.sage.byeBack }[talk] : null;
    if (fixed) {
      const texts = Object.fromEntries(langs.map((l) => [l, fixed[l]])) as Partial<Record<Lang, string>>;
      warningSent = true;
      yield { type: "token", text: texts[lang]! };
      for (const l of extraLangs) yield { type: "lang_done", lang: l, text: texts[l]!, ok: true };
      yield { type: "done", text: texts[lang]!, texts, tookMs: Date.now() - t0 };
      return;
    }

    // 5) Grounded answer (streamed).
    const screen = input.screenLang ?? lang;
    const heartText = aboutWatch ? heartNote(watch!.lines, { name: child?.name || "the child", title: S.heart.title[lang], today: day(new Date(), true), button: `"${S.heart.doctorPage[screen]}"`, tab: `"${S.child.segBreathing[screen]}"`, concern: !!watch!.flagged }) : "";
    let context = buildContext(hits, lang, child, specialists, specLabel, wantAppointment, wantChecklist, city, related?.lines ?? [], heartText);
    if (input.image) {
      context = (findings
        ? findingsContext(findings)
        : "PHOTO: the parent attached a photo but it could not be analysed. Say so kindly, answer from their words, and suggest describing what they see.") + "\n\n" + context;
    }
    if (appHelp && input.page) {
      // In the screen's language, so each button is named exactly as this parent sees it.
      context = `APP GUIDE (how Bloom 21 works; every button is written as it appears on screen):\n${appGuide(input.page, screen, heartWatch() !== "off")}` + (context ? `\n\n${context}` : "");
    } else if (input.page) {
      context = `The parent is using the Bloom 21 app's ${PAGE_NAME[input.page]} screen.` + (context ? `\n\n${context}` : "");
    }
    if (input.moment && !appHelp) context = `PARENT'S MOMENT: ${MOMENT_CONTEXT[input.moment]}` + (context ? `\n\n${context}` : "");
    const age = statedAge(message) ?? (statedAge(typed) || (input.history ?? []).filter((h) => h.role === "user").map((h) => statedAge(h.content)).filter(Boolean).pop() || null);
    const situation = situationNote(p, age ? ageWords(age, "en") : null);
    if (chat) context = ""; // nothing to look up, and nothing to cite
    else if (situation && !appHelp) context = situation + (context ? `\n\n${context}` : "");
    if (warning) context = `CHECKED GUIDANCE for exactly this sign (medical rules; they win over the numbered articles; it has no number, so don't cite it):\n${WARNING_TEXT[warning].en}\n\n${context}`;
    // One question back, only when it would change the advice, and not when Sage has just asked one (followup.ts). A fixed
    // closing line, or the question about the city, leaves no room for another.
    const askCity = specialists.length > 0 && !city;
    const canAsk = mayAskBack(input.history, p.known?.length) && !warning && !asked && !askCity && care !== "now";
    const sys = answerSystem(lang, !!input.voice);
    const extra = isGreeting
      ? "\n\nThe parent is just greeting or thanking you. Reply warmly in 1-2 sentences and invite them to ask anything about their child."
      : offTopic
        ? `\n\n${OFF_TOPIC_NOTE}`
      : otherFamilies
        ? `\n\n${otherFamiliesNote(S.common.tabCommunity[screen])}`
      : appHelp && input.page
        ? `\n\nThe parent opened you from the Bloom 21 app's "${PAGE_NAME[input.page]}" screen and is asking how to use the app. Answer ONLY from the APP GUIDE in the CONTEXT, in 2-5 short numbered steps. Name each button exactly as the guide writes it, and say where on the screen it is. Do not invent buttons, screens or features that are not in the guide; if the guide does not cover the question, say so and suggest asking in the full Sage section. No medical advice, no warning signs, no [n] citations.`
        : "\n\n" + [
          warning
            ? `ENDING: ${WARNING_PROMPT[warning]} End with the last useful home step.`
            : asked
              ? "ENDING: the parent is asking ABOUT warning signs, not saying they are happening now. The app itself adds a fixed line after your words that says when to go to the hospital or call 1122: don't write one. Answer the question concretely: what the signs look like, how they differ from harmless things that look similar (only if the CONTEXT says so), how common they are and why they matter in Down syndrome, and what the parent can do or record."
              : aboutWatch && heartMsg
                ? heartEnding(due!.level, day(due!.at))
                : endingNote(care, (seeDoctor && watch!.flagged) || p.urgency_reason, specLabel?.en ?? null),
          heartMsg && (!aboutWatch || warning || asked) ? "The app itself also adds a fixed line about the heart watch, which asked for a doctor. Don't mention that yourself." : "",
          aboutWatch && dueSaid ? "The app has already told them in this chat that the heart watch asked for a doctor: don't say it again, unless what they tell you now is worse." : "",
          fever(lang) ? "The app itself adds a fixed line after your words: under 3 months, any fever of 38°C or more means the hospital now. Don't write that yourself." : "",
          asksWhere ? whereNote(specialists.length > 0, specLabel?.en ?? null, city) : "",
          asksDose(message) || asksDose(typed) ? DOSE_NOTE : "",
          questionNote(p.missing ?? [], canAsk),
          input.history?.length ? "This continues an earlier conversation: build on it, and don't repeat steps you already gave." : "",
          hits.length === 0 ? "No article on this was found: Bloom 21's library doesn't cover it yet. Say so kindly and plainly, and give no medical facts of your own." : "",
        ].filter(Boolean).join("\n");

    const roomy = getProvider() !== "ollama";
    const history = (input.history || []).slice(roomy ? -6 : -4).map((h) => ({ role: h.role, content: h.content.slice(0, roomy ? 1800 : 600) }));
    // The question's script differs from the answer's language (a spoken Urdu question for a family reading Roman
    // Urdu or English, or the other way round): the free Gemini model then tends to answer in the question's script,
    // whatever the system prompt says, and the parent saw "part of this answer didn't come out right" (2026-12-11).
    // A one-line reminder next to the question itself is followed far more reliably.
    const urduScriptQ = /[؀-ۿ]/.test(message);
    // Roman Urdu always needs it: half the steps came out as English sentences (2026-12-23).
    const scriptNote = lang === "roman"
      ? "\n\n(Write your whole answer in Roman Urdu: Urdu words in English letters a-z, like the question. Every step and every bold title too: no English sentences, no Urdu script.)"
      : lang === "en" && urduScriptQ
      ? "\n\n(Write your whole answer in English. Do not use Urdu script.)"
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
    // The heart watch said "hospital at once" and nobody has marked that a doctor has seen the child: that opens the answer,
    // too. "A doctor the same day" closes it (closing, below).
    const heartFirst: Msg | null = due?.level === "emergency" ? heartMsg : null;
    const heartLast: Msg | null = heartFirst ? null : heartMsg;
    if (heartFirst) {
      const line = heartFirst[lang] + "\n\n";
      full += line;
      heartSent = true;
      yield { type: "token", text: line };
    }
    let body = ""; // only the model's words: the fixed lines are never machine-translated
    // Each piece is kept in the answer's own script (lib/i18n/script.ts): the free Gemini model sometimes writes
    // "lậtayen" or "sلاتay" in Roman Urdu. SCRIPT_GUARD=off shows the model's raw text (the eval's before/after).
    const guard = process.env.SCRIPT_GUARD !== "off" ? new ScriptGuard(lang) : null;
    const dropNext = warning || heartMsg ? new DropNextStep() : null; // the ending is fixed (added below)
    const calm = warning || aboutWatch ? new DropReassurance(aboutWatch) : null; // and never "this is normal" about it
    // Gemini gets a little time to think before Sage's answer (ANSWER_EFFORT): with none ("minimal") it falls back to
    // general advice. The planner and translations stay on the quick setting.
    const cites = new CleanCitations(sources.length, !!input.voice); // only real source numbers in brackets
    const urgentNow = new DangerNeverWaits(); // "blue lips… the same day" → "at once"
    // A hello or a short "I can't help with that" needs no thinking time.
    for await (const raw of chatStream(msgs, { maxTokens: roomy ? 1400 : 800, temperature: 0.4, effort: chat ? undefined : ANSWER_EFFORT() })) {
      const guarded = guard ? guard.push(raw) : raw;
      const stepped = dropNext ? dropNext.push(guarded) : guarded;
      const tok = cites.push(urgentNow.push(calm ? calm.push(stepped) : stepped));
      if (!tok) continue; // Urdu text held back until the guard sees where it ends
      full += tok;
      body += tok;
      yield { type: "token", text: tok };
      // Stop a model that gets stuck repeating one word, instead of streaming hundreds of copies.
      // (Spaces, not \b, around the word: \b only knows ASCII letters, and Urdu loops must be caught too.)
      if (/(?:^|\s)([\p{L}\p{N}']+)(?:\s+\1){5}\s*$/u.test(body.slice(-300))) break;
    }
    {
      const held = guard ? guard.flush() : "";
      const stepped = dropNext ? dropNext.push(held) + dropNext.flush() : held;
      const rest = cites.push(urgentNow.push(calm ? calm.push(stepped) + calm.flush() : stepped) + urgentNow.flush()) + cites.flush();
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
    // The one closing line for a sign that needs a doctor today, for a question about danger signs, or for a heart watch that
    // asked for a doctor: fixed text with the exact signs and numbers, never the model's.
    const months = child?.ageMonths ?? null;
    const closing = (l: Lang) => [warning ? warningLine(warning, l, statedAgeMonths(message) ?? months) : asked ? ifNowMessage(asked, l) : fever(l), heartLast?.[l]].filter(Boolean).join("\n\n");
    if (closing(lang)) {
      const line = "\n\n" + closing(lang);
      full += line;
      warningSent = heartSent = true;
      yield { type: "token", text: line };
    }
    if (doctorMsg) {
      const note = "\n\n" + doctorMsg[lang];
      full += note;
      yield { type: "token", text: note };
    }
    // The small model often ignores "ask for the city", so ask deterministically (askCity, above).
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
        ? `${medLine ? MED_SAFETY[l] + "\n\n" : ""}${urgentMsg ? urgentMsg[l] + "\n\n" : ""}${heartFirst ? heartFirst[l] + "\n\n" : ""}${tr.text}${closing(l) ? "\n\n" + closing(l) : ""}${doctorMsg ? "\n\n" + doctorMsg[l] : ""}${askCity ? "\n\n" + ASK_CITY[l] : ""}`
        : "";
      if (tr.ok) texts[l] = text;
      else console.warn(`[assistant] ${l} translation rejected: ${tr.why}`);
      // why: the check that rejected it ("length looks wrong", ...), so a failure can be diagnosed from outside
      yield { type: "lang_done", lang: l, text, ok: tr.ok, ...(tr.ok ? {} : { why: tr.why }) };
    }
    yield { type: "done", text: full.trim(), texts, tookMs: Date.now() - t0, cited: [...cites.used].sort((a, b) => a - b) };
  } catch (e) {
    console.error("[assistant]", e);
    // Even if the LLM is down, emergencies are still handled by rules, in every chosen language.
    const triage = triageRules(message);
    if (triage.level === "emergency" && !emergencySent) for (const l of langs) yield { type: "emergency", lang: l, text: emergencyMessage(triage, l) };
    // A warning sign's fixed text needs no AI either: it stays in the reply (shown first if it wasn't yet).
    const warn = triage.level === "emergency" || isParentCrisis(message) ? null : warningSigns(message).signs[0] ?? null;
    const askedNow = !warn && triage.level !== "emergency" && triage.asked?.length ? triage.asked : null; // tier 3
    const feverNow = (l: Lang) => (triage.level === "none" ? feverLine(message, knownAge, l) : "");
    // The heart watch's line needs no AI either (it was worked out before the answer began).
    const paragraphs = (xs: (string | undefined)[]) => xs.filter(Boolean).map((x) => x + "\n\n").join("");
    const signText = (l: Lang) => (warn ? WARNING_TEXT[warn][l] : askedNow ? ifNowMessage(askedNow, l) : feverNow(l));
    const warnText = (l: Lang) => paragraphs([signText(l), heartMsg?.[l]]);
    const unsent = paragraphs([warningSent ? "" : signText(lang), heartSent ? "" : heartMsg?.[lang]]);
    if (unsent) yield { type: "token", text: unsent };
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
