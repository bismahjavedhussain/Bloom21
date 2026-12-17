"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import type { Msg } from "@/lib/i18n";
import { useTx } from "@/components/i18n/T";
import { cx } from "./cx";

/**
 * A round red ✕ that leaves the page (owner, 2026-12-17: on the privacy policy), at the start of the header bar,
 * away from SOS:
 *   - a page before it in this tab: back to it (Settings, Delete account, or the site the visitor came from);
 *   - none (a shared link or the Play Store opened the policy in its own tab): the tab closes, back to where they
 *     were (the sign-up form shows the policy in a sheet instead, components/onboarding/JoinForm.tsx);
 *   - the browser keeps the tab open, or back had nowhere to go: the home screen (`fallback`).
 */
export function CloseBack({ label, fallback = "/", testId, className }: { label: Msg; fallback?: string; testId?: string; className?: string }) {
  const router = useRouter();
  const tx = useTx();
  const leave = () => {
    const home = () => router.replace(fallback);
    if (window.history.length > 1) {
      // Leaving (another page in this app, or another site) cancels the safety net; it only acts if back did nothing.
      const t = window.setTimeout(home, 1000);
      const cancel = () => window.clearTimeout(t);
      for (const ev of ["popstate", "pagehide", "beforeunload"]) window.addEventListener(ev, cancel, { once: true });
      router.back();
      return;
    }
    window.close();
    window.setTimeout(home, 300);
  };
  return (
    <button type="button" onClick={leave} aria-label={tx(label)} title={tx(label)} data-testid={testId}
      className={cx("press -ms-1 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-alert text-on-alert shadow-sm", className)}>
      <X size={22} strokeWidth={2.75} aria-hidden="true" />
    </button>
  );
}
