import type { Lang } from "./index";

/**
 * Keeps each answer in its own writing system. Gemini Flash-Lite (the free deployed model, 2026-12) sometimes
 * mixes scripts in Roman Urdu: "lậtayen" (a Vietnamese accent), "sلاتay" (Urdu letters inside a Roman word).
 *   roman / en: accented Latin letters lose the accent; Urdu letters are transliterated to Roman letters;
 *               Urdu digits and punctuation become ASCII; letters of any other script are dropped.
 *   ur:         Urdu letters, their marks, numbers and English words (Echo, TSH) stay as they are; only accents on
 *               Latin letters and letters of unrelated scripts (Devanagari, Cyrillic, Greek, CJK…) are removed.
 * Works one character at a time, so it is safe on a stream where a word arrives in pieces.
 * scripts/test-script.ts checks it (and that streaming in chunks gives the same result as the whole text).
 */

// Urdu (and the Arabic forms models sometimes use) -> Roman letters, the way Pakistanis write on WhatsApp.
const UR_TO_ROMAN: Record<string, string> = {
  "ا": "a", "آ": "aa", "أ": "a", "إ": "i", "ٱ": "a", "ب": "b", "پ": "p", "ت": "t", "ٹ": "t", "ث": "s", "ج": "j", "چ": "ch",
  "ح": "h", "خ": "kh", "د": "d", "ڈ": "d", "ذ": "z", "ر": "r", "ڑ": "r", "ز": "z", "ژ": "zh", "س": "s", "ش": "sh",
  "ص": "s", "ض": "z", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "q", "ک": "k", "ك": "k", "گ": "g",
  "ل": "l", "م": "m", "ن": "n", "ں": "n", "و": "o", "ؤ": "o", "ہ": "h", "ۂ": "h", "ھ": "h", "ة": "h", "ء": "",
  "ی": "i", "ي": "i", "ى": "a", "ئ": "i", "ے": "e", "ۓ": "e",
  "،": ",", "۔": ".", "؟": "?", "؛": ";", "٪": "%",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
};

const LATIN_ACCENTED = /[À-ÖØ-öø-ɏḀ-ỿ]/g; // À-ÿ (not × ÷), Latin Extended
const LATIN_COMBINING = /[̀-ͯ]/g; // accents typed as separate marks
const ARABIC_SCRIPT = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/g;
// Letters of scripts that never belong in a Bloom 21 answer (Urdu, Roman Urdu and English only).
const FOREIGN_LETTER = /[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Hebrew}\p{Script=Armenian}\p{Script=Georgian}\p{Script=Tamil}\p{Script=Telugu}]/gu;

const stripAccent = (c: string) => c.normalize("NFD").replace(LATIN_COMBINING, "");

export function fixScript(text: string, lang: Lang): string {
  if (!text) return text;
  let t = text.replace(LATIN_ACCENTED, stripAccent).replace(LATIN_COMBINING, "").replace(FOREIGN_LETTER, "");
  if (lang !== "ur") {
    // Urdu letters inside a Roman Urdu or English answer: write them in Roman letters. Urdu vowel marks (zabar,
    // zer, pesh…) and other marks that have no Roman letter are dropped.
    t = t.replace(ARABIC_SCRIPT, (c) => UR_TO_ROMAN[c] ?? "");
  }
  return t;
}

/** How many characters fixScript would change: for the eval and for logs. */
export function scriptIssues(text: string, lang: Lang): number {
  const fixed = fixScript(text, lang);
  if (fixed === text) return 0;
  let n = 0;
  for (const ch of text) if (fixScript(ch, lang) !== ch) n++;
  return n;
}
