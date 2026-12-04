import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { LabelPicker, type PickProduct } from "./label-picker";

export const metadata: Metadata = { title: "Product stickers" };
export const dynamic = "force-dynamic";

export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ po?: string }> }) {
  const sp = await searchParams;
  const { sb, can } = await requireStaff();
  if (!can("catalog") && !can("inventory") && !can("purchasing")) redirect("/admin?denied=catalog");
  const [{ data: variants }, po] = await Promise.all([
    sb.from("variant_stock").select("variant_id, sku, color, size, product_id, product_name, product_status, price_pesewas, on_hand, is_active").order("product_name").order("sku"),
    sp.po ? sb.from("purchase_orders").select("po_number, purchase_order_items(variant_id, qty_received)").eq("id", sp.po).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const { data: codes } = await sb.from("product_variants").select("id, barcode");
  const barcode = new Map((codes ?? []).map((c) => [c.id, c.barcode as string | null]));
  const products = new Map<string, PickProduct>();
  for (const v of variants ?? []) {
    if (!v.is_active || v.product_status === "archived") continue;
    const p: PickProduct = products.get(v.product_id) ?? { id: v.product_id, name: v.product_name, variants: [] };
    p.variants.push({ id: v.variant_id, sku: v.sku, barcode: barcode.get(v.variant_id) ?? null, color: v.color, size: v.size, price: v.price_pesewas, onHand: v.on_hand });
    products.set(v.product_id, p);
  }
  const preset: Record<string, number> = {};
  const poData = po.data as { po_number: string; purchase_order_items: { variant_id: string; qty_received: number }[] } | null;
  for (const i of poData?.purchase_order_items ?? []) if (i.qty_received > 0) preset[i.variant_id] = i.qty_received;
  return (
    <div>
      <PageHeader title="Product stickers" description="Print barcode stickers for each size and colour. Staff scan them with their phone to sell, pack, count and return items." />
      <LabelPicker products={[...products.values()]} preset={preset} presetLabel={poData ? `Quantities filled from ${poData.po_number}` : null} />
    </div>
  );
}
