import "server-only";
import { createPublicClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { Dept } from "@/lib/department";
import type { Category, Collection, DeliveryZone, PickupPoint, ProductWithRelations, StoreSettings } from "@/lib/types";

const PRODUCT_SELECT =
  "*, product_media(*), product_variants(*), categories(name, slug), collections(name, slug)";

export type SortKey = "new" | "price-asc" | "price-desc" | "best";

function sortRelations(p: ProductWithRelations): ProductWithRelations {
  p.product_media = [...(p.product_media ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  p.product_variants = [...(p.product_variants ?? [])]
    .filter((v) => v.is_active)
    .sort((a, b) => a.sort_order - b.sort_order);
  return p;
}

export async function getProducts(opts: {
  category?: string; collection?: string; q?: string; sort?: SortKey; featured?: boolean; limit?: number; dept?: Dept | null;
} = {}): Promise<ProductWithRelations[]> {
  if (!isSupabaseConfigured()) return [];
  const sb = createPublicClient();
  let catIds: string[] | undefined;
  let colId: string | undefined;
  if (opts.category) {
    // One slug, or several separated by commas (e.g. all "Tops" from the menu).
    const slugs = opts.category.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 20);
    const { data } = await sb.from("categories").select("id").in("slug", slugs);
    if (!data?.length) return [];
    catIds = data.map((c) => c.id);
  }
  if (opts.collection) {
    const { data } = await sb.from("collections").select("id").eq("slug", opts.collection).maybeSingle();
    if (!data) return [];
    colId = data.id;
  }

  let query = sb.from("products").select(PRODUCT_SELECT).eq("status", "active");
  if (catIds) query = catIds.length === 1 ? query.eq("category_id", catIds[0]) : query.in("category_id", catIds);
  if (colId) query = query.eq("collection_id", colId);
  if (opts.featured) query = query.eq("is_featured", true);
  if (opts.dept) query = query.in("gender", [opts.dept, "unisex"]);
  if (opts.q) {
    const term = opts.q.replace(/[%,()]/g, " ").trim().slice(0, 60);
    if (term) query = query.or(`name.ilike.%${term}%,description.ilike.%${term}%,fabric.ilike.%${term}%`);
  }
  if (opts.sort === "price-asc") query = query.order("price_pesewas", { ascending: true });
  else if (opts.sort === "price-desc") query = query.order("price_pesewas", { ascending: false });
  else query = query.order("published_at", { ascending: false, nullsFirst: false });
  if (opts.limit) query = query.limit(opts.limit);

  const { data, error } = await query;
  if (error) {
    console.error("getProducts", error.message);
    return [];
  }
  return (data as ProductWithRelations[]).map(sortRelations);
}

export async function getProductBySlug(slug: string): Promise<ProductWithRelations | null> {
  if (!isSupabaseConfigured()) return null;
  const { data } = await createPublicClient()
    .from("products").select(PRODUCT_SELECT).eq("slug", slug).eq("status", "active").maybeSingle();
  return data ? sortRelations(data as ProductWithRelations) : null;
}

export async function getAvailability(productId: string): Promise<Record<string, number>> {
  if (!isSupabaseConfigured()) return {};
  const { data } = await createPublicClient().rpc("product_availability", { p_product_id: productId });
  return Object.fromEntries(((data ?? []) as { variant_id: string; available: number }[]).map((r) => [r.variant_id, r.available]));
}

export async function getCatalogAvailability(): Promise<Record<string, number>> {
  if (!isSupabaseConfigured()) return {};
  const { data } = await createPublicClient().rpc("catalog_availability");
  return Object.fromEntries(((data ?? []) as { product_id: string; available: number }[]).map((r) => [r.product_id, r.available]));
}

export async function getCategories(): Promise<Category[]> {
  if (!isSupabaseConfigured()) return [];
  const { data } = await createPublicClient().from("categories").select("*").order("sort_order");
  return (data ?? []) as Category[];
}

export async function getCollections(dept?: Dept | null): Promise<Collection[]> {
  if (!isSupabaseConfigured()) return [];
  let q = createPublicClient().from("collections").select("*").eq("is_active", true);
  if (dept) q = q.in("gender", [dept, "all"]);
  const { data } = await q.order("sort_order");
  return (data ?? []) as Collection[];
}

export async function getDeliveryZones(): Promise<DeliveryZone[]> {
  if (!isSupabaseConfigured()) return [];
  const { data } = await createPublicClient().from("delivery_zones").select("*").eq("is_active", true).order("sort_order");
  return (data ?? []) as DeliveryZone[];
}

export const DEFAULT_SETTINGS: StoreSettings = { free_delivery_threshold_pesewas: null, cod_enabled: false, cod_max_pesewas: null, pickup_enabled: false };

export async function getStoreSettings(): Promise<StoreSettings> {
  if (!isSupabaseConfigured()) return DEFAULT_SETTINGS;
  const { data } = await createPublicClient().from("store_settings").select("*").maybeSingle();
  return (data as StoreSettings) ?? DEFAULT_SETTINGS;
}

export async function getPickupPoints(): Promise<PickupPoint[]> {
  if (!isSupabaseConfigured()) return [];
  const { data } = await createPublicClient().from("pickup_points").select("*").eq("is_active", true).order("sort_order");
  return (data ?? []) as PickupPoint[];
}

/** Ranked "complete the look" products for the given products, with live availability. */
export async function getRecommendations(productIds: string[], limit = 4, dept?: Dept | null): Promise<ProductWithRelations[]> {
  if (!isSupabaseConfigured() || productIds.length === 0) return [];
  const sb = createPublicClient();
  const { data: ranked } = await sb.rpc("recommend_products", { p_product_ids: productIds, p_limit: dept ? 12 : limit });
  const ids = ((ranked ?? []) as { product_id: string }[]).map((r) => r.product_id);
  if (!ids.length) return [];
  const { data } = await sb.from("products").select(PRODUCT_SELECT).in("id", ids).eq("status", "active");
  const byId = new Map(((data ?? []) as ProductWithRelations[]).map((p) => [p.id, sortRelations(p)]));
  return ids.map((id) => byId.get(id)).filter((p): p is ProductWithRelations => Boolean(p))
    .filter((p) => !dept || p.gender === dept || p.gender === "unisex").slice(0, limit);
}

export async function getVariantAvailability(productIds: string[]): Promise<Record<string, number>> {
  if (!isSupabaseConfigured() || !productIds.length) return {};
  const sb = createPublicClient();
  const results = await Promise.all(productIds.map((id) => sb.rpc("product_availability", { p_product_id: id })));
  const out: Record<string, number> = {};
  results.forEach((r) => ((r.data ?? []) as { variant_id: string; available: number }[]).forEach((x) => { out[x.variant_id] = x.available; }));
  return out;
}

export interface VariantStock { variant_id: string; product_id: string; size: string | null; color: string | null; color_hex: string | null; available: number }

/** Every active size/colour with its stock, for shop filters. */
export async function getVariantStock(): Promise<VariantStock[]> {
  if (!isSupabaseConfigured()) return [];
  const { data } = await createPublicClient().rpc("catalog_variant_stock");
  return (data ?? []) as VariantStock[];
}

/** Units sold per product over the last few months, for "Best selling". */
export async function getSalesRank(): Promise<Record<string, number>> {
  if (!isSupabaseConfigured()) return {};
  const { data } = await createPublicClient().rpc("product_sales_rank");
  return Object.fromEntries(((data ?? []) as { product_id: string; units: number }[]).map((r) => [r.product_id, r.units]));
}

export async function getProductReviews(productId: string) {
  if (!isSupabaseConfigured()) return { rating: null, reviews: [] };
  const sb = createPublicClient();
  const [{ data: rating }, { data: reviews }] = await Promise.all([
    sb.rpc("product_rating", { p_product_id: productId }).maybeSingle(),
    sb.from("reviews").select("id, rating, title, body, author_name, size_bought, fit, photos, verified, created_at")
      .eq("product_id", productId).eq("status", "approved").order("created_at", { ascending: false }).limit(30),
  ]);
  const raw = rating as Record<string, string | number | null> | null;
  // Postgres numbers can arrive as strings; normalise them once here.
  const r = raw ? (Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v == null ? null : Number(v)])) as unknown as import("@/components/product-reviews").Rating) : null;
  return { rating: r && r.total > 0 ? r : null, reviews: (reviews ?? []) as import("@/components/product-reviews").Review[] };
}

/** Category slugs that have at least one live product, per department (unisex counts for both). */
export async function getCategoryAvailability(): Promise<{ women: string[]; men: string[]; all: string[] }> {
  const empty = { women: [], men: [], all: [] };
  if (!isSupabaseConfigured()) return empty;
  const { data, error } = await createPublicClient().from("products").select("gender, category:categories(slug)").eq("status", "active");
  if (error || !data) return empty;
  const out = { women: new Set<string>(), men: new Set<string>(), all: new Set<string>() };
  for (const p of data as unknown as { gender: string | null; category: { slug: string } | null }[]) {
    const slug = p.category?.slug;
    if (!slug) continue;
    out.all.add(slug);
    if (p.gender === "women" || p.gender === "unisex" || !p.gender) out.women.add(slug);
    if (p.gender === "men" || p.gender === "unisex" || !p.gender) out.men.add(slug);
  }
  return { women: [...out.women], men: [...out.men], all: [...out.all] };
}
