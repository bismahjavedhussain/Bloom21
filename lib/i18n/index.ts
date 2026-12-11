/**
 * Bloom 21 languages: English, Roman Urdu (Urdu written in English letters) and Urdu (Nastaliq, right-to-left).
 * A family picks one or several on the first screen, in order. Every piece of text is then shown in exactly
 * those languages: side by side for short labels, stacked or in columns for paragraphs (see components/i18n/T.tsx).
 * Pure module, safe on the server and in the browser.
 */
export type Lang = "en" | "roman" | "ur";
export type Msg = Record<Lang, string>;

export const ALL_LANGS: Lang[] = ["en", "roman", "ur"];
export const LANG_COOKIE = "b21_langs";
export const THEME_COOKIE = "b21_theme";
export const TEXT_COOKIE = "b21_text";
export const ONE_YEAR = 365 * 86400;

/** Text size setting (like iOS Dynamic Type): 1, 1.125, 1.25 or 1.4. Shared, so the setting applies at once in the browser. */
export const TEXT_SCALES = { "100": 1, "112": 1.125, "125": 1.25, "140": 1.4 } as const;
export type TextSize = keyof typeof TEXT_SCALES;
/** The phone's status-bar colour for each theme (the app background). Night light: warm, low glare (3 a.m. feeds). */
export const THEME_COLORS = { light: "#FAF8F5", dark: "#0A1220", night: "#15110D" } as const;
export type Theme = "system" | "light" | "dark" | "night";
export const THEMES: Theme[] = ["system", "light", "dark", "night"];

export const LANG_META: Record<Lang, { name: string; native: string; tag: string; htmlLang: string; dir: "ltr" | "rtl"; locale: string }> = {
  en: { name: "English", native: "English", tag: "English", htmlLang: "en", dir: "ltr", locale: "en-GB" },
  roman: { name: "Roman Urdu", native: "Roman Urdu", tag: "Roman Urdu", htmlLang: "ur-Latn", dir: "ltr", locale: "en-GB" },
  ur: { name: "Urdu", native: "اردو", tag: "اردو", htmlLang: "ur", dir: "rtl", locale: "ur-PK-u-nu-latn" },
};

export const isLang = (x: unknown): x is Lang => typeof x === "string" && (ALL_LANGS as string[]).includes(x);

/**
 * The screen languages (user, 2026-12-11): English OR Urdu, one at a time; Roman Urdu is no longer offered on
 * screen. (Parents may still TYPE Roman Urdu to Sage: it is turned into Urdu script, and the answer is in Urdu.)
 * Before a family has chosen, screens show both.
 */
export const UI_LANGS: Lang[] = ["en", "ur"];

/**
 * The family's screen language, from a cookie or profile value ("ur", "en", or an older list like "en.roman").
 * Always ONE language: Roman Urdu (kept by families from before 2026-12-11) counts as Urdu, and of an older list
 * only the first counts. Anything invalid is dropped; nothing valid → null.
 */
export function parseLangs(v: string | null | undefined): Lang[] | null {
  if (!v) return null;
  let raw = v;
  try { raw = decodeURIComponent(v); } catch { /* keep as is */ }
  for (const p of raw.split(/[.,\s|]+/)) if (isLang(p)) return [p === "roman" ? "ur" : p];
  return null;
}
export const serializeLangs = (langs: Lang[]) => langs.join(".");
export const primaryLang = (langs: Lang[]): Lang => langs[0] ?? "en";

/** Same text in every language (proper nouns such as hospital or city names). */
export const same = (s: string): Msg => ({ en: s, roman: s, ur: s });

/** Replace {name} placeholders in every language. A value can itself be a message: each language then gets its own form. */
export function fmt(m: Msg, vars: Record<string, string | number | Msg>): Msg {
  const val = (v: string | number | Msg, l: Lang) => (typeof v === "object" ? v[l] || v.en : String(v));
  const r = (l: Lang) => m[l].replace(/\{(\w+)\}/g, (_, k) => (k in vars ? val(vars[k], l) : `{${k}}`));
  return { en: r("en"), roman: r("roman"), ur: r("ur") };
}

/** Join per-language parts into one message: joinMsg([age, sexLabel, "Lahore"]) → "20 days · Boy · Lahore" in each language. Plain strings are the same in all. */
export function joinMsg(parts: (Msg | string | null | undefined | false)[], sep = " · "): Msg {
  const ps = parts.filter((p): p is Msg | string => !!p);
  const j = (l: Lang) => ps.map((p) => (typeof p === "string" ? p : p[l])).filter(Boolean).join(sep);
  return { en: j("en"), roman: j("roman"), ur: j("ur") };
}

/** One string with each chosen language: for placeholders, aria-labels, titles, <option>. */
export function tx(m: Msg, langs: Lang[], sep = " · "): string {
  return [...new Set(langs.map((l) => m[l]).filter(Boolean))].join(sep);
}

/** Families are in Pakistan; one fixed zone also keeps server-rendered and browser-rendered times identical. */
export const TIME_ZONE = "Asia/Karachi";

/** Dates in each language's own form (Urdu month names, Latin digits), in Pakistan time. */
export function fmtDate(d: Date | string | number, langs: Lang[], opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }): Msg {
  const date = new Date(d);
  const o: Intl.DateTimeFormatOptions = { timeZone: TIME_ZONE, ...opts };
  const f = (l: Lang) => { try { return new Intl.DateTimeFormat(LANG_META[l].locale, o).format(date); } catch { return date.toDateString(); } };
  return { en: f("en"), roman: langs.includes("roman") ? f("roman") : "", ur: langs.includes("ur") ? f("ur") : "" };
}

/** A time of day ("10:42 pm"), once, in the first chosen language's form: times read the same in every language. */
export function fmtTime(d: Date | string | number, langs: Lang[]): string {
  try { return new Intl.DateTimeFormat(LANG_META[primaryLang(langs)].locale, { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(d)); }
  catch { return new Date(d).toTimeString().slice(0, 5); }
}

/** The calendar day in Pakistan ("2026-12-10"), for "Today" / "Yesterday" and day separators. */
export function dayKey(d: Date | string | number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date(d));
}

/** Digit groups joined by spaces, hyphens or the "•" of a masked number, optionally starting with "+". */
const NUMBER_RUN = /\+?\d[\d•]*(?:[  -]?[\d•]+)*/g;
/**
 * Keeps phone-like numbers in reading order inside right-to-left text. In an Urdu sentence the bidi algorithm shows
 * "042 111 111 880" as "880 111 111 042", and a masked "0321•••••90" as "90•••••0321", so a parent could misread or
 * misdial. Each number with a space, hyphen or "•" and at least 7 digits is wrapped in invisible left-to-right
 * isolate marks (U+2066 … U+2069). Short numbers ("1122", "20 to 30") are left alone; English text is unaffected.
 */
export function isolateNumbers(text: string): string {
  return text.replace(NUMBER_RUN, (m) => (/[  \-•]/.test(m) && (m.match(/[\d•]/g)?.length ?? 0) >= 7 ? `⁦${m}⁩` : m));
}
