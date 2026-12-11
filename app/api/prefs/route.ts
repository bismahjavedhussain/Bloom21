import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { LANG_COOKIE, ONE_YEAR, TEXT_COOKIE, THEME_COOKIE, THEMES, parseLangs, serializeLangs } from "@/lib/i18n";
import { TEXT_SCALES } from "@/lib/i18n/server";

export const runtime = "nodejs";

/**
 * POST { langs?: "en.roman" | Lang[], theme?: "system"|"light"|"dark"|"night", text?: "100"|"112"|"125"|"140" }
 * Saves display preferences as cookies set by the server: Safari keeps cookies set by page scripts for only
 * 7 days, which would make families re-pick their language every week. The language cookie is readable by
 * scripts, so the offline page can use it. For a signed-in user the languages are also saved on the profile.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const res = NextResponse.json({ ok: true });
  const opts = { path: "/", sameSite: "lax" as const, maxAge: ONE_YEAR, secure: process.env.NODE_ENV === "production" };

  if (body.langs !== undefined) {
    const langs = parseLangs(Array.isArray(body.langs) ? body.langs.join(".") : String(body.langs));
    if (!langs) return NextResponse.json({ error: "bad_langs" }, { status: 400 });
    res.cookies.set(LANG_COOKIE, serializeLangs(langs), { ...opts, httpOnly: false });
    const user = await getSessionUser();
    if (user) await prisma.user.update({ where: { id: user.id }, data: { language: langs.join(",") } });
  }
  if (body.theme !== undefined) {
    if (!(THEMES as string[]).includes(body.theme)) return NextResponse.json({ error: "bad_theme" }, { status: 400 });
    res.cookies.set(THEME_COOKIE, body.theme, { ...opts, httpOnly: false });
  }
  if (body.text !== undefined) {
    if (!(String(body.text) in TEXT_SCALES)) return NextResponse.json({ error: "bad_text" }, { status: 400 });
    res.cookies.set(TEXT_COOKIE, String(body.text), { ...opts, httpOnly: false });
  }
  return res;
}
