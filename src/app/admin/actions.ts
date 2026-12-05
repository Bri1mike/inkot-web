"use server";
import { kickEmails } from "@/lib/emails/kick";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbError, requireStaff, type ActionResult } from "@/lib/admin";
import { parseGHS } from "@/lib/money";
import { slugify } from "@/lib/utils";
import type { OrderStatus } from "@/lib/types";

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return v == null ? "" : String(v).trim();
};
const optional = (fd: FormData, k: string) => str(fd, k) || null;
const int = (fd: FormData, k: string, fallback = 0) => {
  const n = parseInt(str(fd, k), 10);
  return Number.isFinite(n) ? n : fallback;
};

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------
export async function saveProduct(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "catalog" });
  const id = optional(fd, "id");
  const name = str(fd, "name");
  const price = parseGHS(fd.get("price"));
  if (!name) return { error: "Name is required" };
  if (price == null) return { error: "Enter a valid price" };
  const status = str(fd, "status") as "draft" | "active" | "archived";

  const row = {
    name,
    slug: slugify(str(fd, "slug") || name),
    description: optional(fd, "description"),
    category_id: optional(fd, "category_id"),
    collection_id: optional(fd, "collection_id"),
    status,
    stock_class: (str(fd, "stock_class") || "ready_to_wear") as "ready_to_wear" | "blank",
    price_pesewas: price,
    compare_at_pesewas: parseGHS(fd.get("compare_at")),
    fabric: optional(fd, "fabric"),
    care: optional(fd, "care"),
    fit_notes: optional(fd, "fit_notes"),
    stretch: optional(fd, "stretch"),
    thickness: optional(fd, "thickness"),
    transparency: optional(fd, "transparency"),
    model_info: optional(fd, "model_info"),
    is_featured: fd.get("is_featured") === "on",
    tags: str(fd, "tags").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
  };

  if (id) {
    const { data: current } = await sb.from("products").select("published_at").eq("id", id).single();
    const { error } = await sb.from("products").update({
      ...row, published_at: status === "active" && !current?.published_at ? new Date().toISOString() : current?.published_at,
    }).eq("id", id);
    if (error) return { error: dbError(error.message) };
    revalidatePath("/admin/products");
    revalidatePath(`/product/${row.slug}`);
    revalidatePath("/shop");
    revalidatePath("/");
    return { ok: true, message: "Saved" };
  }

  const { data, error } = await sb.from("products").insert({
    ...row, published_at: status === "active" ? new Date().toISOString() : null,
  }).select("id").single();
  if (error) return { error: dbError(error.message) };
  revalidatePath("/admin/products");
  redirect(`/admin/products/${data.id}?created=1`);
}

const variantSchema = z.object({
  color: z.string().trim().max(40).optional().default(""),
  color_hex: z.string().trim().regex(/^#?[0-9a-fA-F]{6}$/).optional().or(z.literal("")).default(""),
  sizes: z.string().trim().max(200),
  sku_prefix: z.string().trim().min(3).max(30),
});

/** Creates one variant per size for a colour, e.g. KOT-TS-001-BLK-M */
export async function addVariants(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "catalog" });
  const productId = str(fd, "product_id");
  const parsed = variantSchema.safeParse({
    color: str(fd, "color"), color_hex: str(fd, "color_hex"), sizes: str(fd, "sizes"), sku_prefix: str(fd, "sku_prefix"),
  });
  if (!parsed.success) return { error: "Check the colour code (e.g. #0B0B0B), sizes and SKU prefix." };
  const { color, color_hex, sizes, sku_prefix } = parsed.data;
  const sizeList = sizes.split(/[\s,]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
  const list = sizeList.length ? sizeList : [""];
  const colorCode = color ? color.replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase() : "";
  const price = parseGHS(fd.get("price"));
  const { count } = await sb.from("product_variants").select("id", { count: "exact", head: true }).eq("product_id", productId);

  const rows = list.map((size, i) => ({
    product_id: productId,
    color: color || null,
    color_hex: color_hex ? (color_hex.startsWith("#") ? color_hex : `#${color_hex}`).toUpperCase() : null,
    size: size || null,
    sku: [sku_prefix.toUpperCase(), colorCode, size].filter(Boolean).join("-"),
    price_pesewas: price,
    reorder_point: int(fd, "reorder_point", 5),
    reorder_qty: int(fd, "reorder_qty", 20),
    sort_order: (count ?? 0) + i,
  }));
  const { error } = await sb.from("product_variants").insert(rows);
  if (error) return { error: dbError(error.message) };
  revalidatePath(`/admin/products/${productId}`);
  return { ok: true, message: `Added ${rows.length} variant${rows.length > 1 ? "s" : ""}` };
}

