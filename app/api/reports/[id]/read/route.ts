import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { findReport, findingRows, publicReport, testDateOf } from "@/lib/reports";
import { readReportImage, readReportPdf } from "@/lib/reports/extract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 240;

const fail = (code: string, error: string, status: number) => NextResponse.json({ error, code }, { status });
const busy = new Set<string>(); // one reading per report at a time (a double tap must not run the model twice)

/**
 * POST: Sage reads the report's photo or PDF and proposes the results. Nothing is "saved" here: the report goes
 * to "review", and the parent checks every value (PATCH /api/reports/[id]). Re-reading replaces the proposal.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in", 401);
  const { id } = await params;
  const r = await findReport(user, id);
  if (!r) return fail("not_found", "Not found", 404);
  if (!r.bytes || !r.mime) return fail("no_file", "This report has no photo or PDF", 400);
  if (r.status === "saved") return fail("saved", "This report is already saved", 409);
  if (busy.has(id)) return fail("busy", "Already reading", 409);
  busy.add(id);
  try {
    // A scan is read page by page (about a minute each): the progress is kept on the report ("page:2/3"), so the
    // app can show it while this request is still running.
    const out = r.mime === "application/pdf"
      ? await readReportPdf(r.bytes, (page, pages) => prisma.report.update({ where: { id }, data: { readNote: `page:${page}/${pages}` } }).catch(() => null))
      : await readReportImage(`data:${r.mime};base64,${Buffer.from(r.bytes).toString("base64")}`);
    const rep = out.report;
    const rows = rep ? findingRows(rep.results.map((x) => ({ section: x.section, name: x.name, value: x.value, unit: x.unit, refRange: x.range, labFlag: x.labFlag, source: "read" as const }))) : [];
    const date = rep?.date ? testDateOf(rep.date) : null;
    const updated = await prisma.$transaction(async (tx) => {
      await tx.finding.deleteMany({ where: { reportId: id } });
      if (rows.length) await tx.finding.createMany({ data: rows.map((f) => ({ ...f, reportId: id })) });
      return tx.report.update({
        where: { id },
        data: {
          status: "review", readNote: out.note, readMs: out.ms,
          ...(rep ? { kind: rep.kind, title: rep.title, lab: rep.lab, impression: rep.impression, ...(date ? { testDate: date } : {}) } : {}),
        },
        include: { findings: { orderBy: { position: "asc" } } },
      });
    });
    return NextResponse.json({ report: publicReport(updated) });
  } finally {
    busy.delete(id);
  }
}
