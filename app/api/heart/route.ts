import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUser, childrenForUser } from "@/lib/auth";
import { ageInMonths } from "@/lib/care/schedule";
import { assessHeart, nextCheck, HEART_DANGERS, HEART_SIGNS, LIMITS, type HeartDangerId, type HeartInput, type HeartSignId } from "@/lib/heart";
import { hasHeartCondition, heartHistory, heartWatch, queueHeartCall } from "@/lib/heart-log";
import { measuredTime } from "@/lib/measured";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (code: string, status: number) => NextResponse.json({ error: code, code }, { status });

const Check = z.object({
  id: z.string().regex(/^[\w-]{8,60}$/).optional(), // made on the phone: a check that is sent twice is saved once
  childId: z.string().min(1).max(60),
  asleep: z.boolean(),
  bpm: z.number().min(1).max(200).nullable().default(null),
  by: z.enum(["video", "parent"]).default("video"),
  sure: z.number().min(0).max(1).nullable().default(null), // the video model's sureness
  signs: z.array(z.string().max(30)).max(20).default([]),
  dangers: z.array(z.string().max(30)).max(20).default([]),
  fever: z.boolean().default(false),
  weightKg: z.number().min(0.4).max(60).nullable().default(null),
  measuredAt: z.string().max(40).nullable().default(null), // set when the check was done offline and sent later
});

/** The child, when this person may see it and the heart watch is offered at the child's age. */
async function findChild(childId: string) {
  const user = await getSessionUser();
  if (!user) return { refused: fail("signin", 401) } as const;
  const child = heartWatch() === "off" ? undefined : (await childrenForUser(user)).find((c) => c.id === childId);
  return child ? ({ user, child } as const) : ({ refused: fail("not_found", 404) } as const);
}

/**
 * POST: save one check. The decision is made HERE, from what was counted and ticked and the child's earlier checks; the
 * phone decides by itself only when it has no internet, and this decides again when the check arrives.
 */
export async function POST(req: NextRequest) {
  const parsed = Check.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", "), code: "invalid" }, { status: 400 });
  const d = parsed.data;
  const found = await findChild(d.childId);
  if (found.refused) return found.refused;
  const { user, child } = found;

  const when = measuredTime(d.measuredAt);
  const ageMonths = ageInMonths(child.dateOfBirth, when.at);
  if (ageMonths >= LIMITS.maxAgeMonths) return fail("too_old", 400);
  // A video count the model isn't sure of is no count.
  const unsure = d.by === "video" && (d.sure ?? 0) < LIMITS.minSure;
  const c: HeartInput = {
    at: when.at, ageMonths, asleep: d.asleep, bpm: d.bpm == null || unsure ? null : Math.round(d.bpm), by: d.by, fever: d.fever, weightKg: d.weightKg,
    signs: HEART_SIGNS.map((s) => s.id).filter((id): id is HeartSignId => d.signs.includes(id)),
    dangers: HEART_DANGERS.filter((id): id is HeartDangerId => d.dangers.includes(id)),
  };
  if (c.bpm == null && !c.signs.length && !c.dangers.length && !c.fever && c.weightKg == null) return fail("nothing_to_save", 400);

  // The phone sends a check again when it never heard that it had arrived.
  const twin = d.id ? await prisma.heartCheck.findUnique({ where: { id: d.id }, select: { id: true, childId: true } }) : null;
  if (twin && twin.childId !== child.id) return fail("invalid", 400);
  const history = (await heartHistory(child.id)).filter((p) => p.id !== twin?.id);
  const r = assessHeart(c, history, hasHeartCondition(child.knownConditions));
  let id = twin?.id;
  if (!id) {
    id = (await prisma.heartCheck.create({
      data: {
        ...(d.id ? { id: d.id } : {}), childId: child.id, userId: user.id, ageMonths, asleep: c.asleep, bpm: c.bpm, by: c.by, sure: d.by === "video" ? d.sure : null,
        signs: JSON.stringify(c.signs), dangers: JSON.stringify(c.dangers), fever: c.fever, weightKg: c.weightKg,
        usual: r.usual, level: r.level, reasons: JSON.stringify(r.reasons), createdAt: when.at,
      },
      select: { id: true },
    })).id;
    await queueHeartCall({ childId: child.id, userId: user.id, phone: user.phone, level: r.level, reasons: r.reasons, ageMonths, at: when.at, late: when.late });
  }
  const next = nextCheck([{ ...c, level: r.level, reasons: r.reasons, seenAt: null }, ...history], new Date());
  return NextResponse.json({ ...r, id, at: c.at, bpm: c.bpm, next: next.at });
}

/** PATCH { childId, seen: true }: a doctor has seen the child, so the open concerns are closed (and a new usual is learned). */
export async function PATCH(req: NextRequest) {
  const parsed = z.object({ childId: z.string().min(1).max(60), seen: z.literal(true) }).safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return fail("invalid", 400);
  const found = await findChild(parsed.data.childId);
  if (found.refused) return found.refused;
  const { count } = await prisma.heartCheck.updateMany({
    where: { childId: found.child.id, seenAt: null, level: { in: ["emergency", "today", "soon", "recheck"] }, createdAt: { gte: new Date(Date.now() - LIMITS.concernDays * 86400000) } },
    data: { seenAt: new Date() },
  });
  return NextResponse.json({ ok: true, closed: count });
}
