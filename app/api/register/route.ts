import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUser, normalizePhone, childrenForUser } from "@/lib/auth";
import { tasksForChild } from "@/lib/care/schedule";

export const runtime = "nodejs";

const Schema = z.object({
  childName: z.string().max(80).optional().nullable(),
  dateOfBirth: z.string().refine((s) => !isNaN(Date.parse(s)), "Invalid date of birth"),
  sex: z.enum(["male", "female", "unknown"]),
  birthFacility: z.string().max(120).optional().nullable(),
  city: z.string().max(60).optional().nullable(),
  district: z.string().min(2, "District is required").max(60),
  province: z.string().min(2, "Province is required").max(60),
  diagnosisStatus: z.enum(["suspected", "confirmed_karyotype"]),
  karyotypeType: z.string().optional().nullable(),
  knownConditions: z.array(z.string()).default([]),
  motherName: z.string().min(2, "Mother's name is required").max(80),
  guardianName: z.string().min(2, "Guardian name is required").max(80),
  guardianPhone: z.string(),
  relationship: z.enum(["mother", "father", "other"]),
  literacy: z.enum(["reads", "voice_only", "unknown"]).default("unknown"),
  consent: z.literal(true, { message: "Parent consent is required" }),
  force: z.boolean().optional(),
});

const fail = (code: string, error: string, status: number, extra: Record<string, unknown> = {}) => NextResponse.json({ error, code, ...extra }, { status });

/**
 * POST: registers a child, creates the checkup plan, and queues a follow-up call for a baby under 3 months.
 * Signed-in only. Errors carry a `code` so the screen can explain them in the family's languages.
 * A possible duplicate (same guardian phone, date of birth within 2 days) answers 409. The existing record is
 * identified only to someone allowed to open it: otherwise anyone could test a phone number and a birth date to
 * learn that a family has a child with Down syndrome.
 */
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return fail("signin", "Please sign in to register a child", 401);
  const parsed = Schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return fail("invalid", parsed.error.issues.map((i) => i.message).join(", "), 400, { fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0])))] });
  }
  const d = parsed.data;
  const phone = normalizePhone(d.guardianPhone);
  if (!phone) return fail("bad_phone", "Enter a valid Pakistani mobile number (03XXXXXXXXX)", 400, { fields: ["guardianPhone"] });
  const dob = new Date(d.dateOfBirth);
  if (dob > new Date()) return fail("future_dob", "Date of birth cannot be in the future", 400, { fields: ["dateOfBirth"] });

  // Duplicate detection: same guardian phone + DOB (±2 days) + mother name.
  if (!d.force) {
    const dupes = await prisma.child.findMany({
      where: {
        dateOfBirth: { gte: new Date(dob.getTime() - 2 * 86400000), lte: new Date(dob.getTime() + 2 * 86400000) },
        guardians: { some: { phone } },
      },
    });
    const dup = dupes.find((c) => c.motherName.trim().toLowerCase() === d.motherName.trim().toLowerCase()) || dupes[0];
    if (dup) {
      const canOpen = (await childrenForUser(user)).some((c) => c.id === dup.id);
      return NextResponse.json({ duplicate: canOpen ? { id: dup.id, registryNo: dup.registryNo } : { hidden: true }, code: "duplicate" }, { status: 409 });
    }
  }

  const year = dob.getFullYear();
  const existingUser = await prisma.user.findUnique({ where: { phone } });

  // Sequential registry number; retry on the (rare) unique collision.
  let child: Awaited<ReturnType<typeof prisma.child.create>> | null = null;
  let registryNo = "";
  for (let attempt = 0; attempt < 6 && !child; attempt++) {
    const n = (await prisma.child.count()) + 1 + attempt;
    registryNo = `DS-PK-${year}-${String(n).padStart(6, "0")}`;
    try {
      child = await prisma.child.create({
        data: {
          registryNo, name: d.childName || null, dateOfBirth: dob, sex: d.sex, birthFacility: d.birthFacility || null,
          city: d.city || null, district: d.district, province: d.province, diagnosisStatus: d.diagnosisStatus,
          karyotypeType: d.karyotypeType || null, knownConditions: JSON.stringify(d.knownConditions), motherName: d.motherName,
          registeredById: user.id, registeredByRole: user.role,
          // Registered by a partner's health worker or one of its families: that partner follows the child up.
          partner: user.role === "partner_worker" || user.role === "parent" ? user.partner ?? null : null,
          guardians: { create: { name: d.guardianName, phone, relationship: d.relationship, literacy: d.literacy, consentAt: new Date(), userId: existingUser?.id || (user.role === "parent" && user.phone === phone ? user.id : null) } },
        },
      });
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e;
    }
  }
  if (!child) return fail("no_number", "Could not allocate a registry number, please try again", 500);
  await prisma.careTask.createMany({ data: tasksForChild(dob).map((t) => ({ ...t, childId: child.id })) });

  // Newborns with a known heart defect or no echo yet are flagged for a health-worker follow-up call.
  const ageDays = (Date.now() - dob.getTime()) / 86400000;
  if (ageDays < 90) {
    await prisma.callback.create({
      data: { childId: child.id, phone, priority: d.knownConditions.includes("heart_defect") ? "urgent" : "high", reason: "New registration: confirm echocardiogram, thyroid and feeding checks are arranged; introduce Sage (Bloom 21) by voice." },
    });
  }
  return NextResponse.json({ ok: true, id: child.id, registryNo });
}
