import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { ApptCreate, MAX_APPTS_PER_USER, appointmentsFor, childIdsFor, publicAppointment } from "@/lib/appointments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (code: string, error: string, status: number) => NextResponse.json({ error, code }, { status });

/** GET: the family's saved appointments, soonest first. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in", 401);
  return NextResponse.json({ appointments: (await appointmentsFor(user)).map((a) => publicAppointment(a, user.id)) });
}

/**
 * POST {placeName, specialty, startsAt, childId?, careTaskId?, facilityId?, note?}: saves an appointment the family booked
 * themselves. A child or checkup can only be linked if this user may open that child's record.
 */
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in", 401);
  const parsed = ApptCreate.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join(", "), code: "invalid", fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0])))] }, { status: 400 });
  const d = parsed.data;
  if ((await prisma.appointment.count({ where: { userId: user.id } })) >= MAX_APPTS_PER_USER) return fail("too_many", "Too many saved appointments", 429);

  let childId = d.childId || null;
  if (d.careTaskId) {
    const task = await prisma.careTask.findUnique({ where: { id: d.careTaskId }, select: { childId: true } });
    if (!task || (childId && task.childId !== childId)) return fail("bad_task", "Checkup not found", 400);
    childId = task.childId;
  }
  if (childId && !(await childIdsFor(user)).has(childId)) return fail("forbidden", "You can't add appointments for this child", 403);
  if (d.facilityId && !(await prisma.facility.findUnique({ where: { id: d.facilityId }, select: { id: true } }))) return fail("bad_facility", "Hospital not found", 400);

  const a = await prisma.appointment.create({
    data: { userId: user.id, childId, careTaskId: d.careTaskId || null, facilityId: d.facilityId || null, placeName: d.placeName, specialty: d.specialty, startsAt: new Date(d.startsAt), note: d.note || null },
    include: { child: { select: { name: true } } },
  });
  return NextResponse.json({ appointment: publicAppointment(a, user.id) });
}
