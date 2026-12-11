import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasChosenLangs } from "@/lib/i18n/server";
import { CITIES } from "@/lib/geo";
import { JoinForm } from "@/components/onboarding/JoinForm";
import { safeNext as safeNextPath } from "@/lib/safe-next";

export const dynamic = "force-dynamic";

/** Sign up / sign in. Someone already signed in goes straight on (middleware never redirects away from here). */
export default async function Join({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safeNext = safeNextPath(next, { notOnboarding: true });
  const user = await getSessionUser();
  if (user) redirect(safeNext || (user.role === "parent" ? "/sage" : "/admin"));
  if (!(await hasChosenLangs())) redirect(`/welcome${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ""}`);
  const cities = [...new Set(CITIES.map((c) => c.name))].sort();
  return <JoinForm next={safeNext} cities={cities} devMode={process.env.SHOW_DEV_OTP === "true"} />;
}
