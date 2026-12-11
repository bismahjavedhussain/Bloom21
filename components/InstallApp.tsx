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
 * Hidden once installed (opened from the home screen), or for 30 days after "Not now" (card variant).
 */
function detect(): Kind {
  if (typeof window === "undefined") return null;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  if (standalone) return null;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return /FBAN|FBAV|Instagram|WhatsApp|Line\/|GSA\//i.test(ua) ? "ios-in-app" : /CriOS/.test(ua) ? "ios-chrome" : "ios-safari";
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
