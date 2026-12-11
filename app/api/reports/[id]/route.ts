import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { ReportSave, findReport, findingRows, publicReport, testDateOf } from "@/lib/reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (code: string, error: string, status: number) => NextResponse.json({ error, code }, { status });

/** GET: one report with its results (parents of the child only). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in", 401);
  const r = await findReport(user, (await params).id);
  if (!r) return fail("not_found", "Not found", 404);
  return NextResponse.json({ report: publicReport(r) });
}

/**
 * PATCH {title, lab, kind, testDate, careTaskId, impression, findings[]}: the parent saves what they checked.
 * Only saved reports reach Sage. Flags are computed here from the values and the lab's ranges, never taken from
 * the browser. Linking a pending checkup marks it done on the test date.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in", 401);
  const { id } = await params;
  const r = await findReport(user, id);
  if (!r) return fail("not_found", "Not found", 404);
  const parsed = ReportSave.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join(", "), code: "invalid", fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0])))] }, { status: 400 });
  }
  const d = parsed.data;
  const testDate = testDateOf(d.testDate);
  if (!testDate) return NextResponse.json({ error: "Bad date", code: "bad_date", fields: ["testDate"] }, { status: 400 });
  let task: { id: string; status: string } | null = null;
  if (d.careTaskId) {
    task = await prisma.careTask.findFirst({ where: { id: d.careTaskId, childId: r.childId }, select: { id: true, status: true } });
    if (!task) return fail("bad_task", "Checkup not found", 400);
  }
  const rows = findingRows(d.findings);
  const { updated, taskDone } = await prisma.$transaction(async (tx) => {
    await tx.finding.deleteMany({ where: { reportId: id } });
    if (rows.length) await tx.finding.createMany({ data: rows.map((f) => ({ ...f, reportId: id })) });
    let taskDone = false;
    if (task && task.status !== "done") {
      await tx.careTask.update({ where: { id: task.id }, data: { status: "done", completedAt: testDate } });
      taskDone = true;
    }
    const updated = await tx.report.update({
      where: { id },
      data: { status: "saved", savedAt: r.savedAt ?? new Date(), title: d.title, lab: d.lab, kind: d.kind, testDate, careTaskId: task?.id ?? null, impression: d.impression },
      include: { findings: { orderBy: { position: "asc" } } },
    });
    return { updated, taskDone };
  });
  return NextResponse.json({ report: publicReport(updated), taskDone });
}

/** DELETE: removes the report, its file and its results. A checkup it ticked off stays done (the visit happened). */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in", 401);
  const { id } = await params;
  if (!(await findReport(user, id))) return fail("not_found", "Not found", 404);
  await prisma.report.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
