"use server";
import { revalidatePath } from "next/cache";
import { dbError, requireStaff } from "@/lib/admin";
import { parseGHS } from "@/lib/money";
import { slugify } from "@/lib/utils";
import type { SavePayload } from "./types";
import { MEASURE_SETS } from "./types";

type Result = { ok: true; id: string; warnings: string[] } | { ok: false; error: string };

const STORAGE_MARKER = "/storage/v1/object/public/product-media/";

/** Saves everything on the product editor in one go (Shopify-style single save). */
export async function saveProductEditor(p: SavePayload): Promise<Result> {
  const { sb, can } = await requireStaff({ perm: "catalog" });
  const warnings: string[] = [];

  const name = p.name.trim();
  if (!name) return { ok: false, error: "Add a title for the product." };
  const price = parseGHS(p.price);
  if (price == null) return { ok: false, error: "Enter a valid price." };
  const compareAt = p.compare_at.trim() ? parseGHS(p.compare_at) : null;
  if (compareAt != null && compareAt <= price) warnings.push("Compare-at price is not higher than the price, so no 'Sale' badge will show.");
  if (!p.variantRows.length) return { ok: false, error: "A product needs at least one variant." };

  const skus = p.variantRows.map((v) => v.sku.trim().toUpperCase());
  if (skus.some((s) => !s)) return { ok: false, error: "Every variant needs a SKU." };
  if (new Set(skus).size !== skus.length) return { ok: false, error: "Two variants have the same SKU." };

  // ---- product row --------------------------------------------------------
  const { data: current } = p.isNew ? { data: null } : await sb.from("products").select("published_at").eq("id", p.id).maybeSingle();
  const row = {
    name,
    slug: slugify(p.slug || name),
    description: p.description.trim() || null,
    category_id: p.category_id || null,
    collection_id: p.collection_id || null,
    status: p.status,
    stock_class: p.stock_class,
    price_pesewas: price,
    compare_at_pesewas: compareAt,
    fabric: p.fabric.trim() || null,
    fit_notes: p.fit_notes.trim() || null,
    stretch: p.stretch || null,
    thickness: p.thickness || null,
    transparency: p.transparency || null,
    care: p.care.trim() || null,
    model_info: p.model_info.trim() || null,
    is_featured: p.is_featured,
    gender: (["women", "men", "unisex"] as const).includes(p.gender) ? p.gender : "unisex",
    tags: p.tags.map((t) => t.trim().toLowerCase()).filter(Boolean),
    published_at: p.status === "active" ? (current?.published_at ?? new Date().toISOString()) : (current?.published_at ?? null),
  };
  const { error: prodErr } = p.isNew
    ? await sb.from("products").insert({ id: p.id, ...row })
    : await sb.from("products").update(row).eq("id", p.id);
  if (prodErr) return { ok: false, error: dbError(prodErr.message) };

  // ---- media ---------------------------------------------------------------
  const { data: dbMedia } = await sb.from("product_media").select("id, url").eq("product_id", p.id);
  const keep = new Set(p.media.filter((m) => m.id).map((m) => m.id));
  const removed = (dbMedia ?? []).filter((m) => !keep.has(m.id));
  if (removed.length) {
    await sb.from("product_media").delete().in("id", removed.map((m) => m.id));
    const paths = removed.map((m) => m.url).filter((u) => u.includes(STORAGE_MARKER)).map((u) => decodeURIComponent(u.split(STORAGE_MARKER)[1]));
    if (paths.length) await sb.storage.from("product-media").remove(paths);
  }
  for (const [i, m] of p.media.entries()) {
    const fields = { kind: m.kind, url: m.url, poster_url: m.poster_url, color: m.color || null, alt: m.alt || null, sort_order: i };
    const { error } = m.id
      ? await sb.from("product_media").update(fields).eq("id", m.id)
      : await sb.from("product_media").insert({ product_id: p.id, ...fields });
    if (error) return { ok: false, error: `Media: ${dbError(error.message)}` };
  }

  // ---- variants ------------------------------------------------------------
  const measureKeys = Array.from(new Set([...MEASURE_SETS.tops, ...MEASURE_SETS.bottoms].map((m) => m.key)));
  const measurementsFor = (size: string | null) => {
    const out: Record<string, number> = {};
    const chart = size ? p.sizeChart[size] : undefined;
    if (!chart) return out;
    for (const k of measureKeys) {
      const n = parseFloat(chart[k] ?? "");
      if (Number.isFinite(n) && n > 0) out[k] = n;
    }
    return out;
  };

  const { data: dbVariants } = await sb.from("product_variants").select("id").eq("product_id", p.id);
  const keepVariants = new Set(p.variantRows.filter((v) => v.id).map((v) => v.id));
  const newStock: { id: string; qty: number }[] = [];

  // Retire variants that were removed first, so their SKUs can be reused.
  for (const v of (dbVariants ?? []).filter((v) => !keepVariants.has(v.id))) {
    const { error } = await sb.from("product_variants").delete().eq("id", v.id);
    if (error) {
      await sb.from("product_variants").update({ is_active: false, sku: `${v.id.slice(0, 8)}-RETIRED` }).eq("id", v.id);
      warnings.push("A removed variant has stock history, so it was hidden instead of deleted.");
    }
  }

  for (const v of p.variantRows) {
    const fields = {
      sku: v.sku.trim().toUpperCase(),
      color: v.color, color_hex: v.color_hex, size: v.size,
      price_pesewas: v.price.trim() ? parseGHS(v.price) : null,
      barcode: v.barcode.trim() || null,
      measurements: measurementsFor(v.size),
      sort_order: v.sort_order,
      is_active: true,
    };
    if (v.id) {
      const { error } = await sb.from("product_variants").update(fields).eq("id", v.id);
      if (error) return { ok: false, error: `${fields.sku}: ${dbError(error.message)}` };
    } else {
      const { data, error } = await sb.from("product_variants").insert({ product_id: p.id, ...fields }).select("id").single();
      if (error) return { ok: false, error: `${fields.sku}: ${dbError(error.message)}` };
      const qty = parseInt(v.initialStock, 10);
      if (Number.isFinite(qty) && qty > 0) newStock.push({ id: data.id, qty });
    }
  }

  if (newStock.length) {
    if (!can("inventory")) {
      warnings.push("Opening stock was not added because you don't have Inventory access. Ask a colleague with Inventory access to add it.");
    } else {
      for (const s of newStock) {
        const { error } = await sb.rpc("adjust_stock", { p_variant_id: s.id, p_quantity: s.qty, p_type: "receipt", p_note: "Opening stock (product editor)" });
        if (error) warnings.push(`Opening stock: ${dbError(error.message)}`);
      }
    }
  }

  // ---- complete the look ---------------------------------------------------
  await sb.from("product_relations").delete().eq("product_id", p.id);
  const rel = p.related.filter((r) => r.id !== p.id).slice(0, 8);
  if (rel.length) {
    const { error } = await sb.from("product_relations").insert(rel.map((r, i) => ({ product_id: p.id, related_id: r.id, sort_order: i })));
    if (error) warnings.push(`Complete the look: ${dbError(error.message)}`);
  }

  revalidatePath("/admin/products");
  revalidatePath(`/admin/products/${p.id}`);
  revalidatePath(`/product/${row.slug}`);
  revalidatePath("/shop");
  revalidatePath("/");
  return { ok: true, id: p.id, warnings };
}
