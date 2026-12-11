import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { findAppointment, toICS } from "@/lib/appointments";
import { SPECIALTY_LABEL } from "@/lib/doctors/specialties";
import { tx } from "@/lib/i18n";
import { getLangs } from "@/lib/i18n/server";
import { S } from "@/lib/i18n/strings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET: the appointment as a calendar file (one hour, reminder the day before), in the family's languages. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in", code: "signin" }, { status: 401 });
  const { id } = await params;
  const a = await findAppointment(user, id);
  if (!a) return NextResponse.json({ error: "Appointment not found", code: "not_found" }, { status: 404 });
  const langs = await getLangs();
  const label = SPECIALTY_LABEL[a.specialty] ? tx(SPECIALTY_LABEL[a.specialty], langs) : tx(S.doctors.otherDoctor, langs);
  const who = a.child?.name ? ` (${a.child.name})` : "";
  const body = toICS(a, `${label}${who} · ${a.placeName}`, `${tx(S.doctors.bringReminder, langs, "\n")}\n\nBloom 21`);
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="bloom21-appointment.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
