"use client";
import { createContext, useContext } from "react";

/** renew: a paid membership ending within 5 days, or ended within the grace week (lib/membership.ts renewalDue). */
export interface ShellUser { name: string | null; role: string; renew?: { by: string; ended: boolean } | null }
export const ShellContext = createContext<ShellUser | null>(null);
/** The signed-in user (or null) for header buttons and navigation. */
export const useShellUser = () => useContext(ShellContext);
