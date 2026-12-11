import "server-only";
import { cache } from "react";
import { createClient, createPublicClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import defaults from "./site-defaults.json";
import { FONTS, type Section, type SitePage, type Theme } from "./site-types";

export const DEFAULT_THEME = defaults.theme as unknown as Theme;
export const DEFAULT_HOME_SECTIONS = defaults.homeSections as unknown as Section[];

/** Deep-merge saved theme over defaults so new settings always have a value. */
export function mergeTheme(saved: Partial<Theme> | null | undefined): Theme {
  const d = DEFAULT_THEME;
  const s = (saved ?? {}) as Partial<Theme>;
  return {
    ...d, ...s,
    brand: { ...d.brand, ...(s.brand ?? {}) },
    colors: { ...d.colors, ...(s.colors ?? {}) },
    typography: { ...d.typography, ...(s.typography ?? {}) },
    buttons: { ...d.buttons, ...(s.buttons ?? {}) },
    announcement: { ...d.announcement, ...(s.announcement ?? {}) },
    footer: { ...d.footer, ...(s.footer ?? {}) },
    contact: { ...d.contact, ...(s.contact ?? {}) },
    social: { ...d.social, ...(s.social ?? {}) },
    text: { ...d.text, ...(s.text ?? {}) },
    seo: { ...d.seo, ...(s.seo ?? {}) },
    nav: s.nav ?? d.nav,
    menus: {
      hideEmpty: s.menus?.hideEmpty ?? d.menus.hideEmpty,
      women: s.menus?.women ?? d.menus.women,
      men: s.menus?.men ?? d.menus.men,
    },
  };
}

export const getTheme = cache(async (): Promise<Theme> => {
  if (!isSupabaseConfigured()) return DEFAULT_THEME;
  const { data } = await createPublicClient().from("site_settings").select("theme").maybeSingle();
  return mergeTheme(data?.theme as Partial<Theme> | undefined);
});

/** Swap {{email}}, {{phone}}, {{whatsapp}}, {{hours}} and {{location}} in page text for the saved contact details. */
export function fillContactTokens(sections: Section[], contact: Theme["contact"]): Section[] {
  const json = JSON.stringify(sections).replace(/\{\{\s*(email|phone|whatsapp|hours|location)\s*\}\}/g,
    (_, k: keyof Theme["contact"]) => JSON.stringify(contact[k] ?? "").slice(1, -1));
  return JSON.parse(json) as Section[];
}

/** Published page, or the saved draft when a designer previews it. */
export async function getSitePage(slug: string, preview = false): Promise<{ page: SitePage; sections: Section[] } | null> {
  if (!isSupabaseConfigured()) return null;
  if (preview) {
    const sb = await createClient();
    const { data: can } = await sb.rpc("has_permission", { p_permission: "design" });
    if (can) {
      const { data } = await sb.from("pages").select("*, page_drafts(sections)").eq("slug", slug).maybeSingle();
      if (data) {
        const { page_drafts, ...page } = data as SitePage & { page_drafts: { sections: Section[] } | { sections: Section[] }[] | null };
        const draft = Array.isArray(page_drafts) ? page_drafts[0] : page_drafts;
        const theme = await getTheme();
        return { page, sections: fillContactTokens((draft?.sections ?? page.sections ?? []).filter((s) => s.enabled !== false), theme.contact) };
      }
    }
  }
  const { data } = await createPublicClient().from("pages").select("*").eq("slug", slug).eq("status", "published").maybeSingle();
  if (!data) return null;
  const page = data as SitePage;
  const theme = await getTheme();
  return { page, sections: fillContactTokens((page.sections ?? []).filter((s) => s.enabled !== false), theme.contact) };
}

const hexOk = (v: string, fb: string) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : fb);

/** CSS variables injected into <head>; all storefront styling reads from these. */
export function themeCss(t: Theme): string {
  const c = t.colors;
  const d = DEFAULT_THEME.colors;
  const heading = FONTS[t.typography.headingFont] ?? FONTS.archivo;
  const body = FONTS[t.typography.bodyFont] ?? FONTS.inter;
  const btnRadius = { pill: "9999px", rounded: "0.75rem", square: "0px" }[t.buttons.shape] ?? "9999px";
  const cardRadius = { square: "0px", rounded: "1rem", soft: "1.75rem" }[t.corners] ?? "1rem";
  const tracking = { tight: "-0.025em", normal: "0em", wide: "0.04em" }[t.typography.letterSpacing] ?? "-0.025em";
  const base = Math.min(Math.max(Number(t.typography.baseSize) || 16, 14), 19);
  const scale = Math.min(Math.max(Number(t.typography.headingScale) || 1, 0.8), 1.3);
  return `:root{
--color-ink:${hexOk(c.primary, d.primary)};--color-ink-soft:color-mix(in srgb,${hexOk(c.primary, d.primary)} 85%,#fff);
--color-flame:${hexOk(c.accent, d.accent)};--color-flame-dark:color-mix(in srgb,${hexOk(c.accent, d.accent)} 85%,#000);
--color-flame-light:color-mix(in oklch,${hexOk(c.accent, d.accent)} 55%,#fff);--color-spark:${hexOk(c.highlight, d.highlight)};--color-spark-ink:color-mix(in srgb,${hexOk(c.highlight, d.highlight)} 60%,#000);
--color-paper:${hexOk(c.soft, d.soft)};--site-bg:${hexOk(c.background, d.background)};--site-text:${hexOk(c.text, d.text)};
--font-display:${heading.family},ui-sans-serif,system-ui,sans-serif;--font-sans:${body.family},ui-sans-serif,system-ui,sans-serif;
--btn-radius:${btnRadius};--card-radius:${cardRadius};--heading-weight:${Number(t.typography.headingWeight) || 800};
--heading-transform:${t.typography.headingUppercase ? "uppercase" : "none"};--heading-tracking:${tracking};--heading-scale:${scale};
--text-3xl:${(1.875 * scale).toFixed(3)}rem;--text-4xl:${(2.25 * scale).toFixed(3)}rem;--text-5xl:${(3 * scale).toFixed(3)}rem;
--text-6xl:${(3.75 * scale).toFixed(3)}rem;--text-7xl:${(4.5 * scale).toFixed(3)}rem;
}
html{font-size:${(base / 16) * 100}%}${t.buttons.style === "outline" ? `
.storefront .btn-primary{background:transparent;color:var(--color-ink);box-shadow:inset 0 0 0 2px var(--color-ink)}
.storefront .btn-primary:hover{background:var(--color-ink);color:#fff}
.storefront .btn-accent{background:transparent;color:var(--color-flame);box-shadow:inset 0 0 0 2px var(--color-flame)}
.storefront .btn-accent:hover{background:var(--color-flame);color:#fff}` : ""}`;
}
