import { emailService } from "@/lib/email";
import { heartWatch } from "@/lib/heart-log";

/** What the privacy policy says that depends on the server's settings (components/legal/PrivacyPolicy.tsx). */
export type PrivacyInfo = {
  email: string | null;   // PRIVACY_CONTACT_EMAIL; without it the policy points to the Play listing's email
  demo: boolean;          // SHOW_DEV_OTP: the shared demo accounts note
  paidAi: boolean;        // GEMINI_BILLING=paid: Google doesn't use what is sent
  emailOn: boolean;       // email is set up, so the email line is shown
  heartOn: boolean;       // the heart watch is switched on (HEART_WATCH), so its line is shown
};

/** For /privacy and the sign-up form's copy of the policy. Server only (reads the settings). */
export function privacyInfo(): PrivacyInfo {
  return {
    email: process.env.PRIVACY_CONTACT_EMAIL?.trim() || null,
    demo: process.env.SHOW_DEV_OTP === "true",
    paidAi: process.env.GEMINI_BILLING === "paid",
    emailOn: !!emailService(),
    heartOn: heartWatch() !== "off",
  };
}
