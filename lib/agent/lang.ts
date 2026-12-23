export type Lang = "ur" | "roman" | "en";

const URDU_SCRIPT = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/g;

// Frequent Roman-Urdu function words / vocabulary (not normally used in English).
const ROMAN_WORDS = new Set(
  `hai hain ha hy he ho hon hun tha thi thay thy ka ki ke ko se mein main mai me mera meri mere hamara hamari apna apni
  kya kia kyun kyon kaise kaisay kese kesay kab kahan kidhar konsa kaunsa kitna kitni nahi nahin nai na haan jee ji
  bacha bachay bachy bachi bachey baby beta beti bete larka larki betay doodh dudh saans sans bukhar bukhaar ulti
  dard pet sar khana peena pila pilati raha rahi rahe karna karta karti karein karen kar krna krta kro karo
  chahiye chahye chaiye sakta sakti sakte hota hoti hotay acha accha theek thik bohat bahut bht zyada ziada kam
  doctor sahab mujhe mujhy humein hum aap ap tum wo woh yeh ye isko usko iska uska abhi phir agar lekin magar aur
  ammi abbu maa walid walida pakistan hospital haspatal ilaj ilaaj dawai dawa davai
  aoa salam salaam assalam alaikum walaikum shukriya shukria jazakallah jazak khair madad hui hua huwa
  bohot boht sab kuch koi kis kaun kon zuban aankh kaan naak gala saans pait paet haath paon`.split(/\s+/)
);

const ROMAN_GREETINGS = new Set("aoa salam salaam assalam assalamualaikum alaikum walaikum shukriya shukria jazakallah jazak meharbani".split(" "));

export function detectLang(text: string): Lang {
  const urduChars = (text.match(URDU_SCRIPT) || []).length;
  const letters = (text.match(/[A-Za-z]/g) || []).length;
  if (urduChars > 0 && urduChars >= letters * 0.3) return "ur";
  const words = text.toLowerCase().match(/[a-z]+/g) || [];
  if (!words.length) return urduChars ? "ur" : "en";
  // Short Roman-Urdu greetings/thanks ("aoa", "salam", "shukriya", "jazakallah khair").
  if (words.length <= 4 && words.some((w) => ROMAN_GREETINGS.has(w))) return "roman";
  let hits = 0;
  for (const w of words) if (ROMAN_WORDS.has(w)) hits++;
  // Ambiguous words like "me", "baby", "doctor", "hospital" exist in English too; require a few hits.
  const strongHits = words.filter((w) => ROMAN_WORDS.has(w) && !["me", "baby", "doctor", "hospital", "na", "he", "main", "ko", "aur"].includes(w)).length;
  if (strongHits >= 2 || (hits >= 2 && hits / words.length > 0.25)) return "roman";
  return "en";
}

// Everyday English words. "Is", "to", "he" and "main" are Roman Urdu words too, so they decide only by outnumbering it.
const ENGLISH_WORDS = new Set(
  `the is are was were am my his her he she it this that these a an what how why when which where who can could should would does do did
  for and with not no have has had i you your we our in on at of to from about if but or be been will there tell give help need want`.split(/\s+/)
);
const BOTH = new Set("me baby doctor hospital na he main ko aur to is in do her the are".split(" "));

/** The language a parent wrote in. Stricter than detectLang about Roman Urdu: "tell me the main doctor" is English. */
export function writtenLang(text: string): Lang {
  const l = detectLang(text);
  if (l !== "roman") return l;
  const words = text.toLowerCase().match(/[a-z]+/g) || [];
  const roman = words.filter((w) => (ROMAN_WORDS.has(w) || ROMAN_GREETINGS.has(w)) && !BOTH.has(w)).length;
  return roman > words.filter((w) => ENGLISH_WORDS.has(w) && !ROMAN_WORDS.has(w)).length ? "roman" : "en";
}

/**
 * The language Sage answers in (QA report, 2026-12-23): the one the parent writes in, with the app in English. With the app
 * in Urdu it is always Urdu script, also for Roman Urdu (owner, 2026-12-11). A few words ("2 years", "yes") or a greeting
 * don't change the language of the conversation.
 */
export function answerLang(screen: Lang, message: string, history?: { role: "user" | "assistant"; content: string }[], greeting = false): Lang {
  if (screen !== "en") return screen;
  const wrote = writtenLang(message);
  if (wrote === "ur") return "ur";
  const words = message.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
  if (!greeting && (wrote === "roman" || words > 3)) return wrote;
  const before = (history ?? []).filter((h) => h.role === "user").slice(-1)[0]?.content;
  return before ? writtenLang(before) : screen;
}

export function isRTL(lang: Lang) {
  return lang === "ur";
}
