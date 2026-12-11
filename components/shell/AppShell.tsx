"use client";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ShellContext, type ShellUser } from "./ShellContext";
import { TabBar } from "./TabBar";
import { SageHelper } from "@/components/sage/SageHelper";

/** Which section a path belongs to: picks the soft glow at the top of the frame. */
function moodOf(path: string): string {
  if (path.startsWith("/community")) return "community";
  if (path.startsWith("/child")) return "child";
  if (path.startsWith("/doctors")) return "doctors";
  if (path.startsWith("/settings") || path.startsWith("/admin") || path.startsWith("/voice-check")) return "settings";
  if (path.startsWith("/emergency")) return "emergency";
  return "sage";
}

/** Soft leaf sprigs around the frame on wide screens. Decorative only. */
export function OuterLeaves() {
  const sprig = (
    <>
      <path d="M200 392 C200 300 190 200 160 90" stroke="currentColor" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M186 250 C140 236 110 196 110 150 C156 160 182 200 186 250 Z" fill="currentColor" />
      <path d="M176 180 C216 160 236 120 230 80 C190 96 170 136 176 180 Z" fill="currentColor" opacity="0.8" />
      <path d="M194 320 C240 310 268 274 272 234 C226 238 200 274 194 320 Z" fill="currentColor" />
    </>
  );
  return (
    <div className="outer-leaves" aria-hidden="true">
      <svg viewBox="0 0 400 400" className="absolute -bottom-24 -start-20 h-[440px] w-[440px] opacity-[0.18]">{sprig}</svg>
      <svg viewBox="0 0 400 400" className="absolute -end-16 -top-20 h-[340px] w-[340px] rotate-180 opacity-[0.12]">{sprig}</svg>
    </div>
  );
}

/**
 * Every app screen lives in one phone-width frame, centred and softly framed on wide screens (user, 2026-12-11:
 * "a focused mobile home companion"), with the bottom tab bar inside it at every size. Signed-out public pages
 * (Emergency, Breathing) get no tabs.
 */
export function AppShell({ user, children }: { user: ShellUser | null; children: ReactNode }) {
  const staff = !!user && user.role !== "parent";
  const path = usePathname();
  return (
    <ShellContext.Provider value={user}>
      <OuterLeaves />
      <div className="app-frame" data-mood={moodOf(path)} data-testid="app-frame">
        {/* Signed in, the Sage helper's orb floats above the tab bar: leave room so the last item never sits under it. */}
        <main id="main" className={user ? "min-h-dvh pb-[calc(var(--tabbar-h,0px)+5.5rem)]" : "min-h-dvh pb-[calc(var(--tabbar-h,0px)+1.5rem)]"}>{children}</main>
        {user && <TabBar staff={staff} />}
        {user && <SageHelper />}
      </div>
    </ShellContext.Provider>
  );
}
