/**
 * WCAG contrast for every colour pairing the design system uses, in light AND dark, read from app/globals.css
 * so it can't drift from the real tokens.   npx tsx scripts/test-contrast.ts
 * Text needs 4.5:1. Non-text (focus rings, icons that carry meaning, control boundaries) needs 3:1.
 */
import fs from "node:fs";
import path from "node:path";

const css = fs.readFileSync(path.join(__dirname, "..", "app", "globals.css"), "utf8");
function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`selector not found: ${selector}`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) out[m[1]] = m[2].toLowerCase();
  return out;
}
const light = block(":root {");
const dark = { ...light, ...block(':root[data-theme="dark"]') };
const night = { ...light, ...block(':root[data-theme="night"]') }; // night light: warm, low glare (MASTER.md v3)

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// [foreground, background, minimum, what it is]
const TEXT = 4.5, NON_TEXT = 3;
const pairs: [string, string, number, string][] = [
  ["ink", "bg", TEXT, "body text"], ["ink", "surface", TEXT, "text on cards"], ["ink", "grouped", TEXT, "text in lists/fields"],
  ["ink-2", "bg", TEXT, "secondary text"], ["ink-2", "surface", TEXT, "secondary on cards"], ["ink-2", "grouped", TEXT, "secondary in lists"],
  ["tint", "bg", TEXT, "links"], ["tint", "surface", TEXT, "links on cards"], ["tint", "sky-tint", TEXT, "tinted button text"],
  ["on-sky", "sky", TEXT, "text on sky (user bubbles, sky fills)"], ["ink", "sky-tint", TEXT, "text on sky tint"],
  ["on-sun", "sun", TEXT, "text on yellow (accent buttons, own community bubbles)"], ["ink", "sun-tint", TEXT, "text on community wash"],
  ["on-alert", "alert", TEXT, "text on alert buttons (SOS, call 1122)"],
  ["ink-2", "sun-tint", TEXT, "secondary on community wash"],
  ["alert-ink", "alert-tint", TEXT, "emergency panel text"], ["ink", "alert-tint", TEXT, "body text on emergency panel"],
  ["bg", "ink", TEXT, "primary button text"], ["warn", "warn-tint", TEXT, "warning text"],
  ["tint", "bg", NON_TEXT, "focus ring"], ["alert", "bg", NON_TEXT, "SOS pill"], ["ok", "surface", NON_TEXT, "done tick"],
  // v2 depth layers and kinds (MASTER.md "Dark mode v2")
  ["ink", "surface-2", TEXT, "text in nested cards"], ["ink", "raised", TEXT, "text on hover/popovers"], ["ink", "bg-top", TEXT, "text at the top of the page"],
  ["ink-body", "surface", TEXT, "paragraphs on panels"], ["ink-body", "surface-2", TEXT, "paragraphs in nested cards"], ["ink-body", "grouped", TEXT, "paragraphs on controls"],
  ["ink-2", "surface-2", TEXT, "secondary in nested cards"], ["ink-2", "raised", TEXT, "secondary on hover/popovers"],
  ["tint", "surface-2", TEXT, "links in nested cards"], ["tint", "grouped", TEXT, "links on controls"],
  ["on-primary", "grad-a", TEXT, "main button text (gradient top)"], ["on-primary", "grad-b", TEXT, "main button text (gradient bottom)"],
  ["ok", "ok-tint", TEXT, "done/in-your-city badge"], ["ink", "ok-tint", TEXT, "text on the done tint"],
  // v3, the warm home companion: pastel badges, the chosen segment, the open tab, bubbles, the Speak button
  ["sage-ink", "sage-tint", TEXT, "chosen chips, Listen, little steps"], ["sage-ink", "bg", TEXT, "sage text on the page (listening)"],
  ["on-sage", "sage", TEXT, "text on sage fills"], ["terra-ink", "terra-tint", TEXT, "terracotta badge"],
  ["sun-ink", "sun-tint", TEXT, "sun badge (Important, buds)"], ["lilac-ink", "lilac-tint", TEXT, "lilac badge"],
  ["tint", "sky-tint", TEXT, "sky badge"], ["on-seg", "seg-on", TEXT, "chosen segment, language toggle, Send"],
  ["bubble-ink", "bubble", TEXT, "the parent's own messages"], ["nav-on", "nav-pill", TEXT, "the open tab"],
  ["ink", "terra-tint", TEXT, "text on the avatar"], ["alert-ink", "alert-tint", TEXT, "SOS pill label"],
  ["sage", "bg", NON_TEXT, "switch on, field focus"],
];
// Colours the CSS mixes (color-mix in srgb): [foreground, mixed colour, share, base, minimum, what]
const mixed: [string, string, number, string, number, string][] = [
  ["alert-ink", "alert", 0.22, "surface", TEXT, "emergency panel text (coral gradient, strong end)"],
  ["alert-ink", "alert", 0.09, "surface", TEXT, "emergency panel text (coral gradient, light end)"],
  ["ink", "alert", 0.22, "surface", TEXT, "body text on the emergency panel"],
  ["ink", "sage-tint", 0.72, "surface", TEXT, "text on the Sage welcome / garden card"],
  ["ink-2", "sage-tint", 0.72, "surface", TEXT, "secondary on the Sage welcome / garden card"],
  ...(["sky", "teal", "mint", "lav", "rose", "amber", "indigo", "lime", "cyan", "violet"].map((h): [string, string, number, string, number, string] =>
    [`hue-${h}`, `hue-${h}`, 0.16, "surface", NON_TEXT, `hue chip icon (${h})`])),
];
const mix = (a: string, b: string, t: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * t + parseInt(b.slice(i, i + 2), 16) * (1 - t)).toString(16).padStart(2, "0")).join("");

let fails = 0;
for (const [mode, t] of [["light", light], ["dark", dark], ["night", night]] as const) {
  for (const [fg, bg, min, what] of pairs) {
    const r = ratio(t[fg], t[bg]);
    const ok = r >= min;
    if (!ok) fails++;
    console.log(`${ok ? "  ✓" : "  ✗"} ${mode.padEnd(5)} ${what.padEnd(52)} ${fg} on ${bg}: ${r.toFixed(2)}:1 (needs ${min})`);
  }
  for (const [fg, colour, share, base, min, what] of mixed) {
    const shareHere = what.startsWith("hue chip") && mode === "light" ? 0.13 : share; // --chip-mix: 13% light, 16% dark and night
    const bg = mix(t[colour], t[base], shareHere);
    const r = ratio(t[fg], bg);
    const ok = r >= min;
    if (!ok) fails++;
    console.log(`${ok ? "  ✓" : "  ✗"} ${mode.padEnd(5)} ${what.padEnd(52)} ${fg} on ${colour} ${Math.round(shareHere * 100)}% over ${base}: ${r.toFixed(2)}:1 (needs ${min})`);
  }
}
console.log(`\nContrast: ${fails === 0 ? "all pairs pass" : `${fails} pair(s) fail`}`);
if (fails) process.exitCode = 1;
