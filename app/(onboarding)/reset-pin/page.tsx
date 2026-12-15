import { findLink } from "@/lib/recovery";
import { ResetPinForm } from "@/components/onboarding/ResetPinForm";

export const dynamic = "force-dynamic";

/**
 * Set a new PIN (lib/recovery.ts): ?token= from the email link, or (no token) with the code the team read out.
 * Opening the page only checks the link; it is used up when the new PIN is saved, so an email app that opens links
 * to scan them can't spend it.
 */
export default async function ResetPinPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const linkOk = token ? !!(await findLink(token, "reset_pin_link")) : false;
  return <ResetPinForm token={token || null} linkOk={linkOk} />;
}
