/** Avatar initials. "Ayesha (mother of Ali, 7)" → "A", "Fatima Bibi" → "FB"; works for Urdu names too. */
export function initials(name: string | null | undefined): string {
  const words = (name || "")
    .replace(/\([^)]*\)?/g, " ") // drop "(mother of Ali, 7)"
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}]+/u, ""))
    .filter(Boolean);
  if (!words.length) return "•";
  const pick = words.length > 1 ? [words[0], words[words.length - 1]] : [words[0]];
  return pick.map((w) => [...w][0]).join("").toUpperCase();
}
