import { NextRequest, NextResponse } from "next/server";
import { normalizePhone } from "@/lib/auth";
import { isDemoFamily } from "@/lib/pin";
import { clientIp, limited, record } from "@/lib/ratelimit";
import { requestResetCall, sendResetLink } from "@/lib/recovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (code: string, error: string, status: number) => NextResponse.json({ code, error }, { status });

/**
 * POST {phone, method: "email" | "callback"} from /forgot-pin (lib/recovery.ts):
 *   email     emails a link to set a new PIN, if the number's account has a confirmed recovery email;
 *   callback  asks the team to call the number (a callback in /admin), if the number has a family account.
 * The answer is always the same {ok}, and the work runs after answering, so neither the words nor the time taken
 * tell whether a number has an account or an email. At most 3 of each per number per hour, whoever asks.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const phone = normalizePhone(String(body.phone || ""));
  if (!phone) return fail("bad_phone", "Enter a valid Pakistani mobile number, e.g. 03001234567", 400);
  const method = body.method === "callback" ? "callback" : "email";

  const demo = process.env.SHOW_DEV_OTP === "true"; // demo mode: the test suite runs from one PC
  const ip = clientIp(req);
  if (limited(`forgot:${ip}`, demo ? 1000 : 10, 15 * 60000)) return fail("too_many", "Too many tries. Please wait 15 minutes.", 429);
  record(`forgot:${ip}`);

  const perNumber = `forgot:${method}:${phone}`;
  if (!limited(perNumber, demo ? 100 : 3, 3600_000) && !isDemoFamily(phone)) {
    record(perNumber);
    const work = method === "email" ? sendResetLink(phone, req) : requestResetCall(phone);
    void work.catch((e) => console.error(`[forgot-pin] ${method} failed:`, (e as Error).message));
  }
  return NextResponse.json({ ok: true, method });
}
