import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { currentSessionToken, getAccount } from "@/lib/auth";
import { logEvent } from "@/lib/recovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST: signs this account out on every other phone (Settings → Account and security). This phone stays signed in. */
export async function POST() {
  const user = await getAccount();
  if (!user) return NextResponse.json({ code: "signin", error: "Please sign in" }, { status: 401 });
  const token = await currentSessionToken();
  const r = await prisma.session.deleteMany({ where: { userId: user.id, ...(token ? { token: { not: token } } : {}) } });
  await logEvent(user.id, "signed_out_others");
  return NextResponse.json({ ok: true, ended: r.count });
}
