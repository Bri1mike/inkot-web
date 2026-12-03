import Link from "next/link";
import { Download } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { formatGHS } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { VariantStock } from "@/lib/types";
import { StockRowActions } from "./stock-row-actions";

export const metadata = { title: "Inventory" };

type SP = Promise<{ filter?: string; q?: string; class?: string }>;

export default async function InventoryPage({ searchParams }: { searchParams: SP }) {
  const { sb, can } = await requireStaff({ perm: "inventory" });
  const fin = can("reports");
  const sp = await searchParams;
  let q = sb.from("variant_stock").select("*").order("product_name").order("sku");
  if (sp.filter === "low") q = q.eq("is_low_stock", true).eq("is_active", true);
  if (sp.filter === "out") q = q.lte("available", 0).eq("is_active", true);
  if (sp.class) q = q.eq("stock_class", sp.class);
  if (sp.q) {
    const t = sp.q.replace(/[%,()]/g, " ").trim();
    q = q.or(`sku.ilike.%${t}%,product_name.ilike.%${t}%,color.ilike.%${t}%,bin_location.ilike.%${t}%`);
  }
  const { data } = await q;
  const rows = (data ?? []) as VariantStock[];
  const totals = rows.reduce((a, r) => ({ units: a.units + r.on_hand, reserved: a.reserved + r.reserved, value: a.value + Number(r.stock_value_pesewas), retail: a.retail + r.on_hand * r.price_pesewas }), { units: 0, reserved: 0, value: 0, retail: 0 });

  const tab = (key: string | undefined, label: string) => (
    <Link href={key ? `/admin/inventory?filter=${key}` : "/admin/inventory"}
      className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", sp.filter === key ? "bg-ink text-white" : "bg-white text-ink/70")}>{label}</Link>
  );

  return (
    <>
      <PageHeader title="Inventory" description="Live stock per SKU. Every change is recorded in the stock ledger."
        actions={<a href="/admin/inventory/export" className="btn-outline btn-sm"><Download className="size-3.5" /> Export CSV</a>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        {([["Units on hand", totals.units.toLocaleString()], ["Reserved (unpaid orders)", totals.reserved.toLocaleString()],
          ...(fin ? [["Stock value (landed cost)", formatGHS(totals.value)]] : []), ["Retail value", formatGHS(totals.retail)]] as [string, string][]).map(([k, v]) => (
          <div key={k} className="card p-4"><p className="text-xs text-muted">{k}</p><p className="font-display text-xl font-bold">{v}</p></div>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">{tab(undefined, "All")}{tab("low", "Low stock")}{tab("out", "Out of stock")}
          <Link href="/admin/inventory?class=blank" className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", sp.class === "blank" ? "bg-ink text-white" : "bg-white text-ink/70")}>Blanks for printing</Link>
        </div>
        <form className="w-full sm:w-72"><input name="q" defaultValue={sp.q} placeholder="Search SKU, product, shelf…" className="input py-2" /></form>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="p-3">Item</th><th className="p-3">SKU</th><th className="p-3">Shelf</th><th className="p-3 text-right">On hand</th><th className="p-3 text-right">Reserved</th><th className="p-3 text-right">Available</th>{fin && <><th className="p-3 text-right">Avg cost</th><th className="p-3 text-right">Value</th></>}<th className="p-3" /></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.variant_id} className={cn("hover:bg-paper", !r.is_active && "opacity-50")}>
                <td className="p-3"><Link href={`/admin/products/${r.product_id}`} className="font-medium hover:underline">{r.product_name}</Link>
                  <p className="text-xs text-muted">{[r.color, r.size].filter(Boolean).join(" / ")}</p></td>
                <td className="p-3 font-mono text-xs">{r.sku}</td>
                <td className="p-3 font-mono text-xs">{r.bin_location ?? "—"}</td>
                <td className="p-3 text-right">{r.on_hand}</td>
                <td className="p-3 text-right text-muted">{r.reserved || "—"}</td>
                <td className="p-3 text-right"><span className={cn("font-bold", r.available <= 0 ? "text-red-600" : r.is_low_stock ? "text-amber-600" : "")}>{r.available}</span></td>
                {fin && <><td className="p-3 text-right">{formatGHS(r.avg_cost_pesewas)}</td>
                <td className="p-3 text-right">{formatGHS(Number(r.stock_value_pesewas))}</td></>}
                <td className="p-3 text-right"><StockRowActions variantId={r.variant_id} sku={r.sku} onHand={r.on_hand} bin={r.bin_location} /></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={9} className="p-10 text-center text-muted">No stock records match.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
