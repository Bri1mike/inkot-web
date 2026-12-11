import type { Metadata } from "next";
import { getTheme } from "@/lib/site";
import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import { getCatalogAvailability, getCategories, getCategoryAvailability, getCollections, getProducts, getSalesRank, getVariantStock, type SortKey } from "@/lib/catalog";
import { ShopFilters, sortSizes } from "@/components/shop-filters";
import { cn } from "@/lib/utils";
import { getDept } from "@/lib/department-server";
import { DEPT_LABEL, isDept } from "@/lib/department";
import { RememberDept } from "@/components/department-switch";

export const metadata: Metadata = { title: "Shop" };

type SP = Promise<{ dept?: string; title?: string; category?: string; collection?: string; q?: string; sort?: string; size?: string | string[]; color?: string | string[]; min?: string; max?: string }>;
const list = (v?: string | string[]) => (Array.isArray(v) ? v : v ? [v] : []).flatMap((x) => x.split(",")).map((x) => x.trim()).filter(Boolean).slice(0, 20);
const num = (v?: string) => { const n = Number(v); return v && Number.isFinite(n) && n >= 0 ? n : undefined; };

export default async function ShopPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const sort = (["new", "price-asc", "price-desc", "best"].includes(sp.sort ?? "") ? sp.sort : "new") as SortKey;
  const fState = { sizes: list(sp.size), colors: list(sp.color), min: num(sp.min), max: num(sp.max) };
  const [theme, cookieDept] = await Promise.all([getTheme(), getDept()]);
  // Menu links carry ?dept=… so they open the right department; that choice is then remembered.
  const urlDept = isDept(sp.dept) ? sp.dept : null;
  const dept = urlDept ?? cookieDept;
  const [allProducts, categories, collections, availability, variantStock, salesRank, catAvail] = await Promise.all([
    getProducts({ category: sp.category, collection: sp.collection, q: sp.q, sort: sort === "best" ? "new" : sort, dept }),
    getCategories(),
    getCollections(dept),
    getCatalogAvailability(),
    getVariantStock(),
    sort === "best" ? getSalesRank() : Promise.resolve({} as Record<string, number>),
    getCategoryAvailability(),
  ]);
  // Filter options come from the products in view; sizes only count when in stock.
  const inView = new Set(allProducts.map((p) => p.id));
  const stockInView = variantStock.filter((v) => inView.has(v.product_id));
  const sizeOptions = sortSizes([...new Set(stockInView.filter((v) => v.size && v.available > 0).map((v) => v.size!))]);
  const colorOptions = [...new Map(stockInView.filter((v) => v.color).map((v) => [v.color!, { name: v.color!, hex: v.color_hex }])).values()];
  const prices = allProducts.map((p) => p.price_pesewas / 100);
  const priceRange: [number, number] = prices.length ? [Math.floor(Math.min(...prices)), Math.ceil(Math.max(...prices))] : [0, 0];
  let products = allProducts.filter((p) => {
    const vs = stockInView.filter((v) => v.product_id === p.id);
    if (fState.sizes.length && !vs.some((v) => v.size && fState.sizes.includes(v.size) && v.available > 0 && (!fState.colors.length || fState.colors.includes(v.color ?? "")))) return false;
    if (fState.colors.length && !vs.some((v) => fState.colors.includes(v.color ?? ""))) return false;
    if (fState.min != null && p.price_pesewas < fState.min * 100) return false;
    if (fState.max != null && p.price_pesewas > fState.max * 100) return false;
    return true;
  });
  if (sort === "best") products = [...products].sort((a, b) => (salesRank[b.id] ?? 0) - (salesRank[a.id] ?? 0));

  const href = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged: Record<string, string | string[] | undefined> = { ...sp, ...patch };
    Object.entries(merged).forEach(([k, v]) => (Array.isArray(v) ? v : v ? [v] : []).forEach((x) => next.append(k, x)));
    const s = next.toString();
    return s ? `/shop?${s}` : "/shop";
  };
  const activeCollection = collections.find((c) => c.slug === sp.collection);
  const activeCats = (sp.category ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const catName = (sp.title ?? "").trim().slice(0, 40) || (activeCats.length === 1 ? categories.find((c) => c.slug === activeCats[0])?.name : undefined);
  // Only show category chips that have something to buy in this department (plus the ones selected).
  const stocked = new Set(dept ? catAvail[dept] : catAvail.all);
  const chips = categories.filter((c) => stocked.has(c.slug) || activeCats.includes(c.slug));
  const title = sp.q ? `Results for “${sp.q}”` : activeCollection?.name
    ?? (dept ? `${DEPT_LABEL[dept]}${catName ? ` · ${catName}` : ""}` : catName ?? theme.text.shopAllTitle);

  return (
    <div className="container-x py-10">
      {urlDept && urlDept !== cookieDept && <RememberDept dept={urlDept} />}
      <div className="mb-8">
        {dept && (sp.q || activeCollection) && <p className="eyebrow mb-2">{DEPT_LABEL[dept]}</p>}
        <h1 className="h-display text-4xl">{title}</h1>
        {activeCollection?.description && <p className="mt-2 text-muted">{activeCollection.description}</p>}
      </div>

      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <Link href={href({ category: undefined, title: undefined })}
            className={cn("btn-sm btn whitespace-nowrap border", !sp.category ? "border-ink bg-ink text-white" : "border-line")}>All</Link>
          {chips.map((c) => (
            <Link key={c.id} href={href({ category: c.slug, title: undefined })}
              className={cn("btn-sm btn whitespace-nowrap border", activeCats.includes(c.slug) ? "border-ink bg-ink text-white" : "border-line")}>
              {c.name}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <ShopFilters sizes={sizeOptions} colors={colorOptions} state={fState} priceRange={priceRange}
            keep={{ dept: sp.dept, title: sp.title, category: sp.category, collection: sp.collection, q: sp.q, sort: sp.sort }}
            clearHref={href({ size: undefined, color: undefined, min: undefined, max: undefined })} />
          <span className="text-muted">Sort</span>
          {([["new", "Newest"], ["best", "Best selling"], ["price-asc", "Price ↑"], ["price-desc", "Price ↓"]] as const).map(([k, label]) => (
            <Link key={k} href={href({ sort: k })} className={cn(sort === k ? "font-semibold underline underline-offset-4" : "text-muted")}>{label}</Link>
          ))}
        </div>
      </div>

      {products.length ? (
        <>
          <p className="mb-4 text-xs text-muted">{products.length} {products.length === 1 ? "item" : "items"}
            {[...fState.sizes.map((x) => `Size ${x}`), ...fState.colors, fState.min != null ? `From GH₵${fState.min}` : "", fState.max != null ? `Up to GH₵${fState.max}` : ""].filter(Boolean).map((t) => <span key={t} className="ml-2 rounded-full bg-paper px-2 py-0.5 font-medium text-ink">{t}</span>)}</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
            {products.map((p, i) => <ProductCard key={p.id} product={p} available={availability[p.id]} priority={i < 4} />)}
          </div>
        </>
      ) : (
        <div className="card p-12 text-center">
          {fState.sizes.length || fState.colors.length || fState.min != null || fState.max != null ? (<>
            <p className="font-semibold">No pieces match these filters</p>
            <p className="mt-1 text-sm text-muted">Try fewer filters.</p>
            <Link href={href({ size: undefined, color: undefined, min: undefined, max: undefined })} className="btn-outline mt-6">Clear filters</Link>
          </>) : activeCats.length ? (<>
            <p className="font-semibold">Coming soon</p>
            <p className="mt-1 text-sm text-muted">We&apos;re working on new {catName ? catName.toLowerCase() : "pieces"}{dept ? ` for ${DEPT_LABEL[dept].toLowerCase()}` : ""}. Check out what&apos;s new in the meantime.</p>
            <Link href={dept ? `/shop?dept=${dept}&sort=new` : "/shop?sort=new"} className="btn-outline mt-6">See what&apos;s new</Link>
          </>) : (<>
            <p className="font-semibold">Nothing here yet</p>
            <p className="mt-1 text-sm text-muted">Try another category or search term.</p>
            <Link href="/shop" className="btn-outline mt-6">See all products</Link>
          </>)}
        </div>
      )}
    </div>
  );
}
