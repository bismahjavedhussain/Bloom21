import { cx } from "@/components/ui/cx";

const LEAF_COLOURS = ["#7FA97B", "#A9C7A1", "#8DB585", "#B3D1A8"];

/**
 * The growth garden's picture (MASTER.md v3): a young plant with one leaf per checkup done (up to 8 drawn) and one
 * bud per checkup coming up (up to 3). Progress as growth, never a score or a percentage. With no leaves yet it
 * is a small sprout, so the picture is never empty.
 */
export function GardenPlant({ leaves, buds, size = 124, label, className }: { leaves: number; buds: number; size?: number; label: string; className?: string }) {
  const n = Math.min(leaves, 8);
  const top = n ? 106 - (n - 1) * 9 - 20 : 92;
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox="0 0 140 140" className={cx("art shrink-0", className)}>
      <circle cx="112" cy="26" r="14" fill="#FCF1D6" />
      <circle cx="112" cy="26" r="8" fill="#F6C85F" />
      <ellipse cx="70" cy="126" rx="48" ry="10" fill="#E2C9AE" />
      <ellipse cx="70" cy="123" rx="34" ry="6" fill="#D4B08D" />
      <path d={`M70 124 C67 112 72 ${Math.max(top + 30, 96)} 70 ${top}`} stroke="#6E9B6A" strokeWidth="4" fill="none" strokeLinecap="round" />
      {n === 0 && (
        <>
          <path d="M70 94 C62 92 57 86 57 80 C64 80 69 86 70 94 Z" fill="#A9C7A1" />
          <path d="M70 92 C78 90 83 84 83 78 C76 78 71 84 70 92 Z" fill="#B3D1A8" />
        </>
      )}
      {Array.from({ length: n }, (_, i) => {
        const y = 106 - i * 9;
        const fill = LEAF_COLOURS[i % LEAF_COLOURS.length];
        return i % 2 === 0
          ? <path key={i} d={`M69 ${y} C56 ${y} 46 ${y - 8} 44 ${y - 18} C57 ${y - 19} 66 ${y - 12} 69 ${y} Z`} fill={fill} />
          : <path key={i} d={`M71 ${y} C84 ${y} 94 ${y - 8} 96 ${y - 18} C83 ${y - 19} 74 ${y - 12} 71 ${y} Z`} fill={fill} />;
      })}
      {buds > 0 && <path d={`M70 ${top + 2} C64 ${top - 4} 65 ${top - 13} 70 ${top - 18} C75 ${top - 13} 76 ${top - 4} 70 ${top + 2} Z`} fill="#EBAA92" />}
      {buds > 1 && <><path d={`M70 ${top + 8} C64 ${top + 6} 59 ${top + 3} 56 ${top}`} stroke="#6E9B6A" strokeWidth="2.4" fill="none" strokeLinecap="round" /><ellipse cx="54" cy={top - 3} rx="4.5" ry="5.5" fill="#F6C85F" /></>}
      {buds > 2 && <><path d={`M70 ${top + 4} C76 ${top + 2} 81 ${top - 1} 84 ${top - 4}`} stroke="#6E9B6A" strokeWidth="2.4" fill="none" strokeLinecap="round" /><ellipse cx="86" cy={top - 7} rx="4.5" ry="5.5" fill="#F6C85F" /></>}
      <circle cx="24" cy="58" r="2.4" fill="#F6C85F" opacity="0.8" />
      <circle cx="30" cy="40" r="1.6" fill="#F6C85F" opacity="0.7" />
    </svg>
  );
}
