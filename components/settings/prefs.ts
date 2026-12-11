"use client";
/**
 * Display and voice preferences, shared by Settings and the header's quick settings. Theme and text size are pure
 * CSS (an attribute and a variable on <html>), so they change the moment the parent taps; the cookie is saved in the
 * background by the server (Safari keeps script-set cookies for only 7 days), so the next page drawn matches.
 */
import { TEXT_SCALES, THEME_COLORS, type Lang, type TextSize, type Theme } from "@/lib/i18n";
import { KEYS } from "@/components/storage";

export function savePref(body: Record<string, unknown>) {
  return fetch("/api/prefs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => null);
}

export function currentTheme(): Theme {
  const v = document.documentElement.getAttribute("data-theme");
  return v === "light" || v === "dark" || v === "night" ? v : "system";
}

export function applyTheme(v: Theme) {
  const html = document.documentElement;
  if (v === "system") html.removeAttribute("data-theme");
  else html.setAttribute("data-theme", v);
  // The phone's status bar: a chosen theme sets its colour; "system" follows the phone (per tag, or the phone's mode).
  const phoneDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const media = m.getAttribute("media") || "";
    const follow = media.includes("dark") ? THEME_COLORS.dark : media.includes("light") ? THEME_COLORS.light : phoneDark ? THEME_COLORS.dark : THEME_COLORS.light;
    m.content = v === "system" ? follow : THEME_COLORS[v];
  });
}

/** Choose a theme: applied at once, then saved. Turning night light on remembers the theme to return to. */
export function setTheme(v: Theme) {
  const before = currentTheme();
  if (v === "night" && before !== "night") { try { localStorage.setItem(KEYS.themeBeforeNight, before); } catch { /* storage blocked */ } }
  applyTheme(v);
  void savePref({ theme: v });
}
export function themeAfterNight(): Theme {
  try { const v = localStorage.getItem(KEYS.themeBeforeNight); if (v === "light" || v === "dark" || v === "system") return v; } catch { /* storage blocked */ }
  return "system";
}

export const TEXT_STEPS: TextSize[] = ["100", "112", "125", "140"];
export function currentTextSize(): TextSize {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--text-scale")) || 1;
  return TEXT_STEPS.find((s) => Math.abs(TEXT_SCALES[s] - v) < 0.01) ?? "100";
}
export function setTextSize(v: TextSize) {
  document.documentElement.style.setProperty("--text-scale", String(TEXT_SCALES[v]));
  void savePref({ text: v });
}

/** Read answers aloud: when the parent speaks to Sage, Sage speaks back (on unless turned off). */
export function speakBack(): boolean {
  try { return localStorage.getItem(KEYS.speakBack) !== "0"; } catch { return true; }
}
export function setSpeakBack(on: boolean) {
  try { localStorage.setItem(KEYS.speakBack, on ? "1" : "0"); } catch { /* storage blocked */ }
  window.dispatchEvent(new CustomEvent("b21:speak-back", { detail: on }));
}

/**
 * The header's language toggle picks the main language. One language chosen: it is replaced. Several chosen (side by
 * side, set in Settings): the tapped one moves first if it is already shown, else it replaces the first.
 */
export function withMainLang(langs: Lang[], l: Lang): Lang[] {
  if (langs.length <= 1) return [l];
  if (langs.includes(l)) return [l, ...langs.filter((x) => x !== l)];
  return [l, ...langs.slice(1)];
}
