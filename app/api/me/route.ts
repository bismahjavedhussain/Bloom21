import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAccount, getSessionUser, LEGACY_SESSION_COOKIE, SESSION_COOKIE } from "@/lib/auth";
import { deleteAccount } from "@/lib/account";
import { cityInfo } from "@/lib/geo";
import { parseBornMonth } from "@/lib/community-tag";

export const runtime = "nodejs";
// No "health_worker": that comes only with a staff account (lib/staff.ts), never from a family's own profile.
const RELATIONSHIPS = ["mother", "father", "grandparent", "other"];

/**
 * PATCH {name?, city?, relationship?, childSex?, childBorn?, install?}: the signed-in user's own profile. Roles can't be
 * changed here. childSex/childBorn are the community tag (lib/community-tag.ts): "male" | "female", and "YYYY-MM".
 * install: "dismissed" (the ✕ on the add-to-home-screen card) or "installed" (opened from the home screen, or the
 * browser reported an install; kept from the first time): lib/install-card.ts decides when the card shows.
 */
export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ code: "signed_out", error: "Please sign in" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const data: { name?: string; city?: string | null; relationship?: string | null; childSex?: string | null; childBorn?: string | null; installedAt?: Date; installDismissedAt?: Date } = {};
  if (body.install === "dismissed") data.installDismissedAt = new Date();
  if (body.install === "installed" && !user.installedAt) data.installedAt = new Date();
  if (body.childSex !== undefined) data.childSex = body.childSex === "male" || body.childSex === "female" ? body.childSex : null;
  if (body.childBorn !== undefined) {
    const born = parseBornMonth(body.childBorn);
    if (body.childBorn && !born) return NextResponse.json({ code: "bad_born", error: "Birth month must be YYYY-MM, not in the future" }, { status: 400 });
    data.childBorn = born;
  }
  if (body.name !== undefined) {
    const name = String(body.name).replace(/\s+/g, " ").trim().slice(0, 80);
    if (!name) return NextResponse.json({ code: "bad_name", error: "Name required" }, { status: 400 });
    data.name = name;
  }
  if (body.city !== undefined) {
    const raw = String(body.city || "").trim().slice(0, 60);
    data.city = raw ? cityInfo(raw)?.name ?? raw : null;
  }
  if (body.relationship !== undefined) data.relationship = RELATIONSHIPS.includes(body.relationship) ? body.relationship : null;
  const u = await prisma.user.update({ where: { id: user.id }, data });
  return NextResponse.json({ ok: true, user: { name: u.name, city: u.city, relationship: u.relationship } });
}

/**
 * DELETE {confirm: "delete"}: deletes the signed-in account and its data (lib/account.ts says exactly what)
 * and signs out. The confirm word stops a stray request from doing it.
 */
export async function DELETE(req: NextRequest) {
  const user = await getAccount(); // also an account without a membership (lib/membership.ts)
  if (!user) return NextResponse.json({ code: "signed_out", error: "Please sign in" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (body?.confirm !== "delete") return NextResponse.json({ code: "confirm", error: "Confirmation missing" }, { status: 400 });
  const r = await deleteAccount(user.id);
  if (!r.ok) {
    const status = r.code === "demo_account" ? 403 : 404;
    return NextResponse.json({ code: r.code, error: r.code === "demo_account" ? "Shared demo accounts can't be deleted" : "No account" }, { status });
  }
  const res = NextResponse.json(r);
  for (const name of [SESSION_COOKIE, "b21_fresh", LEGACY_SESSION_COOKIE]) res.cookies.delete(name);
  return res;
}
