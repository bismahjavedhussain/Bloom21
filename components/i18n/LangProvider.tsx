"use client";
import { createContext, useContext, type ReactNode } from "react";
import { ALL_LANGS, type Lang } from "@/lib/i18n";

const LangsContext = createContext<Lang[]>(ALL_LANGS);

/** Provides the visitor's chosen languages (read from the b21_langs cookie by the root layout) to client components. */
export function LangProvider({ langs, children }: { langs: Lang[]; children: ReactNode }) {
  return <LangsContext.Provider value={langs}>{children}</LangsContext.Provider>;
}

export const useLangs = () => useContext(LangsContext);
