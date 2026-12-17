import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { currentSessionToken, getAccount, getChatKey } from "@/lib/auth";
import { relockChatKey } from "@/lib/chatlock";
import { MAX_PIN_FAILS, PIN_LOCK_MINUTES, PIN_RE, isDemoFamily, verifyPin } from "@/lib/pin";
import { logEvent, setNewPin } from "@/lib/recovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (code: string, error: string, status: number, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ code, error, ...extra }, { status });

/**
 * POST {currentPin, newPin}: a family changes its PIN (Settings → Account and security). The current PIN counts
 * towards the same five-tries lock as signing in. The new PIN signs out every other phone; this one stays signed in.
 */
export async function POST(req: NextRequest) {
  const user = await getAccount();
  if (!user) return fail("signin", "Please sign in", 401);
  if (user.role !== "parent") return fail("staff", "Staff accounts use the staff password.", 403);
  if (isDemoFamily(user.phone)) return fail("demo", "The shared demo accounts have no PIN.", 403);
  if (user.pinLockedUntil && user.pinLockedUntil > new Date()) {
    return fail("pin_locked", "Too many wrong tries.", 429, { minutes: Math.max(1, Math.ceil((user.pinLockedUntil.getTime() - Date.now()) / 60000)) });
  }
  const body = await req.json().catch(() => ({}));
  const current = String(body.currentPin ?? "").trim();
  const next = String(body.newPin ?? "").trim();
  if (!PIN_RE.test(next)) return fail("bad_pin", "Use 4 to 6 digits.", 400);

  // An older account that never chose a PIN has nothing to check against.
  if (user.pinHash && !(PIN_RE.test(current) && verifyPin(current, user.pinHash))) {
    const n = user.pinFails + 1;
    if (n >= MAX_PIN_FAILS) {
      await prisma.user.update({ where: { id: user.id }, data: { pinFails: 0, pinLockedUntil: new Date(Date.now() + PIN_LOCK_MINUTES * 60000) } });
      await logEvent(user.id, "pin_locked");
      return fail("pin_locked", "Too many wrong tries.", 429, { minutes: PIN_LOCK_MINUTES });
    }
    await prisma.user.update({ where: { id: user.id }, data: { pinFails: n } });
    return fail("wrong_pin", "That isn't your current PIN.", 401);
  }
  await setNewPin(user.id, next, "pin_changed", (await currentSessionToken()) ?? undefined);
  // The same chat key, now locked with the new PIN: the family keeps its chats (lib/chatkey.ts).
  const chatKey = await getChatKey();
  if (chatKey) await relockChatKey(user.id, chatKey, next);
  return NextResponse.json({ ok: true });
}
