import { ImageResponse } from "next/og";
import { MARK, MARK_HEX, PETAL_OPACITY, PETAL_TURNS } from "@/components/ui/brandMark";

/** The card WhatsApp, Facebook and others show for a shared Bloom 21 link (1200×630). */
export const alt = "Bloom 21: support for families of children with Down syndrome in Pakistan";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 64, padding: "0 88px", background: "#FDFBF6" }}>
        {/* The Bloom 21 mark (components/ui/brandMark.ts) */}
        <svg width="300" height="300" viewBox="0 0 64 64">
          <path d={MARK.leaves} fill={MARK_HEX.leaves} />
          {PETAL_TURNS.map((t, i) => (
            <ellipse key={t} cx={MARK.petal.cx} cy={MARK.petal.cy} rx={MARK.petal.rx} ry={MARK.petal.ry} fill={MARK_HEX.petals[i % 2]}
              opacity={PETAL_OPACITY} transform={`rotate(${t} ${MARK.pivot.x} ${MARK.pivot.y})`} />
          ))}
          <circle cx={MARK.centre.cx} cy={MARK.centre.cy} r={MARK.centre.r} fill={MARK_HEX.centre} stroke="#FDFBF6" strokeWidth={MARK.ring} />
        </svg>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ fontSize: 104, fontWeight: 800, color: "#1F3A5F", letterSpacing: -2 }}>Bloom 21</div>
          <div style={{ marginTop: 12, fontSize: 42, lineHeight: 1.25, color: "#3E6B48" }}>Support for families of children with Down syndrome in Pakistan</div>
          <div style={{ marginTop: 28, fontSize: 28, lineHeight: 1.4, color: "#5A6B7D" }}>Answers in Urdu and English · Parent community · Checkup plans · Doctors near you</div>
        </div>
      </div>
    ),
    size,
  );
}
