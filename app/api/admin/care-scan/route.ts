import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { scanRegistry } from "@/lib/care/navigator";
import { isTeam } from "@/lib/partners";

export const runtime = "nodejs";

/** POST: scans the whole registry and queues call-backs for high-risk children. Bloom 21's staff only (not partners). */
export async function POST() {
  const user = await getSessionUser();
  if (!user || !isTeam(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const r = await scanRegistry({ createCallbacks: true });
  return NextResponse.json({ reminders: r.length, highRisk: r.filter((x) => x.risk === "high").length });
}
