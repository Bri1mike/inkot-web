"use server";
import { kickEmails } from "@/lib/emails/kick";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin";
import type { Permission } from "@/lib/permissions";
import { normaliseGhanaPhone } from "@/lib/utils";

export type CodeResult =
  | { type: "variant"; variant_id: string; sku: string; barcode: string | null; color: string | null; size: string | null;
      product_id: string; product_name: string; product_slug: string; product_status: string; is_active: boolean;
      price_pesewas: number; on_hand: number; available: number; bin_location: string | null; image_url: string | null }
  | { type: "order"; order_id: string; order_number: string; status: string; payment_status: string; payment_method: string;
      delivery_method: string; channel: string; full_name: string; phone: string | null; total_pesewas: number }
  | { type: "unknown"; code?: string };

type R<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

/** Turn database errors into plain language for the person holding the phone. */
function friendly(msg: string | undefined): string {
  if (!msg) return "Something went wrong. Try again.";
  if (msg.includes("FORBIDDEN")) return "You don't have permission for this. Ask an admin to give you access.";
  if (msg.startsWith("OUT_OF_STOCK")) return "Not enough stock for one of the items (some may be held by online shoppers).";
  if (msg.startsWith("CART_EMPTY")) return "Scan at least one item.";
  if (msg.startsWith("MISSING_CUSTOMER_DETAILS")) return "Add the customer's town and address for delivery.";
  if (msg.startsWith("INVALID_PICKUP_POINT")) return "Choose a pickup point.";
  if (msg.startsWith("ITEM_UNAVAILABLE")) return "One of the items no longer exists.";
  if (msg.startsWith("INVALID_QUANTITY")) return "Check the quantities.";
  return msg.replace(/^ERROR:\s*/, "");
}

async function staff(perms: Permission[]) {
  const ctx = await requireStaff();
  if (!perms.some((p) => ctx.can(p))) throw new Error("FORBIDDEN");
  return ctx;
}

