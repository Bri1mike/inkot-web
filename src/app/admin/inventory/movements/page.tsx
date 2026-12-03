import Link from "next/link";
import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { formatGHS } from "@/lib/money";
import { cn, formatDate } from "@/lib/utils";

export const metadata = { title: "Stock ledger" };

const TYPES = ["receipt", "sale", "return", "adjustment", "damage", "count_correction", "production_use"];

type SP = Promise<{ type?: string; sku?: string; page?: string }>;

export default async function MovementsPage({ searchParams }: { searchParams: SP }) {
  const { sb } = await requireStaff({ perm: "inventory" });
  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const per = 100;
  let q = sb.from("stock_movements")
    .select("*, product_variants!inner(sku, color, size, products(name))", { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * per, page * per - 1);
  if (sp.type) q = q.eq("movement_type", sp.type);
  if (sp.sku) q = q.ilike("product_variants.sku", `%${sp.sku.replace(/[%,]/g, "")}%`);
  const { data, count } = await q;

  return (
    <>
      <PageHeader title="Stock ledger" description="Every stock change, permanently recorded. Entries can never be edited or deleted — corrections are new entries." />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          <Link href="/admin/inventory/movements" className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", !sp.type ? "bg-ink text-white" : "bg-white")}>All</Link>
          {TYPES.map((t) => <Link key={t} href={`/admin/inventory/movements?type=${t}`} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold capitalize", sp.type === t ? "bg-ink text-white" : "bg-white")}>{t.replace("_", " ")}</Link>)}
        </div>
        <form className="w-full sm:w-64"><input name="sku" defaultValue={sp.sku} placeholder="Filter by SKU" className="input py-2" />{sp.type && <input type="hidden" name="type" value={sp.type} />}</form>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[800px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="p-3">When</th><th className="p-3">Item</th><th className="p-3">Type</th><th className="p-3 text-right">Change</th><th className="p-3 text-right">Balance</th><th className="p-3 text-right">Unit cost</th><th className="p-3">Reference / note</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(data ?? []).map((m) => {
              const v = m.product_variants as unknown as { sku: string; color: string | null; size: string | null; products: { name: string } | null };
              return (
                <tr key={m.id}>
                  <td className="whitespace-nowrap p-3 text-xs text-muted">{formatDate(m.created_at, true)}</td>
                  <td className="p-3">{v.products?.name}<p className="font-mono text-xs text-muted">{v.sku}</p></td>
                  <td className="p-3 capitalize">{m.movement_type.replace("_", " ")}</td>
                  <td className={cn("p-3 text-right font-bold", m.quantity > 0 ? "text-olive" : "text-red-600")}>{m.quantity > 0 ? "+" : ""}{m.quantity}</td>
                  <td className="p-3 text-right">{m.balance_after}</td>
                  <td className="p-3 text-right">{m.unit_cost_pesewas != null ? formatGHS(m.unit_cost_pesewas) : "—"}</td>
                  <td className="p-3 text-xs">
                    {m.reference_type === "order" && m.reference_id ? <Link href={`/admin/orders/${m.reference_id}`} className="underline">{m.note}</Link>
                      : m.reference_type === "purchase_order" && m.reference_id ? <Link href={`/admin/purchasing/${m.reference_id}`} className="underline">{m.note}</Link>
                      : m.note}
                  </td>
                </tr>
              );
            })}
            {!data?.length && <tr><td colSpan={7} className="p-10 text-center text-muted">No movements yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {(count ?? 0) > per && (
        <div className="mt-4 flex justify-between text-sm">
          {page > 1 ? <Link className="underline" href={`?page=${page - 1}${sp.type ? `&type=${sp.type}` : ""}`}>← Newer</Link> : <span />}
          {page * per < (count ?? 0) && <Link className="underline" href={`?page=${page + 1}${sp.type ? `&type=${sp.type}` : ""}`}>Older →</Link>}
        </div>
      )}
    </>
  );
}
