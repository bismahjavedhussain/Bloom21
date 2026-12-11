import { cookies } from "next/headers";
import { LANG_COOKIE, parseLangs } from "@/lib/i18n";
import { LanguagePicker } from "@/components/onboarding/LanguagePicker";
import { safeNext as safeNextPath } from "@/lib/safe-next";

export const dynamic = "force-dynamic";

/** The very first screen: which language(s) should Bloom 21 speak? */
export default async function Welcome({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const current = parseLangs((await cookies()).get(LANG_COOKIE)?.value) ?? [];
  const safeNext = safeNextPath(next);
  return <LanguagePicker initial={current} next={safeNext} />;
}
