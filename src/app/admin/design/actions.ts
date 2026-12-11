"use server";
import { revalidatePath } from "next/cache";
import { requireStaff, dbError } from "@/lib/admin";
import { mergeTheme } from "@/lib/site";
import { FONTS, type MegaMenu, type MenuLink, type Section, type Theme } from "@/lib/site-types";
import { PAGE_TEMPLATES, SECTION_BY_TYPE, newSection } from "@/lib/site-sections";

type Result = { ok?: boolean; error?: string; id?: string; slug?: string };

const hex = (v: unknown, fb: string) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fb);
const clip = (v: unknown, n = 300) => (typeof v === "string" ? v.slice(0, n) : "");
const safeHref = (v: unknown) => {
  const s = clip(v, 500).trim();
  return /^(\/|https?:\/\/|mailto:|tel:|#)/.test(s) || s === "" ? s : `/${s}`;
};
const safeUrl = (v: unknown) => {
  const s = clip(v, 1000).trim();
  return s && /^(\/|https:\/\/)/.test(s) ? s : null;
};

function refreshStorefront() {
  revalidatePath("/", "layout");
}

/** Clean what the browser sends so a bad value can never break the storefront. */
function sanitizeTheme(input: Theme): Theme {
  const t = mergeTheme(input);
  const d = mergeTheme(null);
  const fontOk = (k: string, fb: keyof typeof FONTS) => (k in FONTS ? (k as keyof typeof FONTS) : fb);
  return {
    brand: {
      name: clip(t.brand.name, 60) || d.brand.name,
      logoUrl: safeUrl(t.brand.logoUrl),
      logoDarkUrl: safeUrl(t.brand.logoDarkUrl),
      logoHeight: Math.min(Math.max(Number(t.brand.logoHeight) || 28, 16), 80),
      faviconUrl: safeUrl(t.brand.faviconUrl),
    },
    colors: {
      primary: hex(t.colors.primary, d.colors.primary), accent: hex(t.colors.accent, d.colors.accent), highlight: hex(t.colors.highlight, d.colors.highlight),
      soft: hex(t.colors.soft, d.colors.soft), background: hex(t.colors.background, d.colors.background), text: hex(t.colors.text, d.colors.text),
    },
    typography: {
      headingFont: fontOk(t.typography.headingFont, "archivo"),
      bodyFont: fontOk(t.typography.bodyFont, "inter"),
      baseSize: Math.min(Math.max(Number(t.typography.baseSize) || 16, 14), 19),
      headingWeight: [400, 500, 600, 700, 800, 900].includes(Number(t.typography.headingWeight)) ? Number(t.typography.headingWeight) : 800,
      headingUppercase: Boolean(t.typography.headingUppercase),
      headingScale: Math.min(Math.max(Number(t.typography.headingScale) || 1, 0.8), 1.3),
      letterSpacing: (["tight", "normal", "wide"] as const).includes(t.typography.letterSpacing) ? t.typography.letterSpacing : "tight",
    },
    buttons: {
      shape: (["pill", "rounded", "square"] as const).includes(t.buttons.shape) ? t.buttons.shape : "pill",
      style: t.buttons.style === "outline" ? "outline" : "solid",
    },
    corners: (["square", "rounded", "soft"] as const).includes(t.corners) ? t.corners : "rounded",
    announcement: { enabled: Boolean(t.announcement.enabled), text: clip(t.announcement.text, 200), href: safeHref(t.announcement.href) },
    nav: (t.nav ?? []).slice(0, 10).map((l) => ({
      label: clip(l.label, 40), href: safeHref(l.href), ...(l.badge ? { badge: clip(l.badge, 12) } : {}),
      ...(l.children?.length ? { children: cleanLinks(l.children, 12) } : {}),
    })).filter((l) => l.label),
    menus: {
      hideEmpty: Boolean(t.menus?.hideEmpty),
      women: cleanMenu(t.menus?.women, d.menus.women),
      men: cleanMenu(t.menus?.men, d.menus.men),
    },
    footer: {
      tagline: clip(t.footer.tagline, 300),
      bottomText: clip(t.footer.bottomText, 200),
      showSignup: t.footer.showSignup !== false,
      signupTitle: clip(t.footer.signupTitle, 100),
      signupText: clip(t.footer.signupText, 300),
      columns: (t.footer.columns ?? []).slice(0, 4).map((c) => ({
        title: clip(c.title, 40),
        links: (c.links ?? []).slice(0, 12).map((l) => ({ label: clip(l.label, 60), href: safeHref(l.href) })).filter((l) => l.label),
      })),
    },
    contact: Object.fromEntries(Object.keys(d.contact).map((k) => [k, clip((t.contact as Record<string, string> | undefined)?.[k], 200).trim()])) as Theme["contact"],
    social: Object.fromEntries(Object.keys(d.social).map((k) => [k, clip((t.social as Record<string, string>)[k], 200).trim()])) as Theme["social"],
    text: Object.fromEntries(Object.keys(d.text).map((k) => [k, clip((t.text as Record<string, string>)[k], 200) || (d.text as Record<string, string>)[k]])) as Theme["text"],
    seo: { title: clip(t.seo.title, 120) || d.seo.title, description: clip(t.seo.description, 320) },
  };
}

function cleanLinks(links: MenuLink[] | undefined, max: number): MenuLink[] {
  return (links ?? []).slice(0, max)
    .map((l) => ({ label: clip(l.label, 50), href: safeHref(l.href), ...(l.badge ? { badge: clip(l.badge, 12) } : {}) }))
    .filter((l) => l.label);
}

function cleanMenu(m: MegaMenu | undefined, fallback: MegaMenu): MegaMenu {
  if (!m) return fallback;
  return {
    columns: (m.columns ?? []).slice(0, 5).map((c) => ({
      title: clip(c.title, 40), ...(c.href ? { href: safeHref(c.href) } : {}), links: cleanLinks(c.links, 12),
    })).filter((c) => c.title || c.links.length),
    promo: {
      enabled: Boolean(m.promo?.enabled), title: clip(m.promo?.title, 60), text: clip(m.promo?.text, 140),
      href: safeHref(m.promo?.href), imageUrl: safeUrl(m.promo?.imageUrl ?? null),
    },
  };
}

export async function saveTheme(theme: Theme): Promise<Result> {
  const { sb, user } = await requireStaff({ perm: "design" });
  const clean = sanitizeTheme(theme);
  const { error } = await sb.from("site_settings").update({ theme: clean, updated_at: new Date().toISOString(), updated_by: user.id }).eq("id", true);
  if (error) return { error: dbError(error.message) };
  refreshStorefront();
  return { ok: true };
}

// ----------------------------------------------------------------- pages
function slugify(v: string) {
  return v.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

const RESERVED = new Set(["home", "admin", "api", "shop", "cart", "checkout", "account", "login", "preview", "women", "men", "track", "scan", "print"]);

export async function createPage(input: { title: string; slug?: string; template: string }): Promise<Result> {
  const { sb } = await requireStaff({ perm: "design" });
  const title = clip(input.title, 120).trim();
  if (!title) return { error: "Give the page a name." };
  const slug = slugify(input.slug || title);
  if (!slug) return { error: "Choose a web address using letters and numbers." };
  if (RESERVED.has(slug)) return { error: `“${slug}” is reserved. Choose another address.` };
  const tpl = PAGE_TEMPLATES.find((t) => t.key === input.template) ?? PAGE_TEMPLATES[0];
  const sections = tpl.sections.map((type) => newSection(type));
  const { data, error } = await sb.from("pages")
    .insert({ title, slug, kind: tpl.kind, sections, hide_header: false, hide_footer: false })
    .select("id, slug").single();
  if (error) return { error: error.code === "23505" ? "A page with that address already exists." : dbError(error.message) };
  return { ok: true, id: data.id, slug: data.slug };
}

export async function deletePage(id: string): Promise<Result> {
  const { sb } = await requireStaff({ perm: "design" });
  const { data: page } = await sb.from("pages").select("slug, kind").eq("id", id).maybeSingle();
  if (!page) return { error: "Page not found." };
  if (page.kind === "home" || page.kind === "department") return { error: "The home and department pages can't be deleted." };
  const { error } = await sb.from("pages").delete().eq("id", id);
  if (error) return { error: dbError(error.message) };
  revalidatePath(`/pages/${page.slug}`);
  revalidatePath("/admin/design/pages");
  return { ok: true };
}

/** Keep only known section types and clamp text so drafts stay well-formed. */
function sanitizeSections(input: unknown): Section[] {
  if (!Array.isArray(input)) return [];
  const clean = (v: unknown, depth = 0): unknown => {
    if (typeof v === "string") return v.slice(0, 5000);
    if (typeof v === "number") return Number.isFinite(v) ? v : 0;
    if (typeof v === "boolean" || v === null) return v;
    if (depth > 4) return null;
    if (Array.isArray(v)) return v.slice(0, 40).map((x) => clean(x, depth + 1));
    if (typeof v === "object") return Object.fromEntries(Object.entries(v as object).slice(0, 60).map(([k, x]) => [k.slice(0, 40), clean(x, depth + 1)]));
    return null;
  };
  return input.slice(0, 40).flatMap((raw) => {
    const s = raw as Partial<Section>;
    if (!s || typeof s !== "object" || !s.type || !(s.type in SECTION_BY_TYPE)) return [];
    return [{
      id: clip(s.id, 40) || newSection(s.type).id,
      type: s.type,
      enabled: s.enabled !== false,
      settings: (clean(s.settings ?? {}) ?? {}) as Record<string, unknown>,
    }];
  });
}

export async function saveDraft(pageId: string, sections: Section[]): Promise<Result> {
  const { sb, user } = await requireStaff({ perm: "design" });
  const { error } = await sb.from("page_drafts").upsert({
    page_id: pageId, sections: sanitizeSections(sections), updated_at: new Date().toISOString(), updated_by: user.id,
  });
  if (error) return { error: dbError(error.message) };
  return { ok: true };
}

export async function discardDraft(pageId: string): Promise<Result> {
  const { sb } = await requireStaff({ perm: "design" });
  const { error } = await sb.from("page_drafts").delete().eq("page_id", pageId);
  if (error) return { error: dbError(error.message) };
  return { ok: true };
}

export async function publishPage(pageId: string, sections: Section[]): Promise<Result> {
  const { sb } = await requireStaff({ perm: "design" });
  const { data, error } = await sb.from("pages")
    .update({ sections: sanitizeSections(sections), status: "published", published_at: new Date().toISOString() })
    .eq("id", pageId).select("slug, kind").single();
  if (error) return { error: dbError(error.message) };
  await sb.from("page_drafts").delete().eq("page_id", pageId);
  if (data.kind === "home") revalidatePath("/");
  else if (data.kind === "department") revalidatePath(`/${data.slug}`);
  else revalidatePath(`/pages/${data.slug}`);
  revalidatePath("/admin/design/pages");
  return { ok: true };
}

export async function unpublishPage(pageId: string): Promise<Result> {
  const { sb } = await requireStaff({ perm: "design" });
  const { data, error } = await sb.from("pages").update({ status: "draft" }).eq("id", pageId).not("kind", "in", "(home,department)").select("slug").maybeSingle();
  if (error) return { error: dbError(error.message) };
  if (!data) return { error: "The home and department pages are always live." };
  revalidatePath(`/pages/${data.slug}`);
  return { ok: true };
}

export async function savePageSettings(pageId: string, input: {
  title: string; slug: string; seo_title: string; seo_description: string; hide_header: boolean; hide_footer: boolean;
}): Promise<Result> {
  const { sb } = await requireStaff({ perm: "design" });
  const { data: before } = await sb.from("pages").select("slug, kind").eq("id", pageId).maybeSingle();
  if (!before) return { error: "Page not found." };
  const fixed = before.kind === "home" || before.kind === "department";
  const slug = fixed ? before.slug : slugify(input.slug);
  if (!slug) return { error: "Choose a web address using letters and numbers." };
  if (!fixed && RESERVED.has(slug)) return { error: `“${slug}” is reserved.` };
  const { error } = await sb.from("pages").update({
    title: clip(input.title, 120).trim() || "Untitled",
    slug,
    seo_title: clip(input.seo_title, 120) || null,
    seo_description: clip(input.seo_description, 320) || null,
    hide_header: fixed ? false : Boolean(input.hide_header),
    hide_footer: fixed ? false : Boolean(input.hide_footer),
  }).eq("id", pageId);
  if (error) return { error: error.code === "23505" ? "Another page already uses that address." : dbError(error.message) };
  revalidatePath(before.kind === "department" ? `/${before.slug}` : `/pages/${before.slug}`);
  if (slug !== before.slug) revalidatePath(`/pages/${slug}`);
  return { ok: true, slug };
}

export async function removeSubscriber(id: string): Promise<Result> {
  const { sb } = await requireStaff({ perm: "design" });
  const { error } = await sb.from("newsletter_subscribers").delete().eq("id", id);
  if (error) return { error: dbError(error.message) };
  revalidatePath("/admin/design/subscribers");
  return { ok: true };
}
