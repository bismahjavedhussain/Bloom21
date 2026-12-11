"use client";
import { createContext, useContext } from "react";

export interface ShellUser { name: string | null; role: string }
export const ShellContext = createContext<ShellUser | null>(null);
/** The signed-in user (or null) for header buttons and navigation. */
export const useShellUser = () => useContext(ShellContext);
