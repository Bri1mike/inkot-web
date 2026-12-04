import { requireStaff } from "@/lib/admin";
import type { VariantStock } from "@/lib/types";

export async function GET() {
  const { sb } = await requireStaff({ perm: "inventory" });
  const { data } = await sb.from("variant_stock").select("*").order("product_name").order("sku");
  const header = ["sku", "product", "colour", "size", "shelf", "on_hand", "reserved", "available", "reorder_point", "avg_cost_ghs", "stock_value_ghs", "price_ghs", "status"];
  const esc = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = ((data ?? []) as VariantStock[]).map((r) => [
    r.sku, r.product_name, r.color, r.size, r.bin_location, r.on_hand, r.reserved, r.available, r.reorder_point,
    (r.avg_cost_pesewas / 100).toFixed(2), (Number(r.stock_value_pesewas) / 100).toFixed(2), (r.price_pesewas / 100).toFixed(2), r.product_status,
  ].map(esc).join(","));
  const csv = [header.join(","), ...rows].join("\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="kotare-inventory-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
