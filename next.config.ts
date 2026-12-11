import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