export async function updateVariant(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "catalog" });
  const id = str(fd, "id");
  const measurements: Record<string, number> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("m_") && String(v).trim() !== "") {
      const n = parseFloat(String(v));
      if (Number.isFinite(n)) measurements[k.slice(2)] = n;
    }
  }
  const { error } = await sb.from("product_variants").update({
    sku: str(fd, "sku").toUpperCase(),
    barcode: optional(fd, "barcode"),
    color: optional(fd, "color"),
    color_hex: optional(fd, "color_hex"),
    size: optional(fd, "size"),
    price_pesewas: parseGHS(fd.get("price")),
    reorder_point: int(fd, "reorder_point", 5),
    reorder_qty: int(fd, "reorder_qty", 20),
    is_active: fd.get("is_active") === "on",
    measurements,
  }).eq("id", id);
  if (error) return { error: dbError(error.message) };
  revalidatePath(`/admin/products/${str(fd, "product_id")}`);
  return { ok: true, message: "Variant saved" };
}

export async function addMedia(input: { productId: string; url: string; kind: "image" | "video"; view?: string; alt?: string }) {
  const { sb } = await requireStaff({ perm: "catalog" });
  const { count } = await sb.from("product_media").select("id", { count: "exact", head: true }).eq("product_id", input.productId);
  const { error } = await sb.from("product_media").insert({
    product_id: input.productId, url: input.url, kind: input.kind, view: input.view ?? null,
    alt: input.alt ?? null, sort_order: count ?? 0,
  });
  if (error) return { error: dbError(error.message) };
  revalidatePath(`/admin/products/${input.productId}`);
  return { ok: true };
}

export async function updateMedia(input: { id: string; productId: string; poster_url?: string | null; view?: string | null; sort_order?: number }) {
  const { sb } = await requireStaff({ perm: "catalog" });
  const patch: Record<string, unknown> = {};
  if (input.poster_url !== undefined) patch.poster_url = input.poster_url;
  if (input.view !== undefined) patch.view = input.view;
  if (input.sort_order !== undefined) patch.sort_order = input.sort_order;
  const { error } = await sb.from("product_media").update(patch).eq("id", input.id);
  if (error) return { error: dbError(error.message) };
  revalidatePath(`/admin/products/${input.productId}`);
  return { ok: true };
}

