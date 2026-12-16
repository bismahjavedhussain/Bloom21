/** A Pakistani mobile number in the form 03xxxxxxxxx (from "+92 300…", "0092…", "300…"), or null if it isn't one. */
export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/[^\d+]/g, "").replace(/^\+?92/, "0").replace(/^0092/, "0");
  const p = d.startsWith("3") ? "0" + d : d;
  return /^03\d{9}$/.test(p) ? p : null;
}
