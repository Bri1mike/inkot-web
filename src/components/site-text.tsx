"use client";
import { createContext, useContext } from "react";
import defaults from "@/lib/site-defaults.json";
import type { TextKey } from "@/lib/site-types";

type Texts = Record<TextKey, string>;
const SiteTextContext = createContext<Texts>(defaults.theme.text as Texts);

export function SiteTextProvider({ text, children }: { text: Texts; children: React.ReactNode }) {
  return <SiteTextContext.Provider value={text}>{children}</SiteTextContext.Provider>;
}

export function useSiteText() {
  return useContext(SiteTextContext);
}
