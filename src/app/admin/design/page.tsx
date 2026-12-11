import type { Metadata } from "next";
import { DEFAULT_THEME, getTheme } from "@/lib/site";
import { getCategories, getCollections } from "@/lib/catalog";
import { ThemeEditor } from "./theme-editor";
import type { LinkSuggestion } from "./menu-editor";

export const metadata: Metadata = { title: "Website design" };
export const dynamic = "force-dynamic";

export default async function DesignThemePage() {
  const [theme, categories, collections] = await Promise.all([getTheme(), getCategories(), getCollections(null)]);
  // Ready-made links offered while typing in any menu link box.
  const links: LinkSuggestion[] = [
    { href: "/women", label: "Women page" }, { href: "/men", label: "Men page" },
    ...(["women", "men"] as const).flatMap((d) => [
      { href: `/shop?dept=${d}&sort=new`, label: `${d === "women" ? "Women" : "Men"}: New in` },
      { href: `/shop?dept=${d}&sort=best`, label: `${d === "women" ? "Women" : "Men"}: Best sellers` },
      ...categories.map((c) => ({ href: `/shop?dept=${d}&category=${c.slug}`, label: `${d === "women" ? "Women" : "Men"}: ${c.name}` })),
    ]),
    ...categories.map((c) => ({ href: `/shop?category=${c.slug}`, label: `All: ${c.name}` })),
    ...collections.map((c) => ({ href: `/shop?collection=${c.slug}`, label: `Collection: ${c.name}` })),
    { href: "/collections", label: "All collections" }, { href: "/students", label: "Student discount" }, { href: "/model", label: "Model for KOTARE" },
  ];
  return <ThemeEditor initial={theme} defaults={DEFAULT_THEME} linkSuggestions={links} />;
}
