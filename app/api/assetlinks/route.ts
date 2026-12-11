import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Served at /.well-known/assetlinks.json (rewrite in next.config.ts). It tells Android that the Bloom 21 app on
 * Google Play belongs to this website, so the app opens it full screen with no browser bar (a Trusted Web Activity).
 *   ANDROID_PACKAGE_NAME   the app id chosen when building it, e.g. org.bloom21.app
 *   ANDROID_CERT_SHA256    the signing key's SHA-256 fingerprint(s), comma-separated "AB:CD:…". Add BOTH the upload
 *                          key's and the one in Play Console → App integrity (Google re-signs the app).
 * Without them it answers [] (a valid empty list): the site still works, the app would show a browser bar.
 * docs/PLAY_STORE.md has the steps.
 */
export function GET() {
  const pkg = process.env.ANDROID_PACKAGE_NAME?.trim();
  const prints = (process.env.ANDROID_CERT_SHA256 || "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));
  const body = pkg && prints.length
    ? [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: pkg, sha256_cert_fingerprints: prints } }]
    : [];
  return NextResponse.json(body, { headers: { "Cache-Control": "public, max-age=3600" } });
}
