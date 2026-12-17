import { cx } from "./cx";
import { MARK, MARK_HEX, PETAL_OPACITY, PETAL_TURNS } from "./brandMark";

/**
 * The Bloom 21 mark (components/ui/brandMark.ts): the original flower, five sky petals around a sunny centre, with
 * two leaves curving up beneath it like open hands (the family, and Bloom 21, holding the child). tone="mono" draws it
 * in currentColor. Decorative: the name is always shown beside it.
 */
export function BloomMark({ size = 40, className, tone = "color" }: { size?: number; className?: string; tone?: "color" | "mono" }) {
  const mono = tone === "mono";
  const { petal: p, pivot: v, centre: o } = MARK;
  return (
    // No ids, gradients or filters: a shared id breaks every other mark on the page when the first one is hidden
    // (Chrome does not paint a gradient defined inside a display:none SVG), as the header's mark is below 400px.
    // The ring takes the page colour, so it reads as a gap around the centre on every theme.
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <path d={MARK.leaves} fill={mono ? "currentColor" : "var(--leaf)"} />
      {PETAL_TURNS.map((t, i) => (
        <ellipse key={t} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={mono ? "currentColor" : MARK_HEX.petals[i % 2]}
          opacity={PETAL_OPACITY} transform={t ? `rotate(${t} ${v.x} ${v.y})` : undefined} />
      ))}
      <circle cx={o.cx} cy={o.cy} r={o.r} fill={mono ? "currentColor" : MARK_HEX.centre} stroke="var(--bg)" strokeWidth={MARK.ring} />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2", className)}>
      <BloomMark size={30} />
      <span className="text-headline tracking-tight" lang="en">Bloom 21</span>
    </span>
  );
}

/**
 * Sage's face (MASTER.md v3): a smiling sage-green sprout with two leaves and rosy cheeks, on a soft round badge.
 * Shown beside Sage's name, so it is decorative. Sized for 20–56px (answer cards, the helper's orb).
 */
export function SageMark({ size = 44, className, badge = true }: { size?: number; className?: string; badge?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className={cx("art", className)}>
      {badge && <circle cx="20" cy="20" r="20" fill="var(--sage-tint)" />}
      <path d="M20 15 C16 9 10 9 8 11 C10 16 15 17 20 15 Z" fill="#86AE83" />
      <path d="M20 15 C23 8 30 7 33 10 C30 16 25 17 20 15 Z" fill="#B3D1A8" />
      <ellipse cx="20" cy="25" rx="11" ry="9.6" fill="#A9C7A1" />
      <ellipse cx="16.3" cy="24.4" rx="1.3" ry="1.6" fill="#2E3B2C" />
      <ellipse cx="23.7" cy="24.4" rx="1.3" ry="1.6" fill="#2E3B2C" />
      <path d="M17.2 28 Q20 30.2 22.8 28" stroke="#2E3B2C" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <circle cx="13.6" cy="27.4" r="1.8" fill="#EE9F86" opacity="0.55" />
      <circle cx="26.4" cy="27.4" r="1.8" fill="#EE9F86" opacity="0.55" />
    </svg>
  );
}

/**
 * Sage the companion: the sprout in a little terracotta pot, with storybook accents (a sun dot, drifting leaves).
 * The welcome card's picture. role="img" with a label, since it introduces Sage.
 */
export function SageSprout({ size = 104, label, className }: { size?: number; label: string; className?: string }) {
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox="0 0 120 120" className={cx("art shrink-0", className)}>
      <ellipse cx="60" cy="112" rx="30" ry="4.5" fill="#5A4030" opacity="0.13" />
      <path d="M60 40 C51 26 37 25 31 30 C37 42 50 45 60 40 Z" fill="#86AE83" />
      <path d="M60 40 C51 32 41 30 34 31" stroke="#6C9468" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <path d="M60 40 C67 24 82 21 89 27 C83 40 70 45 60 40 Z" fill="#B3D1A8" />
      <path d="M60 40 C68 31 78 28 86 28" stroke="#8DB585" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <ellipse cx="60" cy="61" rx="25" ry="23" fill="#A9C7A1" />
      <ellipse cx="51" cy="51" rx="9" ry="5.5" fill="#FFFFFF" opacity="0.24" />
      <ellipse cx="51.5" cy="60" rx="2.7" ry="3.3" fill="#2E3B2C" />
      <ellipse cx="68.5" cy="60" rx="2.7" ry="3.3" fill="#2E3B2C" />
      <circle cx="52.4" cy="58.8" r="0.95" fill="#FFFFFF" />
      <circle cx="69.4" cy="58.8" r="0.95" fill="#FFFFFF" />
      <path d="M54 67 Q60 72 66 67" stroke="#2E3B2C" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <circle cx="45" cy="66" r="4.2" fill="#EE9F86" opacity="0.55" />
      <circle cx="75" cy="66" r="4.2" fill="#EE9F86" opacity="0.55" />
      <path d="M39 86 H81 L76.5 107 Q75.8 110 72.8 110 H47.2 Q44.2 110 43.5 107 Z" fill="#DE977C" />
      <rect x="34" y="78" width="52" height="11" rx="5" fill="#CF8467" />
      <path d="M46 96 Q60 100 74 96" stroke="#F3C1AD" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.85" />
      <ellipse cx="42" cy="79" rx="5" ry="3.6" fill="#9BBE93" />
      <ellipse cx="78" cy="79" rx="5" ry="3.6" fill="#9BBE93" />
      <circle cx="99" cy="22" r="3" fill="#F6C85F" />
      <circle cx="107" cy="36" r="2" fill="#F6C85F" opacity="0.8" />
      <path d="M12 48 C16 42 23 41 26 43 C23 49 17 51 12 48 Z" fill="#B3D1A8" />
      <path d="M100 72 C102.5 68 107 67.5 109 68.8 C107 72.8 103 73.8 100 72 Z" fill="#E9B8A4" />
    </svg>
  );
}
