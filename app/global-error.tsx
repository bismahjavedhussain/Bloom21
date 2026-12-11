"use client";
import "./globals.css";

/**
 * The last resort, when the app's own frame failed to load (no language or theme is known here): both languages,
 * a way to reload, the emergency page and Rescue 1122. Plain markup on purpose: nothing here may fail too.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", background: "#FDFBF6", color: "#1f3a5f", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ maxWidth: 360, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>Something went wrong</h1>
          <p lang="ur" dir="rtl" style={{ fontSize: 22, margin: "0 0 16px" }}>کچھ غلط ہو گیا</p>
          <p style={{ margin: "0 0 4px", color: "#4a5a6a" }}>Please try again. In an emergency, call 1122.</p>
          <p lang="ur" dir="rtl" style={{ margin: "0 0 20px", color: "#4a5a6a" }}>دوبارہ کوشش کریں۔ ایمرجنسی میں 1122 پر کال کریں۔</p>
          <button type="button" onClick={reset} style={{ width: "100%", minHeight: 48, borderRadius: 999, border: 0, background: "#3e6b48", color: "#fff", fontSize: 17, fontWeight: 700 }}>
            Try again · دوبارہ کوشش کریں
          </button>
          <a href="tel:1122" style={{ display: "block", marginTop: 10, minHeight: 48, lineHeight: "48px", borderRadius: 999, background: "#c9483d", color: "#fff", fontWeight: 700, textDecoration: "none" }}>
            Call 1122 · 1122 پر کال کریں
          </a>
          <a href="/emergency" style={{ display: "block", marginTop: 10, color: "#2f6db5", fontWeight: 600 }}>Emergency help · ایمرجنسی مدد</a>
        </main>
      </body>
    </html>
  );
}
