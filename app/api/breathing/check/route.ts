import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUser, childrenForUser } from "@/lib/auth";
import { decideBreathing, DANGER_SIGNS, type DangerSignId } from "@/lib/breathing";

export const runtime = "nodejs";

/**
 * POST { ageMonths, dangerSigns[], tapBpm?, videoBpm?, videoParts?, childId? }
 * The decision is made HERE, on the server, from the raw measurements — the client never decides.
 * Saved to the child's record when a signed-in parent/health worker owns the child.
 */
const Schema = z.object({
  ageMonths: z.number().min(0).max(216),
  dangerSigns: z.array(z.string()).max(10).default([]),
  tapBpm: z.number().int().min(1).max(200).nullable().optional(),
  videoBpm: z.number().min(5).max(150).nullable().optional(),
  videoQuality: z.enum(["good", "low"]).nullable().optional(),
  videoParts: z.array(z.object({ bpm: z.number(), conf: z.number(), issues: z.array(z.string()) })).max(4).optional(),
  childId: z.string().nullable().optional(),
  measuredAt: z.string().max(40).nullable().optional(), // set when the check was done offline and sent later
});

/** When the check was really done: a client time from the last 7 days (not in the future), otherwise now. */
function measuredTime(iso: string | null | undefined): { at: Date; late: boolean } {
  const t = iso ? new Date(iso) : null;
  const now = Date.now();
  if (!t || Number.isNaN(t.getTime()) || t.getTime() > now + 5 * 60000 || t.getTime() < now - 7 * 86400000) return { at: new Date(now), late: false };
  return { at: t, late: now - t.getTime() > 60000 };
}

const VALID_SIGNS = new Set<string>(DANGER_SIGNS.map((d) => d.id));

export async function POST(req: NextRequest) {
  const parsed = Schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join(", ") }, { status: 400 });
  const d = parsed.data;
  const dangerSigns = d.dangerSigns.filter((s): s is DangerSignId => VALID_SIGNS.has(s));
  const decision = decideBreathing({ ageMonths: d.ageMonths, dangerSigns, tapBpm: d.tapBpm ?? null, videoBpm: d.videoBpm ?? null, videoQuality: d.videoQuality ?? null });

  let savedId: string | null = null;
  const user = await getSessionUser();
  const when = measuredTime(d.measuredAt);
  if (user) {
    let childId: string | null = null;
    if (d.childId) {
      const allowed = await childrenForUser(user);
      childId = allowed.some((c) => c.id === d.childId) ? d.childId : null;
    }
    const row = await prisma.breathCheck.create({
      data: {
        childId, userId: user.id, ageMonths: d.ageMonths, tapBpm: d.tapBpm ?? null, videoBpm: d.videoBpm ?? null,
        videoParts: d.videoParts ? JSON.stringify(d.videoParts) : null, dangerSigns: JSON.stringify(dangerSigns),
        threshold: decision.threshold, result: decision.result, createdAt: when.at,
      },
    });
    savedId = row.id;
    // Emergencies and fast breathing in young babies are queued for a health-worker callback.
    if (decision.result === "emergency" || (decision.result === "fast" && d.ageMonths < 12)) {
      await prisma.callback.create({
        data: { childId, userId: user.id, phone: user.phone, priority: decision.result === "emergency" ? "urgent" : "high", reason: `Breathing check: ${decision.result} — ${decision.reasons.join("; ")}${when.late ? ` (done offline at ${when.at.toLocaleString("en-GB")}; sent when the phone reconnected)` : ""}` },
      });
    }
  }
  return NextResponse.json({ ...decision, savedId });
}
