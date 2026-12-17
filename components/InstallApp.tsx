"use client";
import { Download, Share, Smartphone, X } from "lucide-react";
import { useEffect, useState } from "react";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { Button } from "@/components/ui/Button";

const I = S.install;
const OLD_DISMISS_KEY = "b21_install_dismissed"; // per-phone "Not now" before 2026-12-18: now per account (lib/install-card.ts)

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type Kind = "android-button" | "android-steps" | "ios-safari" | "ios-chrome" | "ios-in-app" | null;

/**
 * Phones never offer to install a website by themselves, so families didn't know Bloom 21 could live on the home screen.
 *   Android Chrome/Edge: a real "Install" button (the browser's install offer, kept by RegisterSW).
 *   Other Android browsers: the menu steps.
 *   iPhone Safari: Share → Add to Home Screen (Share can sit behind ••• in newer Safari). Chrome on iPhone: Share is
 *   in its address bar at the top. Inside WhatsApp/Instagram on iPhone: open in Safari first.
 *   A page can't press Share or open "Add to Home Screen" on an iPhone (and navigator.share's sheet doesn't offer
 *   it), so the card only explains, and its Share symbol is a small picture inside the text, not a button-like icon
 *   (a parent tried to tap it, 2026-12-11).
 * When the card shows is per account (lib/install-card.ts: `due`, worked out by the Sage page); its ✕ is saved to the
 * account. Never once the account is installed (`installed`), or while this window is the installed app.
 */
export const isStandalone = () => typeof window !== "undefined"
  && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

/**
 * Tells the server this account has Bloom 21 installed, once per session (components/shell/AppShell.tsx calls it when
 * the app runs from the home screen, and on the browser's "appinstalled"). An iPhone's home-screen app keeps its own
 * storage, apart from Safari, so the account is the only place both can see it.
 */
export function reportInstalled() {
  try { if (sessionStorage.getItem("b21_installed_told")) return; sessionStorage.setItem("b21_installed_told", "1"); } catch { /* storage blocked: tell anyway */ }
  fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ install: "installed" }) }).catch(() => {});
}

function detect(): Kind {
  if (typeof window === "undefined" || isStandalone()) return null;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return /FBAN|FBAV|Instagram|WhatsApp|Line\/|GSA\//i.test(ua) ? "ios-in-app" : /CriOS/.test(ua) ? "ios-chrome" : "ios-safari";
  if (/Android/i.test(ua)) return (window as unknown as { __b21Install?: Event }).__b21Install ? "android-button" : "android-steps";
  // A computer: Chrome/Edge can install too, but only offer it when the browser says it can.
  return (window as unknown as { __b21Install?: Event }).__b21Install ? "android-button" : null;
}

export function InstallApp({ variant = "card", due = true, installed = false }: { variant?: "card" | "inline"; due?: boolean; installed?: boolean }) {
  const [kind, setKind] = useState<Kind>(null);
  const [hidden, setHidden] = useState(variant === "card" && !due);
  const [done, setDone] = useState(false);
  const tx = useTx();

  useEffect(() => {
    try { localStorage.removeItem(OLD_DISMISS_KEY); } catch { /* storage blocked */ }
    const update = () => setKind(detect());
    update();
    window.addEventListener("b21-installable", update);
    const onInstalled = () => { setDone(true); setKind(null); };
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("b21-installable", update); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  async function install() {
    const w = window as unknown as { __b21Install?: InstallEvent };
    const e = w.__b21Install;
    if (!e) { setKind("android-steps"); return; }
    await e.prompt();
    const { outcome } = await e.userChoice;
    w.__b21Install = undefined; // the offer can be used only once
    if (outcome === "accepted") setDone(true);
    setKind(detect());
  }

  function later() {
    setHidden(true);
    // saved to the account: back in 2 days during the first two weeks, then one day a month (lib/install-card.ts)
    fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ install: "dismissed" }) }).catch(() => {});
  }

  if (done) return <p role="status" className="card p-3 text-subhead font-semibold" data-testid="install-done"><T s={I.done} /></p>;
  if (!kind || hidden || installed) return null;

  // What Safari's Share button looks like: a small grey picture after the text, plainly not a button on this page.
  const shareLook = (
    <span aria-hidden="true" className="ms-1 inline-grid h-6 w-6 place-items-center rounded-md border border-dashed border-line align-middle text-ink-2">
      <Share size={13} />
    </span>
  );
  const steps = kind === "ios-safari" || kind === "ios-chrome" || kind === "ios-in-app"
    ? (
      <div className="space-y-2">
        <p className="text-subhead font-semibold" data-testid="install-ios-note"><T s={I.iosNote} /></p>
        <ol className="list-decimal space-y-1.5 ps-5 text-subhead">
          {kind === "ios-in-app" && <li><T s={I.iosInApp} /></li>}
          <li><T s={kind === "ios-chrome" ? I.iosChromeStep1 : I.iosStep1} />{shareLook}</li>
          <li><T s={I.iosStep2} /></li>
        </ol>
      </div>
    )
    : kind === "android-steps" ? <p className="text-subhead"><T s={I.androidSteps} /></p> : null;

  return (
    <section className={variant === "card" ? "card relative space-y-3 p-4" : "space-y-3 px-4 py-3"} data-testid="install-app" data-kind={kind} aria-label={tx(I.title)}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-sage-tint text-sage-ink"><Smartphone size={20} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-extrabold"><T s={I.title} variant="stack" /></p>
          <p className="mt-0.5 text-subhead text-ink-2"><T s={I.why} variant="stack" /></p>
        </div>
        {variant === "card" && (
          <button type="button" onClick={later} className="press grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-2" aria-label={tx(I.later)} data-testid="install-later">
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {steps}
      {kind === "android-button" && (
        <Button full icon={<Download size={18} aria-hidden="true" />} onClick={install} data-testid="install-button"><T s={I.installButton} /></Button>
      )}
    </section>
  );
}
