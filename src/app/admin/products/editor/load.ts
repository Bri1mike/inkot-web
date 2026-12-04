import "server-only";
import { randomUUID } from "node:crypto";
import { requireStaff } from "@/lib/admin";
import { toCedis } from "@/lib/money";
import type { ProductMedia, ProductVariant } from "@/lib/types";
import { MEASURE_SETS, autoSku, variantKey, type EditorState, type RelatedItem } from "./types";

export async function loadEditor(productId: string | null) {
  const { sb, can } = await requireStaff({ perm: "catalog" });
  const [{ data: categories }, { data: collections }, { data: catalogRows }] = await Promise.all([
    sb.from("categories").select("id, name, slug").order("sort_order"),
    sb.from("collections").select("id, name").order("sort_order"),
    sb.from("products").select("id, name, product_media(url, kind, sort_order)").neq("status", "archived").order("name").limit(500),
  ]);
  const catalog: RelatedItem[] = (catalogRows ?? []).map((p) => {
    const media = [...((p.product_media ?? []) as { url: string; kind: string; sort_order: number }[])].sort((a, b) => a.sort_order - b.sort_order);
    return { id: p.id, name: p.name, image: media.find((m) => m.kind === "image")?.url ?? null };
  });

  if (!productId) {
    const seq = String((catalog.length + 1)).padStart(3, "0");
    const initial: EditorState = {
      id: randomUUID(), isNew: true, name: "", description: "", status: "draft", category_id: "", collection_id: "",
      tags: [], stock_class: "ready_to_wear", is_featured: false, gender: "unisex", price: "", compare_at: "", fabric: "", fit_notes: "",
      stretch: "", thickness: "", transparency: "", care: "", model_info: "", slug: "", media: [], colors: [], sizes: [],
      skuPrefix: `INK-XX-${seq}`, variants: {}, chartType: "tops", sizeChart: {}, related: [],
    };
    return { initial, categories: categories ?? [], collections: collections ?? [], catalog, stock: {}, canInventory: can("inventory") };
  }

  const [{ data: p }, { data: rel }, { data: stockRows }] = await Promise.all([
    sb.from("products").select("*, product_media(*), product_variants(*)").eq("id", productId).maybeSingle(),
    sb.from("product_relations").select("related_id, sort_order").eq("product_id", productId).order("sort_order"),
    sb.from("variant_stock").select("variant_id, available, on_hand").eq("product_id", productId),
  ]);
  if (!p) return null;

  const variants = ([...(p.product_variants ?? [])] as ProductVariant[]).filter((v) => v.is_active).sort((a, b) => a.sort_order - b.sort_order || a.sku.localeCompare(b.sku));
  const media = ([...(p.product_media ?? [])] as ProductMedia[]).sort((a, b) => a.sort_order - b.sort_order);

  const colors: { name: string; hex: string }[] = [];
  const sizes: string[] = [];
  for (const v of variants) {
    if (v.color && !colors.some((c) => c.name === v.color)) colors.push({ name: v.color, hex: v.color_hex ?? "#CCCCCC" });
    if (v.size && !sizes.includes(v.size)) sizes.push(v.size);
  }
  const skuPrefix = variants[0]?.sku.split("-").slice(0, 3).join("-") ?? "INK-XX-001";
  const edits: EditorState["variants"] = {};
  const sizeChart: EditorState["sizeChart"] = {};
  let bottoms = 0;
  for (const v of variants) {
    edits[variantKey(v.color, v.size)] = {
      id: v.id, sku: v.sku, price: v.price_pesewas != null ? toCedis(v.price_pesewas) : "", barcode: v.barcode ?? "", initialStock: "",
    };
    if (v.size && v.measurements && Object.keys(v.measurements).length) {
      sizeChart[v.size] = { ...(sizeChart[v.size] ?? {}), ...Object.fromEntries(Object.entries(v.measurements).map(([k, val]) => [k, String(val)])) };
      if ("waist_cm" in v.measurements || "inseam_cm" in v.measurements) bottoms++;
    }
  }
  // Make sure combos that exist in the matrix but have no variant yet get a sensible SKU.
  for (const c of colors.length ? colors : [null]) for (const z of sizes.length ? sizes : [null]) {
    const k = variantKey(c?.name ?? null, z);
    if (!edits[k]) edits[k] = { sku: autoSku(skuPrefix, c?.name ?? null, z), price: "", barcode: "", initialStock: "" };
  }

  const related = (rel ?? []).map((r) => catalog.find((c) => c.id === r.related_id)).filter((r): r is RelatedItem => Boolean(r));
  const initial: EditorState = {
    id: p.id, isNew: false, name: p.name, description: p.description ?? "", status: p.status, category_id: p.category_id ?? "",
    collection_id: p.collection_id ?? "", tags: p.tags ?? [], stock_class: p.stock_class, is_featured: p.is_featured, gender: p.gender ?? "unisex",
    price: toCedis(p.price_pesewas), compare_at: p.compare_at_pesewas ? toCedis(p.compare_at_pesewas) : "",
    fabric: p.fabric ?? "", fit_notes: p.fit_notes ?? "", stretch: p.stretch ?? "", thickness: p.thickness ?? "",
    transparency: p.transparency ?? "", care: p.care ?? "", model_info: p.model_info ?? "", slug: p.slug,
    media: media.map((m) => ({ key: m.id, id: m.id, url: m.url, kind: m.kind, poster_url: m.poster_url, color: m.color, alt: m.alt })),
    colors, sizes, skuPrefix, variants: edits, chartType: bottoms > 0 ? "bottoms" : "tops", sizeChart, related,
  };
  const stock = Object.fromEntries((stockRows ?? []).map((r) => [r.variant_id, { available: r.available, on_hand: r.on_hand }]));
  void MEASURE_SETS;
  return { initial, categories: categories ?? [], collections: collections ?? [], catalog, stock, canInventory: can("inventory") };
}
