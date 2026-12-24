/**
 * Keeps the square brackets in Sage's answer honest, as it streams: only source numbers that exist are shown ("[2]",
 * "[1, 4]"). The model also "cites" the names of its own instructions ("[CHECKED GUIDANCE]", "[4, CHECKED GUIDANCE]",
 * "[Safety Rule 4]", seen 2026-12-23; "[Heart Watch]", 2026-12-24) or a number no source has; those are dropped, with the space before them.
 * voice: a spoken answer has no numbers in brackets at all; `used` still knows them, so its sources can be listed.
 * A sentence that says something is missing or refused ("Bloom 21's library doesn't cover zinc [1, 2]") gets no number:
 * nothing is being cited (QA report, 2026-12-23).
 */
const MAX = 80; // longer than this is not a citation: let it through
const SAYS_NO = [
  /\b(?:library|information|guides?|articles?|sources?|i|we|sage|bloom 21)\b[^.!?]{0,40}\b(?:(?:do|does|did|ca|could|wo)n'?t|(?:do|does|did|can|could|will) not|cannot|never|no|not|nothing)\b[^.!?]{0,30}\b(?:have|has|find|cover\w*|mention\w*|list\w*|include\w*|information|answer|share\w*|help|checked)\b/i,
  /\b(?:library|maloomat|malumat|zaraye)\b[^.!?]{0,60}\b(?:nahi|nahin|nhi|nai)\b|\b(?:madad|bata|de|jawab)\s+(?:nahi|nahin|nhi)\s+(?:\w+\s+)?sakt/i,
  /(?:لائبریری|معلومات|مضمون|مضامین|ذرائع)[^۔!؟]{0,60}نہیں|(?:مدد|بتا|دے|جواب)\s+نہیں\s+(?:\S+\s+)?سکت/,
];
const latin = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

export class CleanCitations {
  private buf = "";
  private tail = ""; // the end of what was already let through, to read the sentence a number stands in
  /** The sources the answer really cites, spoken ones included. */
  readonly used = new Set<number>();
  constructor(private sources: number, private voice = false) {}

  push(s: string): string {
    this.buf += s;
    let out = "";
    const emit = (x: string) => { out += x; this.tail = (this.tail + x).slice(-400); };
    for (;;) {
      const open = this.buf.indexOf("[");
      if (open < 0) {
        // A space at the very end may belong to a bracket still to come ("tired [CHECKED…"): hold it back.
        const keep = /[ \t]*$/.exec(this.buf)![0].length;
        emit(this.buf.slice(0, this.buf.length - keep));
        this.buf = this.buf.slice(this.buf.length - keep);
        return out;
      }
      const close = this.buf.indexOf("]", open);
      if (close < 0) {
        if (this.buf.length - open > MAX) { emit(this.buf.slice(0, open + 1)); this.buf = this.buf.slice(open + 1); continue; }
        const lead = /[ \t]*$/.exec(this.buf.slice(0, open))![0].length;
        emit(this.buf.slice(0, open - lead));
        this.buf = this.buf.slice(open - lead);
        return out;
      }
      const spaced = /[ \t]$/.test(this.buf.slice(0, open));
      emit(this.buf.slice(0, open).replace(/[ \t]+$/, ""));
      emit(this.bracket(this.buf.slice(open + 1, close), spaced));
      this.buf = this.buf.slice(close + 1);
    }
  }

  flush(): string {
    const s = this.buf;
    this.buf = "";
    return s;
  }

  private bracket(inside: string, spaced: boolean): string {
    const lead = spaced ? " " : "";
    const parts = latin(inside).split(/\s*[,،;]\s*|\s+and\s+/);
    const nums = parts.filter((p) => /^\d{1,2}$/.test(p.trim())).map(Number).filter((n) => n >= 1 && n <= this.sources);
    if (nums.length) {
      const sentence = this.tail.replace(/[.!?۔؟\s]+$/, "").split(/[.!?۔؟\n]/).pop() ?? "";
      if (SAYS_NO.some((re) => re.test(sentence))) return "";
      nums.forEach((n) => this.used.add(n));
      return this.voice ? "" : `${lead}[${[...new Set(nums)].join(", ")}]`;
    }
    // A place or a guide "cited" by the name it was just called by ("Ch. Pervaiz Elahi Institute… [Ch. Pervaiz Elahi Institute…]")
    if (inside.length > 12 && this.tail.includes(inside)) return "";
    // Not a number and not one of our labels (all capitals, a "rule", a "note"): ordinary words in brackets stay.
    const label = /^\d+$/.test(latin(inside).trim()) || /\b(rule|note|context|guidance|ending|questions|situation|profile|source|directory|appointment guide|heart watch|dil ki nigrani)s?\b|دل کی نگرانی/i.test(inside) || (/[A-Z]/.test(inside) && inside === inside.toUpperCase());
    return label ? "" : `${lead}[${inside}]`;
  }
}

export function cleanCitations(text: string, sources: number, voice = false): string {
  const c = new CleanCitations(sources, voice);
  return c.push(text) + c.flush();
}
