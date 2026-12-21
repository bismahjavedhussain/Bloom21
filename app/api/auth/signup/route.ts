import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { normalizePhone, createSession } from "@/lib/auth";
import { cityInfo } from "@/lib/geo";
import { parseLangs } from "@/lib/i18n";
import { PIN_RE, hashPin } from "@/lib/pin";
import { parseBornMonth } from "@/lib/community-tag";
import { checkCollabCode, MONTHLY_FEE_PKR, parsePaymentChoice, paymentConfig } from "@/lib/membership";
import { clientIp, limited, record } from "@/lib/ratelimit";
import { cleanEmail, logEvent, sendVerifyEmail } from "@/lib/recovery";
import { partnerOfCode } from "@/lib/partners";
import { openChatKey } from "@/lib/chatlock";

export const runtime = "nodejs";

const RELATIONSHIPS = ["mother", "father", "grandparent", "other"];
const fail = (code: string, error: string, status: number) => NextResponse.json({ code, error }, { status });
const TAKEN = () => fail("phone_taken", "This number already has a Bloom 21 account. Sign in instead.", 409);
const NOT_WORKER = () => fail("not_health_worker", "This number isn't registered as a Bloom 21 health worker.", 403);

/**
 * Creating an account (/join → New here): details, then a PIN, then payment (lib/membership.ts).
 *   POST {step:"check", phone, relationship}  → {ok}, phone_taken, or not_health_worker, after the details screen, so
 *                                 nobody fills in a payment for a number that can't be used.
 * Health workers never sign up here (owner, 2026-12-21): their accounts come only from the server's staff lists
 * (lib/staff.ts makes each listed number's account at start-up), so a listed number is already taken (they sign in with
 * the staff password) and choosing "Health worker" for any other number is refused (not_health_worker); the form then
 * offers a family account. Checked after phone_taken, so the answer never tells a staff number from a family's.
 *   POST {phone, name, relationship, city?, childSex?, childBorn?, langs?, newPin, email?, collabCode}  → a free account
 *        (plan "collab") with a correct collaboration code, signed in → {ok, next:"/sage"}. A partner's code also links
 *        the family to that partner (lib/partners.ts). With an email, a link to confirm it is sent ({emailSent}).
 *   POST {…same details, newPin, method:"card"|"bank", reference}  → a paid account waiting for its first payment to be
 *        confirmed (plan "paid", no paidUntil yet), signed in → {ok, next:"/membership"}
 *
 * Without sign-in codes nothing proves the number belongs to whoever types it, so a number that already has an
 * account has to say so (phone_taken). Limited per visitor, so nobody can check many numbers.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const phone = normalizePhone(String(body.phone || ""));
  if (!phone) return fail("bad_phone", "Enter a valid Pakistani mobile number, e.g. 03001234567", 400);

  const ip = clientIp(req);
  const perVisitor = process.env.SHOW_DEV_OTP === "true" ? 1000 : 20; // demo mode: the whole test suite runs from one PC
  if (limited(`signup:${ip}`, perVisitor, 15 * 60000)) return fail("too_many", "Too many tries. Please wait 15 minutes.", 429);
  record(`signup:${ip}`);
  if (await prisma.user.findUnique({ where: { phone }, select: { id: true } })) return TAKEN();
  if (body.relationship === "health_worker") return NOT_WORKER();
  if (body.step === "check") return NextResponse.json({ ok: true });

  const name = String(body.name || "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name) return fail("bad_name", "Please write your name.", 400);
  const relationship = RELATIONSHIPS.includes(body.relationship) ? body.relationship : "other";
  const cityRaw = String(body.city || "").trim().slice(0, 60);
  const city = cityRaw ? cityInfo(cityRaw)?.name ?? cityRaw : null;
  const langs = parseLangs(Array.isArray(body.langs) ? body.langs.join(".") : body.langs);
  // The child's sex and birth month: the family's community tag (lib/community-tag.ts).
  const childSex = body.childSex === "male" || body.childSex === "female" ? body.childSex : null;
  const childBorn = parseBornMonth(body.childBorn);
  if (!childSex || !childBorn) return fail("child_info", "Please choose your child's sex and birth month.", 400);
  const newPin = String(body.newPin ?? "").trim();
  if (!PIN_RE.test(newPin)) return fail("bad_pin", "Use 4 to 6 digits.", 400);
  // The recovery email, asked with the PIN (optional): checked here, saved once the family confirms the link we send.
  const emailRaw = String(body.email ?? "").trim();
  const email = emailRaw ? cleanEmail(emailRaw) : null;
  if (emailRaw && !email) return fail("bad_email", "Please write a valid email address, or leave it empty.", 400);

  const choice = parsePaymentChoice(body, paymentConfig());
  if ("error" in choice) {
    const msg = { payment_required: "Choose how to pay, or enter a collaboration code.", method_unavailable: "That way of paying isn't open yet.", bad_reference: "Write the receipt or transaction number." };
    return fail(choice.error, msg[choice.error], 400);
  }
  if (choice.kind === "collab") {
    const c = checkCollabCode(choice.code, ip);
    if (c === "too_many") return fail("too_many", "Too many wrong codes. Please wait 15 minutes.", 429);
    if (c === "wrong") return fail("bad_collab", "That collaboration code isn't right.", 400);
  }

  const free = choice.kind === "collab";
  // A partner organisation's code also links the family to that partner (lib/partners.ts): its health workers can
  // then follow up this family's children. A plain collaboration code links to nobody.
  const partner = choice.kind === "collab" ? partnerOfCode(choice.code) : null;
  let user;
  try {
    user = await prisma.user.create({
      data: {
        phone, name, relationship, city, language: langs ? langs.join(",") : "ur", pinHash: hashPin(newPin),
        pinChangedAt: new Date(), lastSignInAt: new Date(), childSex, childBorn,
        plan: free ? "collab" : "paid", partner,
        ...(choice.kind === "pay" ? { payments: { create: { method: choice.method, reference: choice.reference, amountPkr: MONTHLY_FEE_PKR } } } : {}),
      },
    });
  } catch (e) {
    // two sign-ups for one number at the same moment
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return TAKEN();
    throw e;
  }
  // Link any registry entries where this phone is the guardian.
  await prisma.guardian.updateMany({ where: { phone, userId: null }, data: { userId: user.id } });
  await logEvent(user.id, "signed_up");
  await createSession(user.id, await openChatKey(user, newPin)); // a new chat key, locked with the new PIN (lib/chatkey.ts)
  // The link to confirm the email. A failure here doesn't undo the account: the family can add it again in Settings.
  const emailSent = email ? await sendVerifyEmail(user, email, req).catch(() => false) : false;
  return NextResponse.json({ ok: true, role: user.role, plan: user.plan, next: free ? "/sage" : "/membership", ...(email ? { emailSent } : {}) });
}
