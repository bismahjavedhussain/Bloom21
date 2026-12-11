import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { ApptPatch, findAppointment, publicAppointment } from "@/lib/appointments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (code: string, error: string, status: number) => NextResponse.json({ error, code }, { status });

/** PATCH {status?, startsAt?, placeName?, note?}: mark done or cancelled, or correct the details. Someone else's appointment is "not found". */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in", 401);
  const { id } = await params;
  const a = await findAppointment(user, id);
  if (!a) return fail("not_found", "Appointment not found", 404);
  const parsed = ApptPatch.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return fail("invalid", parsed.error.issues.map((i) => i.message).join(", "), 400);
  const d = parsed.data;
  const updated = await prisma.appointment.update({
    where: { id: a.id },
    data: { ...(d.status ? { status: d.status } : {}), ...(d.startsAt ? { startsAt: new Date(d.startsAt) } : {}), ...(d.placeName ? { placeName: d.placeName } : {}), ...(d.note !== undefined ? { note: d.note || null } : {}) },
    include: { child: { select: { name: true } } },
  });
  return NextResponse.json({ appointment: publicAppointment(updated, user.id) });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in", 401);
  const { id } = await params;
  const a = await findAppointment(user, id);
  if (!a) return fail("not_found", "Appointment not found", 404);
  await prisma.appointment.delete({ where: { id: a.id } });
  return NextResponse.json({ ok: true });
}
