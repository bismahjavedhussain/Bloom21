import { cookies } from "next/headers";
import { getSessionUser } from "@/lib/auth";
import { ALL_LANGS, LANG_COOKIE, TEXT_COOKIE, TEXT_SCALES, THEME_COOKIE, parseLangs, type Lang, type TextSize, type Theme } from "./index";

/**
 * The visitor's chosen languages: the b21_langs cookie, then the languages saved on their profile (a phone
 * with its own cookie jar, such as an iPhone home-screen app). Before anyone has chosen (the /welcome screen,
 * or a signed-out /emergency visit) we can't know their language, so all three are shown.
 */
export async function getLangs(): Promise<Lang[]> {
  const c = await cookies();
  const fromCookie = parseLangs(c.get(LANG_COOKIE)?.value);
  if (fromCookie) return fromCookie;
  const user = await getSessionUser();
  return parseLangs(user?.language) ?? ALL_LANGS;
}

export async function hasChosenLangs(): Promise<boolean> {
  const c = await cookies();
  return parseLangs(c.get(LANG_COOKIE)?.value) !== null;
}

export type { Theme } from "./index";
export async function getTheme(): Promise<Theme> {
  const v = (await cookies()).get(THEME_COOKIE)?.value;
  return v === "light" || v === "dark" || v === "night" ? v : "system";
}

export { TEXT_SCALES, THEME_COLORS, type TextSize } from "./index";
export async function getTextSize(): Promise<TextSize> {
  const v = (await cookies()).get(TEXT_COOKIE)?.value as TextSize | undefined;
  return v && v in TEXT_SCALES ? v : "100";
}
