import type { NextConfig } from "next";

/**
 * Security headers on every response (2026-12-16). Everything the app loads comes from its own address: no outside
 * scripts, fonts (next/font serves them), images or frames. So the policy below only allows "self", plus what the
 * app makes on the phone itself: data:/blob: pictures, recordings and video replays. Next.js puts small inline
 * scripts in each page, hence 'unsafe-inline'; development adds 'unsafe-eval' and the hot-reload WebSocket.
 * Camera and microphone (photos, voice, the breathing video) and location (Doctors → near me, ranked on the phone)
 * are allowed for this site only. Strict-Transport-Security only in production (browsers ignore it over http).
 */
const prod = process.env.NODE_ENV === "production";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${prod ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${prod ? "" : " ws: wss:"}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  // Links out (sources, hospitals, WhatsApp) get only our address, never a page's path or query (a reset link's secret).
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=(), serial=(), bluetooth=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(prod ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false, // don't announce the framework
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // Pages only: an API answer sets its own policy where it matters, e.g. a parent's report file is sent with
      // "sandbox" so an uploaded file can never run as a page (app/api/reports/[id]/file), and a header here would
      // replace that one.
      { source: "/:path((?!api/).*)", headers: [{ key: "Content-Security-Policy", value: CSP }] },
    ];
  },
  // A production build for offline/PWA testing goes to .next-prod (npm run prod:test), so it never clobbers the dev server's .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // msedge-tts uses the `ws` WebSocket client; bundling it breaks its optional native helpers
  // ("bufferUtil.mask is not a function"), so load these with Node's require instead.
  serverExternalPackages: ["msedge-tts", "ws", "@prisma/client"],
  // Old addresses from before the Bloom 21 redesign (bookmarks, installed apps, links in old messages).
  // Query strings such as ?q= are carried over.
  async redirects() {
    return [
      { source: "/assistant", destination: "/sage", permanent: false },
      { source: "/register", destination: "/child/new", permanent: false },
      { source: "/my", destination: "/child", permanent: false },
      { source: "/login", destination: "/join", permanent: false },
    ];
  },
  // The Google Play app (Trusted Web Activity) checks this file to open the site without a browser bar.
  async rewrites() {
    return [{ source: "/.well-known/assetlinks.json", destination: "/api/assetlinks" }];
  },
};

export default nextConfig;
