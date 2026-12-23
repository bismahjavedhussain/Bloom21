import { FEVER_LINES } from "./triage";

/**
 * When Sage may ask the parent a question back (owner, 2026-12-23: ask when something important is missing, but not so
 * often that it frustrates). The planner says what is missing (prompts.ts "missing"); this keeps it rare, by rule:
 *   - never when the parent already gave 3 or more useful details (the planner's "known"): that is enough to help, and
 *     the planner asks for more anyway (2026-12-23: "4 years old, snores, mouth open, doctor in 2 months" → "any pauses?");
 *   - never right after an answer that ended with a question (the parent just answered one);
 *   - never when two of the last three answers asked something.
 */
export const ENOUGH_DETAILS = 3;
const QUESTION = /[?؟]/;

/** The end of what Sage herself said: the fixed line about a baby's fever (triage.ts) may stand after her question. */
const lastWords = (answer: string) => {
  const line = FEVER_LINES.find((l) => answer.trimEnd().endsWith(l));
  return (line ? answer.trimEnd().slice(0, -line.length) : answer).trim().split(/\n+/).slice(-1)[0] ?? "";
};

/** Did this answer end by asking the parent something? (Only its end: a step may quote a question to ask the doctor.) */
export const endsWithQuestion = (answer: string) => QUESTION.test(lastWords(answer));

const lastAnswer = (history?: { role: "user" | "assistant"; content: string }[]) => (history ?? []).filter((h) => h.role === "assistant").slice(-1)[0]?.content ?? "";

// ---- A greeting, thanks or "ok" ----
// Every word must belong to one (QA report, 2026-12-23). The old check read only the start, so "his nose is blocked" began
// with "hi" and got a hello instead of help.
const set = (s: string) => new Set(s.split(/\s+/).filter(Boolean));
const HELLO = set(`hi hii hello helo hallo hey heya salam salaam slam assalam asalam assalamualaikum assalamoalaikum asalamualaikum walaikum waalaikum
  aoa thanks thank thankyou thanku thanx thx ty shukria shukriya shukran jazak jazakallah jazakillah meharbani mehrbani bye goodbye hafiz
  سلام السلام وعلیکم شکریہ جزاک مہربانی ہیلو ہائے حافظ`);
const OKAY = set(`ok okay k alright great nice perfect theek thik acha accha achha sahi understood ٹھیک اچھا اچھی صحیح اوکے`);
const AROUND = set(`you u so very much a lot good morning afternoon evening night day dear sister baji bhai sage bloom ji jee ap aap ka ki ke kay
  bohat bohot bahut buhat boht bht allah khair khairan khuda o wa wr wb barakatuh wabarakatuh warahmatullah alaikum alaykum alikum for the your
  all help helping helped helpful useful answer reply jawab this that it is was really again everyone there how are doing kya haal hai hain kaise
  kaisi ho and aur to i am me
  آپ کا کی کے بہت اللہ خیر خدا علیکم و ورحمتہ ورحمۃ وبرکاتہ سیج جی بہن باجی کیا حال ہے ہیں ہو کیسی کیسے اور صبح شام بخیر شب جواب`);
const HOW_ARE_YOU = /^\W*(?:how are you|how r u|good (?:morning|afternoon|evening|night)|kya haal|kais[ei] (?:ho|hain))|صبح بخیر|شب بخیر|^[^\u0621-\u06D3]*(?:کیا حال|کیس[یے] ہ)/i;
const EMOJI_ONLY = /^[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\s!.]+$/u;

export type SmallTalk = "hello" | "salam" | "thanks" | "ok" | "bye";
/** Only a greeting, thanks or "ok" (which one), else null. Sage answers it at once with a fixed warm line (strings/sage.ts):
 *  no AI, no search, no sources, and it isn't counted as a question. */
export function smallTalk(message: string, history?: { role: "user" | "assistant"; content: string }[]): SmallTalk | null {
  if (EMOJI_ONLY.test(message)) return "ok";
  const w = message.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  if (!w.length || w.length > 14 || !w.every((x) => HELLO.has(x) || OKAY.has(x) || AROUND.has(x))) return null;
  const said = (re: RegExp) => w.some((x) => re.test(x));
  if (said(/^(?:than|thx$|ty$|shuk|jazak|me?hrbani|meharbani|شکریہ|جزاک|مہربانی)/)) return "thanks";
  if (said(/^(?:bye|goodbye|hafiz|حافظ)$/)) return "bye";
  if (said(/^(?:sala|slam|assal|asal|aoa|wa+laik|سلام|السلام|وعلیکم)/)) return "salam";
  if (w.some((x) => HELLO.has(x)) || HOW_ARE_YOU.test(message)) return "hello";
  return w.some((x) => OKAY.has(x)) && !endsWithQuestion(lastAnswer(history)) ? "ok" : null; // "ok" to her question is an answer
}
export const isSmallTalk = (message: string, history?: { role: "user" | "assistant"; content: string }[]) => smallTalk(message, history) !== null;

export function mayAskBack(history?: { role: "user" | "assistant"; content: string }[], known = 0): boolean {
  if (known >= ENOUGH_DETAILS) return false;
  const last = (history ?? []).filter((h) => h.role === "assistant").slice(-3).map((h) => endsWithQuestion(h.content));
  if (last[last.length - 1]) return false;
  return last.filter(Boolean).length < 2;
}

const YES = /^(yes|yeah|yep|yup|a (?:little|bit)|sometimes|haa?n|haan ?ji|ji|jee|bilkul|thor[ai]|kabhi|ہاں|جی|بالکل|تھوڑ[اےی]|کبھی)(?![a-z\u0621-\u06D3])/i;
const JI_NO = /^(?:ji|jee|جی)\s*,?\s*(?:nahi|nahin|nai|nhi|na|نہیں|نہ)(?![a-z\u0621-\u06D3])/i;
/** The reply itself names the milder half of an either-or question ("yes, a bit faster"): it speaks for itself. */
const MILDER = /\b(fast\w*|quick\w*|tez|cough\w*|noisy|khaa?ns\w*)\b|تیز|کھانس/i;

/**
 * "Yes" to a question Sage asked reports what she asked about ("Is there any blue tint around his lips?" → "yes"),
 * though the word itself names no sign. Returns that question, for the emergency rules to read with the reply
 * (assistant.ts step 1); "" when the reply is not a plain yes.
 */
export function yesTo(history: { role: "user" | "assistant"; content: string }[] | undefined, message: string): string {
  const last = lastAnswer(history);
  const reply = message.trim();
  if (!endsWithQuestion(last) || reply.length > 80 || !YES.test(reply) || JI_NO.test(reply) || MILDER.test(reply)) return "";
  return (lastWords(last).match(/[^.!۔?؟]*[?؟]/g) ?? []).slice(-1)[0]?.trim() ?? "";
}
