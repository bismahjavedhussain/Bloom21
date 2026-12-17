import { NextResponse, type NextRequest } from "next/server";

/**
 * Bloom 21 entry gates. They check cookies only (no database here); the pages verify the session itself.
 *   no languages chosen yet → /welcome  (the first screen)
 *   no session              → /join     (sign up / sign in)
 *   "/"                     → /sage, or the first gate that applies
 * Public, always reachable without an account and offline: /emergency, /breathing, /voice-check, /welcome, /join.
 * Also public (Google Play links to them): /privacy and /delete-account. And /opengraph-image, the picture of a shared
 * link's card (app/opengraph-image.tsx): WhatsApp and others fetch it without any cookies.
 * Static files (anything with a dot: sw.js, offline.html, manifest, icons), /api and /_next never pass through here,
 * so the service worker and the offline page can never be redirected.
 * Sliding sign-in: once a day the session cookie is re-issued with a fresh one-year lifetime.
 */
// /forgot-pin, /reset-pin and /verify-email: a forgotten PIN and the links in recovery emails (lib/recovery.ts).
const PUBLIC = ["/emergency", "/breathing", "/voice-check", "/welcome", "/join", "/privacy", "/delete-account", "/opengraph-image", "/forgot-pin", "/reset-pin", "/verify-email"];
const ONE_YEAR = 365 * 86400;

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const prod = process.env.NODE_ENV === "production";
  const hasLangs = !!req.cookies.get("b21_langs")?.value;
  const legacy = req.cookies.get("umeed_session")?.value;
  const session = req.cookies.get("b21_session")?.value || legacy;
  const isPublic = PUBLIC.some((p) => pathname === p || pathname.startsWith(p + "/"));
  const go = (to: string) => NextResponse.redirect(new URL(to, req.url));
  const next = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;

  let res: NextResponse;
  if (isPublic) res = NextResponse.next();
  else if (!session) res = go((hasLangs ? "/join" : "/welcome") + next);
  else if (pathname === "/") res = go("/sage");
  // A session without the language cookie (e.g. an iPhone home-screen app has its own cookie jar) passes:
  // the page falls back to the languages saved on the profile.
  else res = NextResponse.next();

  if (session && !req.cookies.get("b21_fresh")) {
    const opts = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: prod };
    res.cookies.set("b21_session", session, { ...opts, maxAge: ONE_YEAR });
    // this phone's key to the family's sealed chats (lib/chatkey.ts) lives exactly as long as the session
    const chatKey = req.cookies.get("b21_ck")?.value;
    if (chatKey) res.cookies.set("b21_ck", chatKey, { ...opts, maxAge: ONE_YEAR });
    res.cookies.set("b21_fresh", "1", { ...opts, maxAge: 86400 });
    if (legacy) res.cookies.delete("umeed_session");
  }
  return res;
}

export const config = { matcher: ["/((?!api|_next|.*\\..*).*)"] };
