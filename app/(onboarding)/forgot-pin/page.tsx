import { emailEnabled } from "@/lib/email";
import { ForgotPinForm } from "@/components/onboarding/ForgotPinForm";

export const dynamic = "force-dynamic";

/** Forgot your PIN? (lib/recovery.ts). Public: the sign-in screen links here. */
export default function ForgotPinPage() {
  return <ForgotPinForm emailOn={emailEnabled()} />;
}
