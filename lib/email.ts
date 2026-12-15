import fs from "node:fs";
import path from "node:path";

/**
 * Sending email (2026-12-16): only account recovery uses it (lib/recovery.ts): a link to confirm a recovery email and
 * a link to set a new PIN.
 *
 * Production: Resend's HTTPS API (resend.com; free plan 3,000 emails a month, 100 a day). Not SMTP: Render's free web
 * services block the SMTP ports, and an API call needs no extra package. Set on the server:
 *   RESEND_API_KEY  the API key (Resend → API Keys; "sending access" is enough)
 *   EMAIL_FROM      the sender on your verified domain, e.g. "Bloom 21 <no-reply@yourdomain.pk>"
 * Without both, email is off: the app hides "email me a link" and offers a call from the team instead.
 *
 * Development (npm run dev): each email is written as one JSON line to EMAIL_OUTBOX_FILE (default
 * .email-outbox.jsonl, gitignored) instead of being sent; tests/e2e/account-recovery.cjs reads the links there.
 * EMAIL_PROVIDER=resend sends for real in development too (with the two keys); EMAIL_PROVIDER=off turns email off,
 * to see the screens a server without email shows. Production never writes the file.
 */
export type Email = { to: string; subject: string; text: string; html: string };

type Provider = "resend" | "file" | null;

function provider(): Provider {
  const explicit = (process.env.EMAIL_PROVIDER || "").trim().toLowerCase();
  if (explicit === "off" || explicit === "none") return null;
  const resend = !!(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
  if (process.env.NODE_ENV === "production") return resend ? "resend" : null;
  return explicit === "resend" && resend ? "resend" : "file";
}

/** Whether this server can send email (recovery links). */
export const emailEnabled = () => provider() !== null;

/** Which outside service sends the emails, for the privacy page (null when email is off or only written to a file). */
export const emailService = (): "Resend" | null => (provider() === "resend" ? "Resend" : null);

export const outboxFile = () => path.resolve(process.cwd(), process.env.EMAIL_OUTBOX_FILE || ".email-outbox.jsonl");

/** Sends one email. Returns false (and logs why, never the content) when it couldn't be sent. */
export async function sendEmail(mail: Email): Promise<boolean> {
  const p = provider();
  if (p === "file") {
    try {
      fs.appendFileSync(outboxFile(), JSON.stringify({ ...mail, at: new Date().toISOString() }) + "\n");
      return true;
    } catch (e) {
      console.error("[email] could not write the outbox file:", (e as Error).message);
      return false;
    }
  }
  if (p === "resend") {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: process.env.EMAIL_FROM!.trim(), to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) return true;
      // e.g. 403 domain not verified, 429 daily quota used up (free plan: 100 a day)
      const body = await res.text().catch(() => "");
      console.error(`[email] Resend refused the email: ${res.status} ${body.slice(0, 200)}`);
      return false;
    } catch (e) {
      console.error("[email] Resend could not be reached:", (e as Error).message);
      return false;
    }
  }
  console.warn("[email] email is not set up (RESEND_API_KEY and EMAIL_FROM); nothing sent");
  return false;
}
