import { ImageResponse } from "next/og";

/** The card WhatsApp, Facebook and others show for a shared Bloom 21 link (1200×630). */
export const alt = "Bloom 21: support for families of children with Down syndrome in Pakistan";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PETALS = [0, 72, 144, 216, 288];

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 64, padding: "0 88px", background: "#FDFBF6" }}>
        {/* The Bloom 21 flower (public/icon.svg): five sky petals around a sunny centre */}
        <svg width="300" height="300" viewBox="0 0 64 64">
          {PETALS.map((r) => <ellipse key={r} cx="32" cy="17" rx="10.5" ry="15" fill="#86B6E3" opacity="0.92" transform={`rotate(${r} 32 32)`} />)}
          <circle cx="32" cy="32" r="9.5" fill="#F6C85F" stroke="#FDFBF6" strokeWidth="2" />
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
