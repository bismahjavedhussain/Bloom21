import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { scanRegistry } from "@/lib/care/navigator";

export const runtime = "nodejs";

export async function POST() {
  const user = await getSessionUser();
  if (!user || user.role === "parent") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const r = await scanRegistry({ createCallbacks: true });
  return NextResponse.json({ reminders: r.length, highRisk: r.filter((x) => x.risk === "high").length });
}
