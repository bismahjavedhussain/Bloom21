/**
 * The page to return to after sign-in or choosing languages (?next=). Only same-site paths are accepted:
 * "//evil.com" and "/\evil.com" (browsers read a backslash as a slash) would otherwise send the family to another site.
 */
export function safeNext(v: string | null | undefined, opts: { notOnboarding?: boolean } = {}): string | null {
  if (!v || v.length > 512) return null;
  if (!v.startsWith("/") || /^\/[\\/]/.test(v) || /[\u0000-\u001f\u007f\\]/.test(v)) return null;
  if (opts.notOnboarding && /^\/(join|welcome)(\/|\?|$)/.test(v)) return null; // would loop back to sign-in
  return v;
}