async function run<T>(perms: Permission[], fn: (sb: Awaited<ReturnType<typeof requireStaff>>["sb"]) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<R<T>> {
  try {
    const { sb } = await staff(perms);
    const { data, error } = await fn(sb);
    if (error) return { ok: false, error: friendly(error.message) };
    return { ok: true, data: data as T };
  } catch (e) {
    return { ok: false, error: friendly(e instanceof Error ? e.message : undefined) };
  }
}

const ANY: Permission[] = ["sales", "scanner", "orders", "inventory", "purchasing", "catalog"];

export async function lookupCode(code: string) {
  return run<CodeResult>(ANY, (sb) => sb.rpc("find_by_code", { p_code: code.slice(0, 200) }));
}

export async function searchVariants(q: string) {
  const term = q.trim().slice(0, 60);
  if (term.length < 2) return { ok: true, data: [] } as R<VariantHit[]>;
  return run<VariantHit[]>(["sales", "scanner", "inventory", "purchasing", "orders"], async (sb) => {
    const like = `%${term.replace(/[%_,()]/g, " ")}%`;
    const { data, error } = await sb.from("variant_stock")
      .select("variant_id, sku, color, size, product_name, price_pesewas, available, on_hand, is_active, product_status")
      .or(`product_name.ilike.${like},sku.ilike.${like}`).eq("is_active", true).order("product_name").limit(30);
    return { data: data as VariantHit[] | null, error };
  });
}
export interface VariantHit {
  variant_id: string; sku: string; color: string | null; size: string | null; product_name: string;
  price_pesewas: number; available: number; on_hand: number; is_active: boolean; product_status: string;
}

// ----------------------------------------------------------------- sales
export interface SaleInput {
  items: { variant_id: string; quantity: number }[];
  customer: { full_name?: string; phone?: string; email?: string; region?: string; city?: string; address_line?: string; landmark?: string };
  channel: string; deliveryMethod: "in_store" | "delivery" | "pickup"; payment: string;
  zoneId?: string | null; pickupPointId?: string | null; deliveryFee?: number | null; discount?: number; note?: string;
}

export async function createSale(input: SaleInput) {
  kickEmails();
  const res = await run<{ id: string; order_number: string; total_pesewas: number; status: string }>(["sales"], (sb) =>
    sb.rpc("create_offline_order", {
      p_items: input.items.filter((i) => i.quantity > 0),
      p_customer: { ...input.customer, phone: input.customer.phone ? normaliseGhanaPhone(input.customer.phone) ?? input.customer.phone.trim() : undefined },
      p_channel: input.channel,
      p_delivery_method: input.deliveryMethod,
      p_payment: input.payment,
      p_zone_id: input.zoneId || null,
      p_pickup_point_id: input.pickupPointId || null,
      p_delivery_fee_pesewas: input.deliveryFee ?? null,
      p_discount_pesewas: Math.max(0, Math.round(input.discount ?? 0)),
      p_note: input.note ?? null,
    }).single());
  if (res.ok) { revalidatePath("/admin/orders"); revalidatePath("/", "layout"); }
  return res;
}

// ----------------------------------------------------------------- fulfilment
export interface ScanOrder {
  id: string; order_number: string; status: string; payment_status: string; payment_method: string; payment_channel: string | null;
  delivery_method: string; channel: string; full_name: string; phone: string | null; city: string | null; region: string | null;
  address_line: string | null; landmark: string | null; total_pesewas: number; courier: string | null; tracking_code: string | null;
  packed_verified_at: string | null; customer_note: string | null;
  pickup_points: { name: string; city: string } | null;
  order_items: { id: string; variant_id: string; product_name: string; variant_label: string | null; sku: string; image_url: string | null; quantity: number; packed_qty: number; returned_qty: number }[];
}

export async function getScanOrder(orderId: string) {
  return run<ScanOrder>(["scanner", "orders", "sales"], async (sb) => {
    const { data, error } = await sb.from("orders")
      .select("id, order_number, status, payment_status, payment_method, payment_channel, delivery_method, channel, full_name, phone, city, region, address_line, landmark, total_pesewas, courier, tracking_code, packed_verified_at, customer_note, pickup_points(name, city), order_items(id, variant_id, product_name, variant_label, sku, image_url, quantity, packed_qty, returned_qty)")
      .eq("id", orderId).maybeSingle();
    return { data: data as unknown as ScanOrder | null, error: error ?? (data ? null : { message: "Order not found" }) };
  });
}

export async function packScan(orderId: string, code: string) {
  return run<{ ok: boolean; reason?: string; product_name?: string; variant?: string; packed?: number; quantity?: number; remaining?: number; complete?: boolean; status?: string }>(
    ["scanner", "orders"], (sb) => sb.rpc("pack_scan", { p_order_id: orderId, p_code: code.slice(0, 200) }));
}

export async function packReset(orderId: string) {
  return run(["scanner", "orders"], (sb) => sb.rpc("pack_reset", { p_order_id: orderId }));
}

export async function setScanStatus(orderId: string, status: "packed" | "shipped" | "delivered", courier?: string, tracking?: string) {
  kickEmails();
  const res = await run(["scanner", "orders"], (sb) => sb.rpc("scanner_set_status", { p_order_id: orderId, p_status: status, p_courier: courier ?? null, p_tracking: tracking ?? null }));
  if (res.ok) revalidatePath("/admin/orders");
  return res;
}

export async function collectPayment(orderId: string, channel: "cash" | "mobile_money" | "card") {
  kickEmails();
  const res = await run(["scanner", "orders"], (sb) => sb.rpc("record_cod_payment", { p_order_id: orderId, p_channel: channel, p_note: "Collected (scanner)" }));
  if (res.ok) revalidatePath("/admin/orders");
  return res;
}

export async function returnItems(orderId: string, items: { variant_id: string; quantity: number; restock: boolean }[], reason: string) {
  const res = await run<number>(["scanner", "orders"], (sb) => sb.rpc("return_order_items", { p_order_id: orderId, p_items: items, p_reason: reason || null }));
  if (res.ok) { revalidatePath("/admin/orders"); revalidatePath("/admin/inventory"); }
  return res;
}

// ----------------------------------------------------------------- stock
export interface OpenPO { id: string; po_number: string; status: string; suppliers: { name: string } | null;
  purchase_order_items: { id: string; variant_id: string; qty_ordered: number; qty_received: number }[] }

export async function listOpenPOs() {
  return run<OpenPO[]>(["purchasing"], async (sb) => {
    const { data, error } = await sb.from("purchase_orders")
      .select("id, po_number, status, suppliers(name), purchase_order_items(id, variant_id, qty_ordered, qty_received)")
      .in("status", ["ordered", "in_transit", "partially_received"]).order("created_at", { ascending: false }).limit(30);
    return { data: data as unknown as OpenPO[] | null, error };
  });
}

export async function receiveItems(lines: { itemId: string; quantity: number }[]) {
  try {
    const { sb } = await staff(["purchasing"]);
    let units = 0;
    for (const l of lines.filter((x) => x.quantity > 0)) {
      const { error } = await sb.rpc("receive_purchase_order_item", { p_item_id: l.itemId, p_quantity: l.quantity });
      if (error) return { ok: false as const, error: `${friendly(error.message)} (${units} units were received before this)` };
      units += l.quantity;
    }
    revalidatePath("/admin/purchasing"); revalidatePath("/admin/inventory");
    return { ok: true as const, data: units };
  } catch (e) { return { ok: false as const, error: friendly(e instanceof Error ? e.message : undefined) }; }
}

export async function submitCounts(counts: { variantId: string; counted: number }[], note: string) {
  try {
    const { sb } = await staff(["inventory"]);
    let changed = 0;
    for (const c of counts) {
      const { data, error } = await sb.rpc("record_stock_count", { p_variant_id: c.variantId, p_counted: Math.max(0, c.counted), p_note: note || "Scanner stock count" });
      if (error) return { ok: false as const, error: friendly(error.message) };
      if (data) changed++;
    }
    revalidatePath("/admin/inventory");
    return { ok: true as const, data: changed };
  } catch (e) { return { ok: false as const, error: friendly(e instanceof Error ? e.message : undefined) }; }
}

export async function linkBarcode(variantId: string, code: string) {
  const clean = code.trim().slice(0, 64);
  if (!clean) return { ok: false as const, error: "No code" };
  const res = await run(["catalog"], async (sb) => {
    const { error } = await sb.from("product_variants").update({ barcode: clean }).eq("id", variantId);
    return { data: null, error: error ? { message: error.message.includes("duplicate") ? "That barcode is already linked to another item." : error.message } : null };
  });
  return res;
}
