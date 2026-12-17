import { getAccount } from "@/lib/auth";
import { checkVerifyLink } from "@/lib/recovery";
import { VerifyEmailForm } from "@/components/onboarding/VerifyEmailForm";

export const dynamic = "force-dynamic";

/**
 * The link in the confirmation email (lib/recovery.ts), sent when a family adds a recovery email at sign-up or in
 * Settings. Opening it only checks the link: the family confirms with one button, which then turns into
 * Open Bloom 21 (owner, 2026-12-17). Works without being signed in.
 */
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const link = token ? await checkVerifyLink(token) : null;
  const signedIn = !!(await getAccount().catch(() => null));
  return <VerifyEmailForm token={link?.state === "ready" ? token! : null} email={link?.email ?? null} state={link?.state ?? "bad"} signedIn={signedIn} />;
}
