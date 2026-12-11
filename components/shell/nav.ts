import { Baby, LayoutDashboard, MessageCircleHeart, Stethoscope, UsersRound, type LucideIcon } from "lucide-react";
import { S } from "@/lib/i18n/strings";
import type { Msg } from "@/lib/i18n";

export interface Tab { id: string; href: string; label: Msg; icon: LucideIcon }

/** The four main sections (the user's request), plus Registry for health workers and admins. */
export const TABS: Tab[] = [
  { id: "sage", href: "/sage", label: S.common.tabSage, icon: MessageCircleHeart },
  { id: "community", href: "/community", label: S.common.tabCommunity, icon: UsersRound },
  { id: "child", href: "/child", label: S.common.tabChild, icon: Baby },
  { id: "doctors", href: "/doctors", label: S.common.tabDoctors, icon: Stethoscope },
];
export const STAFF_TAB: Tab = { id: "registry", href: "/admin", label: S.common.tabRegistry, icon: LayoutDashboard };

/**
 * The path as the app shows it. "/" and the old "/assistant" redirect to Sage, and offline the service worker answers
 * them with the saved Sage page, so they must render exactly like /sage (a different nav or helper there was a
 * hydration error, React #418, in the offline test).
 */
export const shownPath = (path: string) => (path === "/" || path === "/assistant" || path.startsWith("/assistant/") ? "/sage" : path);
export const isActive = (path: string, href: string) => { const p = shownPath(path); return p === href || p.startsWith(href + "/"); };
