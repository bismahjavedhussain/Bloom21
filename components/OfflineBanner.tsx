"use client";
import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { flushOutbox } from "./outbox";

/** Shown on every page while the phone is offline. Says what still works. Sends saved results when the connection returns. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => {
      setOffline(!navigator.onLine);
      if (navigator.onLine) flushOutbox().catch(() => {});
    };
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" data-testid="offline-banner" className="relative z-50 border-b border-line bg-warn-tint px-4 pb-2.5 text-subhead text-ink" style={{ paddingTop: "calc(0.6rem + env(safe-area-inset-top))" }}>
      <div className="mx-auto flex max-w-3xl items-start gap-2.5">
        <WifiOff size={18} className="mt-0.5 text-warn" aria-hidden="true" />
        <div>
          <b><T s={S.common.offlineTitle} /></b>
          <div className="mt-0.5"><T s={S.common.offlineBody} variant="stack" /></div>
        </div>
      </div>
    </div>
  );
}
