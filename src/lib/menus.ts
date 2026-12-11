import type { MegaMenu, MenuLink, Theme } from "./site-types";

type Avail = { women: string[]; men: string[]; all: string[] };

/** True when a /shop link points at categories with nothing on sale (for that department). */
function isEmptyLink(href: string, avail: Avail): boolean {
  if (!href.startsWith("/shop?")) return false;
  const q = new URLSearchParams(href.slice(6));
  const cats = (q.get("category") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  if (!cats.length) return false;
  const dept = q.get("dept");
  const have = new Set(dept === "women" || dept === "men" ? avail[dept] : avail.all);
  return !cats.some((c) => have.has(c));
}

function filterMenu(m: MegaMenu, avail: Avail): MegaMenu {
  const keep = (l: MenuLink) => !isEmptyLink(l.href, avail);
  return { ...m, columns: m.columns.map((c) => ({ ...c, links: c.links.filter(keep) })).filter((c) => c.links.length > 0) };
}

/** Removes menu links to empty categories when the "hide empty" option is on. */
export function visibleMenus(theme: Theme, avail: Avail | null): Theme["menus"] {
  if (!theme.menus.hideEmpty || !avail) return theme.menus;
  return { ...theme.menus, women: filterMenu(theme.menus.women, avail), men: filterMenu(theme.menus.men, avail) };
}
