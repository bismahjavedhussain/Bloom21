import { prisma } from "@/lib/db";

/**
 * Deleting an account (Settings → Delete account; Google Play requires it). One transaction, so it either all
 * happens or nothing does. The privacy page (/privacy) describes exactly this, so keep the two in step.
 *
 * Deleted:
 *   - the account, its sign-in sessions, old sign-in codes, membership payment records, reported Sage answers,
 *     community blocks (made by or against it), recovery links and codes, and account activity (they cascade);
 *   - Sage chats, community posts (with their voice notes and translations), appointments;
 *   - test reports the person uploaded, breathing and heart watch checks they made, callback requests for their number;
 *   - children this person registered themselves when no other account is linked to the child, with everything
 *     about them (care plan, reports, breathing and heart watch checks, appointments, callbacks, guardian records).
 * Kept: a child registered by a health worker (or linked to another parent's account) stays in the registry;
 * this person is only unlinked from it (the health worker's record of the family remains with the programme).
 */
export const DEMO_PHONES = ["03000000000", "03001111111", "03002222222", "03003333333"];

export type DeleteResult = { ok: true; childrenDeleted: number; childrenUnlinked: number } | { ok: false; code: "demo_account" | "not_found" };

export async function deleteAccount(userId: string): Promise<DeleteResult> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, phone: true } });
  if (!user) return { ok: false, code: "not_found" };
  // In a demo deployment everyone shares these accounts (they open without a PIN): one visitor must not
  // delete them for everybody.
  if (process.env.SHOW_DEV_OTP === "true" && DEMO_PHONES.includes(user.phone)) return { ok: false, code: "demo_account" };

  const linked = await prisma.guardian.findMany({
    where: { userId },
    select: { childId: true, child: { select: { registeredById: true, guardians: { select: { userId: true } } } } },
  });
  const own = new Set<string>(), unlink = new Set<string>();
  for (const g of linked) {
    const othersLinked = g.child.guardians.some((x) => x.userId && x.userId !== userId);
    if (g.child.registeredById === userId && !othersLinked) own.add(g.childId);
    else unlink.add(g.childId);
  }
  // Children they registered as a parent with someone else's number as the contact (lib/auth childrenForUser): no
  // account is linked, so the list above misses them. Kept if another family's account is linked.
  const registered = await prisma.child.findMany({
    where: { registeredById: userId, registeredByRole: "parent", guardians: { none: { AND: [{ userId: { not: null } }, { userId: { not: userId } }] } } },
    select: { id: true },
  });
  for (const c of registered) own.add(c.id);
  const ownIds = [...own];

  await prisma.$transaction([
    // children this person alone registered and owns (the relations below cascade from Child, except Callback)
    prisma.callback.deleteMany({ where: { childId: { in: ownIds } } }),
    prisma.child.deleteMany({ where: { id: { in: ownIds } } }),
    // the rest of this person's own data
    prisma.callback.deleteMany({ where: { OR: [{ userId }, { phone: user.phone }] } }),
    prisma.breathCheck.deleteMany({ where: { userId } }),
    prisma.heartCheck.deleteMany({ where: { userId } }),
    prisma.report.deleteMany({ where: { createdById: userId } }),
    prisma.appointment.deleteMany({ where: { userId } }),
    prisma.conversation.deleteMany({ where: { userId } }),
    prisma.post.deleteMany({ where: { userId } }),
    prisma.otp.deleteMany({ where: { OR: [{ userId }, { phone: user.phone }] } }),
    prisma.guardian.updateMany({ where: { userId }, data: { userId: null } }),
    prisma.user.delete({ where: { id: userId } }), // sessions and payments cascade
  ]);
  return { ok: true, childrenDeleted: ownIds.length, childrenUnlinked: unlink.size };
}
