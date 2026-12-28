/**
 * A phone number said aloud, written in digits: "صفر تین صفر صفر پانچ…" or "zero three double zero five…" -> "0300 5…"
 * without the spaces. The browser's voice typing writes the words, and a parent can't check a number written in words
 * (owner, 2026-12-28). Runs on the phone while the parent speaks.
 * Only a run of number words that looks like a phone number changes: at least 3 words that start with 0, or 7 digits
 * or more. "تین دن پہلے" (3 days ago) or "بیس پچیس دن" (20-25 days) stay as said. Digits are never added or guessed.
 */
const UR = "صفر ایک دو تین چار پانچ چھ سات آٹھ نو دس گیارہ بارہ تیرہ چودہ پندرہ سولہ سترہ اٹھارہ انیس بیس اکیس بائیس تئیس چوبیس پچیس چھبیس ستائیس اٹھائیس انتیس تیس اکتیس بتیس تینتیس چونتیس پینتیس چھتیس سینتیس اڑتیس انتالیس چالیس اکتالیس بیالیس تینتالیس چوالیس پینتالیس چھیالیس سینتالیس اڑتالیس انچاس پچاس اکیاون باون ترپن چون پچپن چھپن ستاون اٹھاون انسٹھ ساٹھ اکسٹھ باسٹھ تریسٹھ چونسٹھ پینسٹھ چھیاسٹھ سڑسٹھ اڑسٹھ انہتر ستر اکہتر بہتر تہتر چوہتر پچہتر چھہتر ستتر اٹھہتر اناسی اسی اکیاسی بیاسی تراسی چوراسی پچاسی چھیاسی ستاسی اٹھاسی نواسی نوے اکانوے بانوے ترانوے چورانوے پچانوے چھیانوے ستانوے اٹھانوے ننانوے".split(" ");
const WORDS = new Map<string, string>(UR.map((w, i) => [w, String(i)]));
const add = (list: string) => list.split(" ").forEach((p) => { const [w, v] = p.split("="); WORDS.set(w, v); });
// Other spellings; "سفر" is how Chrome wrote "صفر"; English numbers in Urdu letters; Roman Urdu; English.
add("سفر=0 زیرو=0 چھے=6 چھہ=6 اٹھ=8 ون=1 ٹو=2 تھری=3 فور=4 فائیو=5 فائو=5 سکس=6 سیون=7 ایٹ=8 نائن=9");
add("sifar=0 sifr=0 ek=1 aik=1 do=2 teen=3 char=4 chaar=4 panch=5 paanch=5 chay=6 chhe=6 cheh=6 saat=7 sat=7 aath=8 ath=8 nau=9");
add("zero=0 oh=0 o=0 one=1 two=2 three=3 four=4 five=5 six=6 seven=7 eight=8 nine=9 ten=10 eleven=11 twelve=12 thirteen=13 fourteen=14 fifteen=15 sixteen=16 seventeen=17 eighteen=18 nineteen=19");
const TENS = new Map([["twenty", "2"], ["thirty", "3"], ["forty", "4"], ["fifty", "5"], ["sixty", "6"], ["seventy", "7"], ["eighty", "8"], ["ninety", "9"]]);
const REPEAT = new Map([["double", 2], ["ڈبل", 2], ["triple", 3], ["ٹرپل", 3]]);
const HUNDRED = new Set(["hundred", "سو", "sau"]); // "zero three hundred" = 0300

/** ۰۳۰۰ and ٠٣٠٠ -> 0300 */
const latin = (s: string) => s.replace(/[۰-۹٠-٩]/g, (c) => String(c.charCodeAt(0) & 15));

export function spokenDigits(text: string): string {
  const s = latin(text);
  const tokens = [...s.matchAll(/[\p{L}\p{M}]+|\d+/gu)].map((m) => ({ w: m[0].toLowerCase(), at: m.index, end: m.index + m[0].length }));
  let out = "", from = 0;
  for (let i = 0; i < tokens.length;) {
    let digits = "", spoken = 0, j = i;
    while (j < tokens.length && (j === i || /^[\s,،-]+$/.test(s.slice(tokens[j - 1].end, tokens[j].at)))) {
      const { w } = tokens[j], next = tokens[j + 1]?.w ?? "";
      const times = REPEAT.get(w), one = times ? WORDS.get(next) ?? (/^\d$/.test(next) ? next : undefined) : undefined;
      if (/^\d+$/.test(w)) digits += w;
      else if (times && one?.length === 1) { digits += one.repeat(times); spoken++; j++; }
      else if (WORDS.has(w)) { digits += WORDS.get(w); spoken++; }
      else if (TENS.has(w)) {
        const unit = WORDS.get(next);
        digits += TENS.get(w)! + (unit?.length === 1 && unit !== "0" ? unit : "0");
        if (unit?.length === 1 && unit !== "0") j++;
        spoken++;
      } else if (HUNDRED.has(w) && digits) { digits += "00"; spoken++; }
      else break;
      j++;
    }
    const count = j - i;
    if (spoken && (digits.length >= 7 || (digits[0] === "0" && count >= 3))) {
      out += s.slice(from, tokens[i].at) + digits;
      from = tokens[j - 1].end;
    }
    i = Math.max(j, i + 1);
  }
  return out + s.slice(from);
}
