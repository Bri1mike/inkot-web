import "server-only";
import { createPublicClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { Category, Collection, DeliveryZone, ProductWithRelations } from "@/lib/types";

const PRODUCT_SELECT =
  "*, product_media(*), product_variants(*), categories(name, slug), collections(name, slug)";

export type SortKey = "new" | "price-asc" | "price-desc";

function sortRelations(p: ProductWithRelations): ProductWithRelations {
  p.product_media = [...(p.product_media ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  p.product_variants = [...(p.product_variants ?? [])]
    .filter((v) => v.is_active)
    .sort((a, b) => a.sort_order - b.sort_order);
  return p;
}

export async function getProducts(opts: {
  category?: string; collection?: string; q?: string; sort?: SortKey; featured?: boolean; limit?: number;
} = {}): Promise<ProductWithRelations[]> {
  if (!isSupabaseConfigured()) return [];
  const sb = createPublicClient();
  let catId: string | undefined;
  let colId: string | undefined;
  if (opts.category) {
    const { data } = await sb.from("categories").select("id").eq("slug", opts.category).maybeSingle();
    if (!data) return [];
    catId = data.id;
  }
  if (opts.collection) {
    const { data } = await sb.from("collections").select("id").eq("slug", opts.collection).maybeSingle();
    if (!data) return [];
    colId = data.id;
  }

  let query = sb.from("products").select(PRODUCT_SELECT).eq("status", "active");
  if (catId) query = query.eq("category_id", catId);
  if (colId) query = query.eq("collection_id", colId);
  if (opts.featured) query = query.eq("is_featured", true);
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

export async function getCollections(): Promise<Collection[]> {
  if (!isSupabaseConfigured()) return [];
  const { data } = await createPublicClient().from("collections").select("*").eq("is_active", true).order("sort_order");
  return (data ?? []) as Collection[];
}

export async function getDeliveryZones(): Promise<DeliveryZone[]> {
  if (!isSupabaseConfigured()) return [];
  const { data } = await createPublicClient().from("delivery_zones").select("*").eq("is_active", true).order("sort_order");
  return (data ?? []) as DeliveryZone[];
}
