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

export function isRTL(lang: Lang) {
  return lang === "ur";
}