export async function deleteMedia(input: { id: string; productId: string }) {
  const { sb } = await requireStaff({ perm: "catalog" });
  const { data } = await sb.from("product_media").select("url").eq("id", input.id).single();
  await sb.from("product_media").delete().eq("id", input.id);
  const marker = "/storage/v1/object/public/product-media/";
  if (data?.url?.includes(marker)) {
    await sb.storage.from("product-media").remove([decodeURIComponent(data.url.split(marker)[1])]);
  }
  revalidatePath(`/admin/products/${input.productId}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------
export async function adjustStock(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "inventory" });
  const qty = int(fd, "quantity", 0);
  if (!qty) return { error: "Enter a quantity" };
  const { error } = await sb.rpc("adjust_stock", {
    p_variant_id: str(fd, "variant_id"),
    p_quantity: qty,
    p_type: str(fd, "type"),
    p_note: str(fd, "note"),
    p_unit_cost: parseGHS(fd.get("unit_cost")),
  });
  if (error) return { error: dbError(error.message) };
  revalidatePath("/admin/inventory");
  return { ok: true, message: "Stock updated" };
}

export async function recordCount(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "inventory" });
  const counted = parseInt(str(fd, "counted"), 10);
  if (!Number.isFinite(counted) || counted < 0) return { error: "Enter the counted quantity" };
  const { data, error } = await sb.rpc("record_stock_count", {
    p_variant_id: str(fd, "variant_id"), p_counted: counted, p_note: str(fd, "note") || "Stock count",
  });
  if (error) return { error: dbError(error.message) };
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/stock-take");
  const diff = data as number;
  return { ok: true, message: diff === 0 ? "Matches system ✓" : `Corrected by ${diff > 0 ? "+" : ""}${diff}` };
}

export async function setBinLocation(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "inventory" });
  const variantId = str(fd, "variant_id");
  const { data: loc } = await sb.from("locations").select("id").eq("is_default", true).single();
  if (!loc) return { error: "No default location" };
  const { data: existing } = await sb.from("stock_levels").select("variant_id").eq("variant_id", variantId).eq("location_id", loc.id).maybeSingle();
  if (!existing) return { error: "Receive stock for this item before assigning a shelf." };
  const { error } = await sb.from("stock_levels").update({ bin_location: optional(fd, "bin")?.toUpperCase() ?? null })
    .eq("variant_id", variantId).eq("location_id", loc.id);
  if (error) return { error: dbError(error.message) };
  revalidatePath("/admin/inventory");
  return { ok: true, message: "Saved" };
}

// ---------------------------------------------------------------------------
// Purchasing
// ---------------------------------------------------------------------------
export async function saveSupplier(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "purchasing" });
  const row = {
    name: str(fd, "name"), country: str(fd, "country") || "China", channel: optional(fd, "channel"),
    contact_name: optional(fd, "contact_name"), phone: optional(fd, "phone"), email: optional(fd, "email"),
    wechat: optional(fd, "wechat"), website: optional(fd, "website"), notes: optional(fd, "notes"),
  };
  if (!row.name) return { error: "Supplier name is required" };
  const id = optional(fd, "id");
  const { error } = id ? await sb.from("suppliers").update(row).eq("id", id) : await sb.from("suppliers").insert(row);
  if (error) return { error: dbError(error.message) };
  revalidatePath("/admin/purchasing");
  return { ok: true, message: "Supplier saved" };
}

export async function createPurchaseOrder(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb, user } = await requireStaff({ perm: "purchasing" });
  const supplier = str(fd, "supplier_id");
  if (!supplier) return { error: "Choose a supplier" };
  const { data, error } = await sb.from("purchase_orders").insert({
    supplier_id: supplier,
    currency: str(fd, "currency") || "CNY",
    exchange_rate: parseFloat(str(fd, "exchange_rate")) || 1,
    expected_at: optional(fd, "expected_at"),
    notes: optional(fd, "notes"),
    created_by: user.id,
  }).select("id").single();
  if (error) return { error: dbError(error.message) };
  redirect(`/admin/purchasing/${data.id}`);
}

export async function updatePurchaseOrder(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "purchasing" });
  const id = str(fd, "id");
  const status = str(fd, "status");
  const { data: current } = await sb.from("purchase_orders").select("status, ordered_at").eq("id", id).single();
  if (current && ["received", "partially_received"].includes(current.status) && ["draft", "ordered", "in_transit"].includes(status)) {
    return { error: "This PO has already started receiving; its status updates automatically." };
  }
  const { error } = await sb.from("purchase_orders").update({
    status,
    currency: str(fd, "currency") || "CNY",
    exchange_rate: parseFloat(str(fd, "exchange_rate")) || 1,
    shipping_pesewas: parseGHS(fd.get("shipping")) ?? 0,
    duties_pesewas: parseGHS(fd.get("duties")) ?? 0,
    other_costs_pesewas: parseGHS(fd.get("other_costs")) ?? 0,
    expected_at: optional(fd, "expected_at"),
    notes: optional(fd, "notes"),
    ordered_at: status !== "draft" && !current?.ordered_at ? new Date().toISOString() : current?.ordered_at,
  }).eq("id", id);
  if (error) return { error: dbError(error.message) };
  revalidatePath(`/admin/purchasing/${id}`);
  return { ok: true, message: "Purchase order saved" };
}

export async function addPurchaseOrderItem(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "purchasing" });
  const poId = str(fd, "purchase_order_id");
  const sku = str(fd, "sku").toUpperCase();
  const { data: variant } = await sb.from("product_variants").select("id").eq("sku", sku).maybeSingle();
  if (!variant) return { error: `No variant with SKU ${sku}. Create the product & variant first.` };
  const qty = int(fd, "qty", 0);
  const cost = parseFloat(str(fd, "unit_cost"));
  if (qty <= 0 || !Number.isFinite(cost) || cost < 0) return { error: "Enter quantity and unit cost" };
  const { error } = await sb.from("purchase_order_items").insert({
    purchase_order_id: poId, variant_id: variant.id, qty_ordered: qty, unit_cost_foreign: cost,
  });
  if (error) return { error: error.message.includes("duplicate") ? "That SKU is already on this PO." : dbError(error.message) };
  revalidatePath(`/admin/purchasing/${poId}`);
  return { ok: true, message: `Added ${sku}` };
}

export async function removePurchaseOrderItem(fd: FormData) {
  const { sb } = await requireStaff({ perm: "purchasing" });
  const poId = str(fd, "purchase_order_id");
  await sb.from("purchase_order_items").delete().eq("id", str(fd, "id")).eq("qty_received", 0);
  revalidatePath(`/admin/purchasing/${poId}`);
}

export async function receiveItem(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "purchasing" });
  const qty = int(fd, "qty", 0);
  if (qty <= 0) return { error: "Enter the quantity received" };
  const { data, error } = await sb.rpc("receive_purchase_order_item", { p_item_id: str(fd, "item_id"), p_quantity: qty });
  if (error) return { error: dbError(error.message) };
  revalidatePath(`/admin/purchasing/${str(fd, "purchase_order_id")}`);
  revalidatePath("/admin/inventory");
  return { ok: true, message: `Received ${qty} @ GH₵${((data as number) / 100).toFixed(2)} landed` };
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------
export async function changeOrderStatus(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "orders" });
  const id = str(fd, "order_id");
  kickEmails();
  const { error } = await sb.rpc("update_order_status", {
    p_order_id: id,
    p_status: str(fd, "status") as OrderStatus,
    p_note: optional(fd, "note"),
    p_courier: optional(fd, "courier"),
    p_tracking_code: optional(fd, "tracking_code"),
    p_restock: fd.get("restock") !== "off",
  });
  if (error) return { error: dbError(error.message) };
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin/orders");
  return { ok: true, message: "Order updated" };
}

export async function saveOrderNote(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "orders" });
  const id = str(fd, "order_id");
  const { error } = await sb.from("orders").update({
    internal_note: optional(fd, "internal_note"),
    needs_attention: fd.get("needs_attention") === "on",
  }).eq("id", id);
  if (error) return { error: dbError(error.message) };
  revalidatePath(`/admin/orders/${id}`);
  return { ok: true, message: "Saved" };
}

// ---------------------------------------------------------------------------
// Settings (admin only)
// ---------------------------------------------------------------------------
export async function saveZone(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "settings" });
  const row = {
    name: str(fd, "name"), description: optional(fd, "description"),
    fee_pesewas: parseGHS(fd.get("fee")) ?? 0, eta_min_days: int(fd, "eta_min_days", 1),
    eta_max_days: int(fd, "eta_max_days", 3), sort_order: int(fd, "sort_order", 0),
    is_active: fd.get("is_active") === "on",
  };
  if (!row.name) return { error: "Name required" };
  const id = optional(fd, "id");
  const { error } = id ? await sb.from("delivery_zones").update(row).eq("id", id) : await sb.from("delivery_zones").insert(row);
  if (error) return { error: dbError(error.message) };
  revalidatePath("/admin/settings");
  return { ok: true, message: "Saved" };
}

export async function saveTaxonomy(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "catalog" });
  const table = str(fd, "table") === "collections" ? "collections" : "categories";
  const name = str(fd, "name");
  if (!name) return { error: "Name required" };
  const row: Record<string, unknown> = { name, slug: slugify(name), sort_order: int(fd, "sort_order", 0) };
  if (table === "collections") row.description = optional(fd, "description");
  const { error } = await sb.from(table).insert(row);
  if (error) return { error: dbError(error.message) };
  revalidatePath("/admin/settings");
  return { ok: true, message: "Added" };
}

export async function saveStoreSettings(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "settings" });
  const { error } = await sb.from("store_settings").update({
    cod_enabled: fd.get("cod_enabled") === "on",
    cod_max_pesewas: str(fd, "cod_max") ? parseGHS(fd.get("cod_max")) : null,
    pickup_enabled: fd.get("pickup_enabled") === "on",
    free_delivery_threshold_pesewas: str(fd, "free_threshold") ? parseGHS(fd.get("free_threshold")) : null,
  }).eq("id", true);
  if (error) return { error: dbError(error.message) };
  revalidatePath("/admin/settings");
  revalidatePath("/checkout");
  return { ok: true, message: "Checkout settings saved" };
}

export async function savePickupPoint(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "settings" });
  const row = {
    name: str(fd, "name"), address: str(fd, "address"), city: str(fd, "city"), region: str(fd, "region") || "Greater Accra",
    phone: optional(fd, "phone"), hours: optional(fd, "hours"), notes: optional(fd, "notes"), is_active: fd.get("is_active") === "on",
  };
  if (!row.name || !row.address || !row.city) return { error: "Name, address and city are required" };
  const id = optional(fd, "id");
  const { error } = id ? await sb.from("pickup_points").update(row).eq("id", id) : await sb.from("pickup_points").insert(row);
  if (error) return { error: dbError(error.message) };
  revalidatePath("/admin/settings");
  return { ok: true, message: "Pickup point saved" };
}

export async function recordCodPayment(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb } = await requireStaff({ perm: "orders" });
  const id = str(fd, "order_id");
  kickEmails();
  const { error } = await sb.rpc("record_cod_payment", { p_order_id: id, p_channel: str(fd, "channel") || "cash", p_note: optional(fd, "note") });
  if (error) return { error: dbError(error.message) };
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin/orders");
  return { ok: true, message: "Payment recorded" };
}
