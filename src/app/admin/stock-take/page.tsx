import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { recordCount } from "../actions";
import type { VariantStock } from "@/lib/types";

export const metadata = { title: "Stock take" };

/** A shelf-by-shelf counting sheet that works well on a phone in the warehouse. */
export default async function StockTakePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { sb } = await requireStaff({ perm: "inventory" });
  const { q } = await searchParams;
  let query = sb.from("variant_stock").select("*").eq("is_active", true).order("bin_location", { nullsFirst: false }).order("sku");
  if (q) query = query.or(`sku.ilike.%${q.replace(/[%,()]/g, "")}%,bin_location.ilike.%${q.replace(/[%,()]/g, "")}%,product_name.ilike.%${q.replace(/[%,()]/g, "")}%`);
  const { data } = await query;
  const rows = (data ?? []) as VariantStock[];

  return (
    <div className="max-w-3xl">
      <PageHeader title="Stock take" description="Count what's physically on each shelf and enter it. Differences are recorded automatically. Aim to count every SKU at least monthly (target: 98%+ accuracy)." />
      <form className="mb-4"><input name="q" defaultValue={q} placeholder="Filter by shelf (e.g. A-03), SKU or product" className="input" /></form>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.variant_id} className="card flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{r.product_name} <span className="text-muted">{[r.color, r.size].filter(Boolean).join(" / ")}</span></p>
              <p className="font-mono text-xs text-muted">{r.sku}{r.bin_location && ` · shelf ${r.bin_location}`} · system: {r.on_hand}</p>
            </div>
            <ActionForm action={recordCount} className="flex items-center gap-2">
              <input type="hidden" name="variant_id" value={r.variant_id} />
              <input name="counted" type="number" min={0} inputMode="numeric" required placeholder="Count" className="input w-24 py-2" />
              <SubmitButton>Save</SubmitButton>
            </ActionForm>
          </div>
        ))}
        {!rows.length && <p className="text-muted">No items.</p>}
      </div>
    </div>
  );
}
