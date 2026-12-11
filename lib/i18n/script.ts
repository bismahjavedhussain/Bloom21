import type { Lang } from "./index";

/**
 * Keeps each answer in its own writing system. Gemini Flash-Lite (the free deployed model, 2026-12) sometimes
 * mixes scripts in Roman Urdu: "lậtayen" (a Vietnamese accent), "sلاتay" (Urdu letters inside a Roman word), or a
 * whole sentence in Urdu script.
 *   roman / en: accented Latin letters lose the accent; letters of unrelated scripts are dropped; Urdu letters:
 *     - stuck to a Roman word ("sلاتay"), or one short Urdu word ("سے") -> written in Roman letters;
 *     - a longer run of Urdu words -> dropped (Urdu script has no short vowels, so letter by letter it becomes
 *       gibberish like "sndrom oale bche"). ScriptGuard.dropped keeps it, so the caller can translate it properly
 *       when most of an answer came in Urdu script.
 *   ur: Urdu letters, their marks, numbers and English words (Echo, TSH) stay; only accents on Latin letters and
 *       letters of unrelated scripts (Devanagari, Cyrillic, Greek, CJK…) are removed.
 * ScriptGuard works on a stream (an answer arrives in pieces); fixScript is the same for a whole text.
 * scripts/test-script.ts checks it, including that pieces of any size give the same result as the whole text.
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
const ARABIC_CHAR = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
const ARABIC_LETTER = /[ؠ-يٮ-ۓەۺ-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
const LATIN_LETTER = /[A-Za-z]/;
// Letters of scripts that never belong in a Bloom 21 answer (Urdu, Roman Urdu and English only).
const FOREIGN_LETTER = /[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Hebrew}\p{Script=Armenian}\p{Script=Georgian}\p{Script=Tamil}\p{Script=Telugu}]/gu;
const SHORT_WORD_LETTERS = 4; // one standalone Urdu word this short ("سے", "اور") is written in Roman letters
const RUN_INSIDE = /[\s.,!?:;\-()"'\d[\]*•]/; // what an Urdu run carries along (see ScriptGuard.push)
const RUN_TRAIL = /[\s.,!?:;\-()"'\d[\]*•]+$/u;

const stripAccent = (c: string) => c.normalize("NFD").replace(LATIN_COMBINING, "");
/** Accents and unrelated scripts: the same for every language, character by character. */
const latinFix = (t: string) => t.replace(LATIN_ACCENTED, stripAccent).replace(LATIN_COMBINING, "").replace(FOREIGN_LETTER, "");
const toRoman = (run: string) => [...run].map((c) => (ARABIC_CHAR.test(c) ? UR_TO_ROMAN[c] ?? "" : c)).join("");

/** Streaming guard for one answer. push() each piece, then flush() once at the end; both return text to show. */
export class ScriptGuard {
  private run = ""; // Urdu text held back until we see where it ends
  private prev = ""; // the last character shown (to know if the run is stuck to a Roman word)
  /** Urdu text dropped from a Roman/English answer (so the caller can translate it if it was most of the answer). */
  dropped = "";
  /** Roman letters shown so far (to tell an answer that is mostly Urdu script). */
  latinShown = 0;
  /** Characters changed or dropped (for logs and the eval). */
  fixes = 0;

  constructor(private lang: Lang) {}

  push(piece: string): string {
    if (this.lang === "ur") {
      const out = latinFix(piece);
      if (out !== piece) this.fixes += [...piece].length - [...out].length || 1;
      return out;
    }
    let out = "";
    for (const ch of piece) {
      const inRun = this.run.length > 0;
      // Spaces, punctuation, digits, citation brackets and bullets inside Urdu text belong to it, so a whole answer
      // written in Urdu script is one run (dropped and translated as a whole), not Urdu sentences with stray
      // "[1]." and "- " left between them (seen 2026-12-11).
      if (ARABIC_CHAR.test(ch) || (inRun && RUN_INSIDE.test(ch))) { this.run += ch; continue; }
      if (inRun) out += this.close(ch);
      out += this.emit(ch);
    }
    return out;
  }

  flush(): string {
    return this.run ? this.close("") : "";
  }

  private emit(ch: string) {
    const fixed = latinFix(ch);
    if (fixed !== ch) this.fixes++;
    if (fixed) { this.prev = fixed.slice(-1); if (LATIN_LETTER.test(fixed)) this.latinShown++; }
    return fixed;
  }

  /** The Urdu run ended (next = the character after it, "" at the end): transliterate or drop it. */
  private close(next: string): string {
    const run = this.run;
    this.run = "";
    const core = run.replace(RUN_TRAIL, ""); // keep what trails the Urdu (spaces, punctuation) as it is
    const tail = run.slice(core.length);
    const letters = [...core].filter((c) => ARABIC_LETTER.test(c)).length;
    this.fixes += [...core].filter((c) => ARABIC_CHAR.test(c)).length;
    const stuck = LATIN_LETTER.test(this.prev) || (LATIN_LETTER.test(next) && tail === "");
    const words = core.trim().split(/\s+/).filter(Boolean).length;
    let out: string;
    if (stuck || (words <= 1 && letters <= SHORT_WORD_LETTERS)) {
      out = toRoman(core) + tail;
    } else {
      this.dropped += (this.dropped ? " " : "") + core.trim();
      // Drop it. After a space (the usual case) also drop the punctuation and spaces that followed it, so the
      // text doesn't get ". ." or double spaces; otherwise keep them.
      out = /\s$/.test(this.prev) || this.prev === "" ? tail.replace(/^\s*[.,!?;:]*\s*/, "") : tail;
    }
    for (const c of out) this.emit(c); // keep prev / latinShown right (the text itself is already fixed)
    return out;
  }
}

/** The whole-text version of ScriptGuard (translations, saved texts). */
export function fixScript(text: string, lang: Lang): string {
  if (!text) return text;
  const g = new ScriptGuard(lang);
  return g.push(text) + g.flush();
}

/** How many characters are in the wrong writing system for `lang` (for the eval). 0 = clean. */
export function scriptIssues(text: string, lang: Lang): number {
  let n = 0;
  for (const ch of text) {
    if (latinFix(ch) !== ch) n++;
    else if (lang !== "ur" && ARABIC_CHAR.test(ch)) n++;
  }
  return n;
}
