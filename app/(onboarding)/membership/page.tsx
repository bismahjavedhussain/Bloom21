import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getAccount } from "@/lib/auth";
import { accessEnds, membershipState, paymentConfig } from "@/lib/membership";
import { MembershipView } from "@/components/membership/MembershipView";

export const dynamic = "force-dynamic";

/**
 * /membership (lib/membership.ts): where a signed-in account stands, and paying. Every signed-in page sends an account
 * without access here (lib/auth.ts requireUser): a first payment waiting for the team, a rejected one, a month that
 * has run out. Members come here from Settings to renew. Middleware sends anyone without a session to /join first.
 */
export default async function MembershipPage() {
  const user = await getAccount();
  if (!user) redirect("/join?next=/membership");
  const latest = await prisma.payment.findFirst({
    where: { userId: user.id }, orderBy: { createdAt: "desc" },
    select: { method: true, amountPkr: true, reference: true, status: true, createdAt: true },
  });
  return (
    <MembershipView
      state={membershipState(user, latest)}
      paidUntil={user.paidUntil?.toISOString() ?? null}
      accessEnds={user.paidUntil ? accessEnds(user.paidUntil).toISOString() : null}
      latest={latest ? { ...latest, method: latest.method === "card" ? "card" : "bank", createdAt: latest.createdAt.toISOString() } : null}
      config={paymentConfig()}
      home={user.role === "parent" ? "/sage" : "/admin"}
    />
  );
}
