"use client";
import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { fmt, fmtDate } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";
import { useLangs } from "@/components/i18n/LangProvider";
import { ShellContext, type ShellUser } from "./ShellContext";
import { Sprig } from "./Sprig";
import { TabBar } from "./TabBar";
import { SageHelper } from "@/components/sage/SageHelper";
import { isStandalone, reportInstalled } from "@/components/InstallApp";

/** Which section a path belongs to: picks the soft glow at the top of the frame. */
function moodOf(path: string): string {
  if (path.startsWith("/community")) return "community";
  if (path.startsWith("/child")) return "child";
  if (path.startsWith("/doctors")) return "doctors";
  if (path.startsWith("/settings") || path.startsWith("/admin") || path.startsWith("/voice-check")) return "settings";
  if (path.startsWith("/emergency")) return "emergency";
  return "sage";
}

/** A slim reminder at the top of every screen when a paid membership is about to end or has just ended. */
function RenewBanner({ by, ended }: { by: string; ended: boolean }) {
  const langs = useLangs();
  const date = fmtDate(by, langs, { day: "numeric", month: "long" });
  return (
    <div className="mx-4 mt-[calc(0.5rem+env(safe-area-inset-top))] flex lg:mx-8 items-center gap-3 rounded-2xl bg-sun-tint px-3 py-2 text-subhead" role="status" data-testid="renew-banner">
      <span className="min-w-0 flex-1"><T s={fmt(ended ? S.membership.renewGrace : S.membership.renewSoon, { date })} variant="stack" /></span>
      <Link href="/membership" className="press inline-flex min-h-9 shrink-0 items-center rounded-full bg-surface px-3 font-bold text-tint"><T s={S.membership.renewTitle} /></Link>
    </div>
  );
}

/** Soft leaf sprigs around the frame on tablets (and beside the "page not found" card). Decorative only. */
export function OuterLeaves() {
  return (
    <div className="outer-leaves" aria-hidden="true">
      <Sprig className="absolute -bottom-24 -start-20 h-[440px] w-[440px] opacity-[0.18]" />
      <Sprig className="absolute -end-16 -top-20 h-[340px] w-[340px] rotate-180 opacity-[0.12]" />
    </div>
  );
}

/**
 * The shell of every app screen. On a phone: one column with the tab bar at the bottom; on a tablet the same, a little
 * wider and framed; on a PC the whole window, with the tab bar as a menu at the side (owner, 2026-12-25; globals.css
 * "wide screens"). Signed-out public pages (Emergency, Breathing) get no tabs and no menu.
 */
export function AppShell({ user, children }: { user: ShellUser | null; children: ReactNode }) {
  const staff = !!user && user.role !== "parent";
  const path = usePathname();
  // Installed (run from the home screen, or the browser just installed it): the add-to-home-screen card never shows
  // again for this account (lib/install-card.ts).
  const signedIn = !!user;
  useEffect(() => {
    if (!signedIn) return;
    if (isStandalone()) reportInstalled();
    window.addEventListener("appinstalled", reportInstalled);
    return () => window.removeEventListener("appinstalled", reportInstalled);
  }, [signedIn]);
  return (
    <ShellContext.Provider value={user}>
      <OuterLeaves />
      <div className="app-frame app-wide" data-nav={user ? "" : undefined} data-mood={moodOf(path)} data-testid="app-frame">
        {/* Signed in, the Sage helper's orb floats above the tab bar: leave room so the last item never sits under it. */}
        <main id="main" className={user ? "min-h-dvh pb-[calc(var(--tabbar-h,0px)+5.5rem)]" : "min-h-dvh pb-[calc(var(--tabbar-h,0px)+1.5rem)]"}>
          {user?.renew && <RenewBanner by={user.renew.by} ended={user.renew.ended} />}
          {children}
        </main>
        {user && <TabBar staff={staff} />}
        {user && <SageHelper />}
      </div>
    </ShellContext.Provider>
  );
}
