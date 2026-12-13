import { cookies } from "next/headers";
import { getAccount } from "@/lib/auth";
import { LANG_COOKIE, TEXT_COOKIE, TEXT_SCALES, THEME_COOKIE, UI_LANGS, parseLangs, type Lang, type TextSize, type Theme } from "./index";

/**
 * The visitor's screen language (one: English or Urdu): the b21_langs cookie, then the language saved on their
 * profile (a phone with its own cookie jar, such as an iPhone home-screen app). Before anyone has chosen (the
 * /welcome screen, or a signed-out /emergency visit) we can't know their language, so English and Urdu are shown.
 */
export async function getLangs(): Promise<Lang[]> {
  const c = await cookies();
  const fromCookie = parseLangs(c.get(LANG_COOKIE)?.value);
  if (fromCookie) return fromCookie;
  // An account without a membership keeps its language too. The database unreachable: both languages, never an error
  // page (every screen asks for the language, the emergency screen too).
  const saved = await getAccount().then((u) => u?.language, () => null);
  return parseLangs(saved) ?? UI_LANGS;
}

export async function hasChosenLangs(): Promise<boolean> {
  const c = await cookies();
  return parseLangs(c.get(LANG_COOKIE)?.value) !== null;
}

export type { Theme } from "./index";
/** Light unless the visitor chose otherwise (user, 2026-12-11: "the default should be light"; Automatic = follow the phone). */
export async function getTheme(): Promise<Theme> {
  const v = (await cookies()).get(THEME_COOKIE)?.value;
  return v === "system" || v === "dark" || v === "night" ? v : "light";
}

export { TEXT_SCALES, THEME_COLORS, type TextSize } from "./index";
export async function getTextSize(): Promise<TextSize> {
  const v = (await cookies()).get(TEXT_COOKIE)?.value as TextSize | undefined;
  return v && v in TEXT_SCALES ? v : "100";
}
