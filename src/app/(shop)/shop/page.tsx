import type { Metadata } from "next";
import { getTheme } from "@/lib/site";
import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import { getCatalogAvailability, getCategories, getCollections, getProducts, type SortKey } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { getDept } from "@/lib/department-server";
import { DEPT_LABEL } from "@/lib/department";

export const metadata: Metadata = { title: "Shop" };

type SP = Promise<{ category?: string; collection?: string; q?: string; sort?: string }>;

export default async function ShopPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const sort = (["new", "price-asc", "price-desc"].includes(sp.sort ?? "") ? sp.sort : "new") as SortKey;
  const [theme, dept] = await Promise.all([getTheme(), getDept()]);
  const [products, categories, collections, availability] = await Promise.all([
    getProducts({ category: sp.category, collection: sp.collection, q: sp.q, sort, dept }),
    getCategories(),
    getCollections(dept),
    getCatalogAvailability(),
  ]);

  const href = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged = { ...sp, ...patch };
    Object.entries(merged).forEach(([k, v]) => v && next.set(k, v));
    const s = next.toString();
    return s ? `/shop?${s}` : "/shop";
  };
  const activeCollection = collections.find((c) => c.slug === sp.collection);
  const catName = categories.find((c) => c.slug === sp.category)?.name;
  const title = sp.q ? `Results for “${sp.q}”` : activeCollection?.name
    ?? (dept ? `${DEPT_LABEL[dept]}${catName ? ` · ${catName}` : ""}` : catName ?? theme.text.shopAllTitle);

  return (
    <div className="container-x py-10">
      <div className="mb-8">
        {dept && (sp.q || activeCollection) && <p className="eyebrow mb-2">{DEPT_LABEL[dept]}</p>}
        <h1 className="h-display text-4xl">{title}</h1>
        {activeCollection?.description && <p className="mt-2 text-muted">{activeCollection.description}</p>}
      </div>

      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <Link href={href({ category: undefined })}
            className={cn("btn-sm btn whitespace-nowrap border", !sp.category ? "border-ink bg-ink text-white" : "border-line")}>All</Link>
          {categories.map((c) => (
            <Link key={c.id} href={href({ category: c.slug })}
              className={cn("btn-sm btn whitespace-nowrap border", sp.category === c.slug ? "border-ink bg-ink text-white" : "border-line")}>
              {c.name}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted">Sort</span>
          {([["new", "Newest"], ["price-asc", "Price ↑"], ["price-desc", "Price ↓"]] as const).map(([k, label]) => (
            <Link key={k} href={href({ sort: k })} className={cn(sort === k ? "font-semibold underline underline-offset-4" : "text-muted")}>{label}</Link>
          ))}
        </div>
      </div>

      {products.length ? (
        <>
          <p className="mb-4 text-xs text-muted">{products.length} {products.length === 1 ? "item" : "items"}</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
            {products.map((p, i) => <ProductCard key={p.id} product={p} available={availability[p.id]} priority={i < 4} />)}
          </div>
        </>
      ) : (
        <div className="card p-12 text-center">
          <p className="font-semibold">Nothing here yet</p>
          <p className="mt-1 text-sm text-muted">Try another category or search term.</p>
          <Link href="/shop" className="btn-outline mt-6">Clear filters</Link>
        </div>
      )}
    </div>
  );
}
