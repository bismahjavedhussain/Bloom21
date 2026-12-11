"use client";
import { Download, Share, Smartphone, X } from "lucide-react";
import { useEffect, useState } from "react";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { Button } from "@/components/ui/Button";

const I = S.install;
const DISMISS_KEY = "b21_install_dismissed"; // the card stays hidden for 30 days after "Not now"
const DISMISS_DAYS = 30;

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type Kind = "android-button" | "android-steps" | "ios-safari" | "ios-in-app" | null;

/**
 * Phones never offer to install a website by themselves, so families didn't know Bloom 21 could live on the home screen.
 *   Android Chrome/Edge: a real "Install" button (the browser's install offer, kept by RegisterSW).
 *   Other Android browsers: the menu steps.
 *   iPhone Safari: Share → Add to Home Screen. Inside WhatsApp/Instagram on iPhone: open in Safari first.
 * Hidden once installed (opened from the home screen), or for 30 days after "Not now" (card variant).
 */
function detect(): Kind {
  if (typeof window === "undefined") return null;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  if (standalone) return null;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return /FBAN|FBAV|Instagram|WhatsApp|Line\/|GSA\//i.test(ua) ? "ios-in-app" : "ios-safari";
  if (/Android/i.test(ua)) return (window as unknown as { __b21Install?: Event }).__b21Install ? "android-button" : "android-steps";
  // A computer: Chrome/Edge can install too, but only offer it when the browser says it can.
  return (window as unknown as { __b21Install?: Event }).__b21Install ? "android-button" : null;
}

function dismissedRecently() {
  try {
    const t = Number(localStorage.getItem(DISMISS_KEY));
    return t > 0 && Date.now() - t < DISMISS_DAYS * 86400000;
  } catch { return false; }
}

export function InstallApp({ variant = "card" }: { variant?: "card" | "inline" }) {
  const [kind, setKind] = useState<Kind>(null);
  const [hidden, setHidden] = useState(true);
  const [done, setDone] = useState(false);
  const tx = useTx();

  useEffect(() => {
    const update = () => setKind(detect());
    update();
    setHidden(variant === "card" && dismissedRecently());
    window.addEventListener("b21-installable", update);
    const installed = () => { setDone(true); setKind(null); };
    window.addEventListener("appinstalled", installed);
    return () => { window.removeEventListener("b21-installable", update); window.removeEventListener("appinstalled", installed); };
  }, [variant]);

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
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* fine */ }
    setHidden(true);
  }

  if (done) return <p role="status" className="card p-3 text-subhead font-semibold" data-testid="install-done"><T s={I.done} /></p>;
  if (!kind || hidden) return null;

  const steps = kind === "ios-safari" || kind === "ios-in-app"
    ? (
      <ol className="list-decimal space-y-1 ps-5 text-subhead">
        {kind === "ios-in-app" && <li><T s={I.iosInApp} /></li>}
        <li><span className="inline-flex items-center gap-1"><T s={I.iosStep1} /><Share size={15} aria-hidden="true" className="shrink-0" /></span></li>
        <li><T s={I.iosStep2} /></li>
      </ol>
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
