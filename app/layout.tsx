import type { Metadata, Viewport } from "next";
import { Noto_Naskh_Arabic, Noto_Nastaliq_Urdu, Nunito } from "next/font/google";
import "./globals.css";
import { RegisterSW } from "@/components/RegisterSW";
import { OfflineBanner } from "@/components/OfflineBanner";
import { LangProvider } from "@/components/i18n/LangProvider";
import { getLangs, getTextSize, getTheme, TEXT_SCALES, THEME_COLORS } from "@/lib/i18n/server";
import { LANG_META, primaryLang } from "@/lib/i18n";

// Warm home companion (MASTER.md v3): Nunito, rounded and friendly, for English and Roman Urdu. Urdu: Noto Naskh
// Arabic for labels and buttons (clear at small sizes), Noto Nastaliq Urdu for reading. All served by the app itself.
const nunito = Nunito({ subsets: ["latin"], variable: "--font-nunito", display: "swap" });
const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600", "700"], variable: "--font-naskh", display: "swap" });
const nastaliq = Noto_Nastaliq_Urdu({ subsets: ["arabic"], weight: ["400", "600", "700"], variable: "--font-nastaliq", display: "swap" });

// The link card WhatsApp and others show for a shared link: app/opengraph-image.tsx, with this title and text.
// SITE_URL: the public address (a custom domain later); absolute links in the card are built from it.
const DESCRIPTION = "Support for families of children with Down syndrome in Pakistan: answers in Urdu and English, a parent community, checkup plans and doctors near you.";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || "https://bloom21.onrender.com"),
  title: "Bloom 21",
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: "Bloom 21", title: "Bloom 21", description: DESCRIPTION, locale: "en_PK", alternateLocale: ["ur_PK"] },
  twitter: { card: "summary_large_image", title: "Bloom 21", description: DESCRIPTION },
  manifest: "/manifest.webmanifest",
  applicationName: "Bloom 21",
  appleWebApp: { capable: true, title: "Bloom 21", statusBarStyle: "default" },
  // ?v=: installed apps only fetch icons whose address changes (Chrome 144+); bump it with the icons (scripts/brand-icons.ts)
  icons: { icon: [{ url: "/favicon.ico?v=2", sizes: "16x16 32x32 48x48" }, { url: "/icon.svg?v=2", type: "image/svg+xml" }], apple: "/apple-touch-icon.png?v=2" },
  formatDetection: { telephone: false },
};

export async function generateViewport(): Promise<Viewport> {
  const theme = await getTheme();
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover", // lets bars use the iPhone safe areas
    // The phone's status bar: a theme the parent chose wins; "system" follows the phone.
    themeColor: theme === "system"
      ? [{ media: "(prefers-color-scheme: light)", color: THEME_COLORS.light }, { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark }]
      : THEME_COLORS[theme],
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [langs, theme, textSize] = await Promise.all([getLangs(), getTheme(), getTextSize()]);
  const first = LANG_META[primaryLang(langs)];
  return (
    // The font variables sit on <html>, so :root can build --font-sans / --font-urdu from them (globals.css).
    <html lang={first.htmlLang} dir={first.dir} data-theme={theme === "system" ? undefined : theme}
      className={`${nunito.variable} ${naskh.variable} ${nastaliq.variable}`}
      style={{ ["--text-scale" as string]: TEXT_SCALES[textSize] }} suppressHydrationWarning>
      <body>
        <LangProvider langs={langs}>
          <RegisterSW />
          <OfflineBanner />
          {children}
        </LangProvider>
      </body>
    </html>
  );
}
