import { redirect } from "next/navigation";
import { getAccount } from "@/lib/auth";
import { hasAccess, paymentConfig } from "@/lib/membership";
import { hasChosenLangs } from "@/lib/i18n/server";
import { CITIES } from "@/lib/geo";
import { JoinForm } from "@/components/onboarding/JoinForm";
import { emailEnabled } from "@/lib/email";
import { privacyInfo } from "@/lib/privacy";
import { safeNext as safeNextPath } from "@/lib/safe-next";

export const dynamic = "force-dynamic";

/**
 * Sign up / sign in. Someone already signed in goes straight on (middleware never redirects away from here):
 * a member to where they were going, an account without a membership to /membership.
 */
export default async function Join({ searchParams }: { searchParams: Promise<{ next?: string; have?: string }> }) {
  const { next, have } = await searchParams;
  const safeNext = safeNextPath(next, { notOnboarding: true });
  const signIn = have === "1"; // ?have=1: "I have an account" chosen (Open Bloom 21 after confirming an email)
  const user = await getAccount();
  if (user) redirect(!hasAccess(user) ? "/membership" : safeNext || (user.role === "parent" ? "/sage" : "/admin"));
  if (!(await hasChosenLangs())) {
    const back = signIn ? `/join?have=1${safeNext ? `&next=${encodeURIComponent(safeNext)}` : ""}` : safeNext;
    redirect(`/welcome${back ? `?next=${encodeURIComponent(back)}` : ""}`);
  }
  const cities = [...new Set(CITIES.map((c) => c.name))].sort();
  return <JoinForm next={safeNext} cities={cities} payment={paymentConfig()} emailOn={emailEnabled()} startWith={signIn ? "back" : "new"} privacy={privacyInfo()} />;
}
