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

export const metadata: Metadata = {
  title: "Bloom 21",
  description: "Bloom 21: Sage, an Urdu and English AI companion, a parent community, the child registry and care plan, and the nearest doctors, for families of children with Down syndrome in Pakistan.",
  manifest: "/manifest.webmanifest",
  applicationName: "Bloom 21",
  appleWebApp: { capable: true, title: "Bloom 21", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }], apple: "/apple-touch-icon.png" },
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
