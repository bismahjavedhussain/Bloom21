import { NextRequest, NextResponse } from "next/server";
import { clientIp, limited, record } from "@/lib/ratelimit";
import { confirmEmail } from "@/lib/recovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (code: string, error: string, status: number) => NextResponse.json({ code, error }, { status });

/**
 * POST {token} from /verify-email's Confirm email button (lib/recovery.ts confirmEmail): saves the recovery email.
 * No sign-in needed: the link's secret is the proof. → {ok}, or bad_link (expired, used, or replaced by a newer link).
 */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  if (limited(`verify:${ip}`, process.env.SHOW_DEV_OTP === "true" ? 1000 : 30, 15 * 60000)) return fail("too_many", "Too many tries. Please wait 15 minutes.", 429);
  record(`verify:${ip}`);
  const { token } = await req.json().catch(() => ({}));
  if (!(await confirmEmail(token))) return fail("bad_link", "This link has expired or was already used.", 400);
  return NextResponse.json({ ok: true });
}
