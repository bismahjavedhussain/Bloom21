import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { REPORT_LIMITS, publicReport, reportChildIds, sniffReport, uploadAllowed } from "@/lib/reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (code: string, error: string, status: number) => NextResponse.json({ error, code }, { status });
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // the app sends photos resized (~0.2–0.6 MB); PDFs may be larger
const MAX_PER_CHILD = 300;

/** GET ?childId=: the child's reports, newest first (parents of the child only; others get 404). */
export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in", 401);
  const childId = req.nextUrl.searchParams.get("childId") || "";
  if (!(await reportChildIds(user)).has(childId)) return fail("not_found", "Not found", 404);
  const list = await prisma.report.findMany({
    where: { childId },
    include: { findings: { orderBy: { position: "asc" } } },
    orderBy: [{ testDate: "desc" }, { createdAt: "desc" }],
    take: 200,
  });
  return NextResponse.json({ reports: list.map(publicReport), consented: !!user.reportsConsentAt });
}

/**
 * POST multipart {childId, file?, consent?}: files a new report. With a photo or PDF it starts as "reading"
 * (POST /api/reports/[id]/read reads it); without a file the parent types the results ("review", typed).
 * The first report needs consent=yes. Files are checked by their bytes, not their name.
 */
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in", 401);
  const form = await req.formData().catch(() => null);
  if (!form) return fail("invalid", "Expected a form", 400);
  const childId = String(form.get("childId") || "");
  if (!(await reportChildIds(user)).has(childId)) return fail("not_found", "Not found", 404);

  if (!user.reportsConsentAt) {
    if (form.get("consent") !== "yes") return fail("consent", "Please agree to keep reports in Bloom 21 first", 403);
    await prisma.user.update({ where: { id: user.id }, data: { reportsConsentAt: new Date() } });
  }
  if (!uploadAllowed(user.id)) return fail("too_many", "Too many reports in a short time", 429);
  if ((await prisma.report.count({ where: { childId } })) >= MAX_PER_CHILD) return fail("too_many", "This child has too many reports", 429);

  const file = form.get("file");
  if (file && typeof file === "object" && "arrayBuffer" in file && file.size > 0) {
    if (file.size > REPORT_LIMITS.maxBytes) return fail("too_big", "The file is too large", 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mime = sniffReport(bytes);
    if (!mime) return fail("bad_file", "Not a photo or PDF", 400);
    if (mime !== "application/pdf" && bytes.length > MAX_IMAGE_BYTES) return fail("too_big", "The photo is too large", 413);
    const r = await prisma.report.create({
      data: { childId, createdById: user.id, status: "reading", mime, bytes, sizeBytes: bytes.length },
      include: { findings: true },
    });
    return NextResponse.json({ report: publicReport(r) });
  }
  const r = await prisma.report.create({
    data: { childId, createdById: user.id, status: "review", readNote: "typed" },
    include: { findings: true },
  });
  return NextResponse.json({ report: publicReport(r) });
}
