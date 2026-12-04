import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { addPurchaseOrderItem, receiveItem, removePurchaseOrderItem, updatePurchaseOrder } from "../../actions";
import { formatGHS, toCedis } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Purchase order" };

export default async function PurchaseOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { sb } = await requireStaff({ perm: "purchasing" });
  const { id } = await params;
  const { data: po } = await sb.from("purchase_orders").select("*, suppliers(name, country)").eq("id", id).maybeSingle();
  if (!po) notFound();
  const { data: items } = await sb.from("purchase_order_items")
    .select("*, product_variants(sku, color, size, products(name))").eq("purchase_order_id", id);

  const lines = (items ?? []).map((i) => ({ ...i, v: i.product_variants as unknown as { sku: string; color: string | null; size: string | null; products: { name: string } | null } }));
  const value = lines.reduce((n, l) => n + l.qty_ordered * Number(l.unit_cost_foreign), 0);
  const extras = po.shipping_pesewas + po.duties_pesewas + po.other_costs_pesewas;
  const goodsGhs = Math.round(value * Number(po.exchange_rate) * 100);
  const canReceive = ["ordered", "in_transit", "partially_received"].includes(po.status);
  const editable = ["draft", "ordered", "in_transit"].includes(po.status);
  const supplier = po.suppliers as unknown as { name: string; country: string } | null;

  const landed = (unitForeign: number, qty: number) => {
    const share = value > 0 ? (extras * ((qty * unitForeign) / value)) / qty : 0;
    return Math.round(unitForeign * Number(po.exchange_rate) * 100 + share);
  };

  return (
    <div className="max-w-6xl">
      <PageHeader title={po.po_number} description={`${supplier?.name} · ${supplier?.country} · created ${formatDate(po.created_at)}`} actions={<>
        <StatusBadge status={po.status} />
        {["ordered", "in_transit", "partially_received"].includes(po.status) && <a href="/scan/receive" className="btn-outline btn-sm">Receive by scanning</a>}
        {["partially_received", "received"].includes(po.status) && <a href={`/admin/labels?po=${po.id}`} className="btn-outline btn-sm">Print stickers for received items</a>}
      </>} />

      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        {[["Goods", `${po.currency} ${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`], ["Goods in GH₵", formatGHS(goodsGhs)],
          ["Shipping + duties + other", formatGHS(extras)], ["Total landed", formatGHS(goodsGhs + extras)]].map(([k, v]) => (
          <div key={k} className="card p-4"><p className="text-xs text-muted">{k}</p><p className="font-display text-lg font-bold">{v}</p></div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b border-line text-left text-xs uppercase text-muted">
                <tr><th className="p-3">Item</th><th className="p-3 text-right">Unit ({po.currency})</th><th className="p-3 text-right">Landed / unit</th><th className="p-3 text-right">Received</th><th className="p-3">{canReceive ? "Receive" : ""}</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {lines.map((l) => {
                  const open = l.qty_ordered - l.qty_received;
                  return (
                    <tr key={l.id}>
                      <td className="p-3">{l.v.products?.name} <span className="text-muted">{[l.v.color, l.v.size].filter(Boolean).join(" / ")}</span><p className="font-mono text-xs text-muted">{l.v.sku}</p></td>
                      <td className="p-3 text-right">{Number(l.unit_cost_foreign).toFixed(2)}</td>
                      <td className="p-3 text-right">{formatGHS(landed(Number(l.unit_cost_foreign), l.qty_ordered))}</td>
                      <td className="p-3 text-right"><b>{l.qty_received}</b> / {l.qty_ordered}</td>
                      <td className="p-3">
                        {canReceive && open > 0 ? (
                          <ActionForm action={receiveItem} className="flex items-center gap-2">
                            <input type="hidden" name="item_id" value={l.id} /><input type="hidden" name="purchase_order_id" value={po.id} />
                            <input name="qty" type="number" min={1} max={open} defaultValue={open} className="input w-20 py-1.5" />
                            <SubmitButton>Receive</SubmitButton>
                          </ActionForm>
                        ) : open === 0 ? <span className="text-xs text-olive">✓ Complete</span>
                          : editable && l.qty_received === 0 ? (
                          <form action={removePurchaseOrderItem}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="purchase_order_id" value={po.id} /><button className="text-xs text-red-600 underline">Remove</button></form>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
                {!lines.length && <tr><td colSpan={5} className="p-6 text-center text-muted">Add the SKUs you are ordering.</td></tr>}
              </tbody>
            </table>
          </div>
          {editable && (
            <div className="card p-5">
              <p className="mb-3 text-sm font-semibold">Add line</p>
              <ActionForm action={addPurchaseOrderItem} resetOnSuccess className="grid gap-3 sm:grid-cols-4">
                <input type="hidden" name="purchase_order_id" value={po.id} />
                <div className="sm:col-span-2"><label className="label">SKU</label><input name="sku" required placeholder="INK-TS-001-BLK-L" className="input py-2 font-mono uppercase" /></div>
                <div><label className="label">Quantity</label><input name="qty" type="number" min={1} required className="input py-2" /></div>
                <div><label className="label">Unit cost ({po.currency})</label><input name="unit_cost" inputMode="decimal" required className="input py-2" /></div>
                <div className="sm:col-span-4"><SubmitButton variant="accent">Add to PO</SubmitButton></div>
              </ActionForm>
            </div>
          )}
          {canReceive && <p className="text-xs text-muted">Receiving adds stock immediately and updates each SKU&apos;s weighted average cost. Enter shipping, duties and clearing costs on the right <b>before</b> receiving so landed cost is accurate.</p>}
        </div>

        <div className="card h-fit p-5">
          <p className="mb-3 text-sm font-semibold">Order details & costs</p>
          <ActionForm action={updatePurchaseOrder} className="space-y-3">
            <input type="hidden" name="id" value={po.id} />
            <div><label className="label">Status</label>
              <select name="status" defaultValue={po.status} className="input py-2">
                {["draft", "ordered", "in_transit", "partially_received", "received", "cancelled"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
              </select></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label">Currency</label><input name="currency" defaultValue={po.currency} className="input py-2" /></div>
              <div><label className="label">GH₵ per unit</label><input name="exchange_rate" defaultValue={po.exchange_rate} className="input py-2" /></div>
            </div>
            <div><label className="label">Shipping / freight (GH₵)</label><input name="shipping" defaultValue={toCedis(po.shipping_pesewas)} className="input py-2" /></div>
            <div><label className="label">Duties & clearing (GH₵)</label><input name="duties" defaultValue={toCedis(po.duties_pesewas)} className="input py-2" /></div>
            <div><label className="label">Other costs (GH₵)</label><input name="other_costs" defaultValue={toCedis(po.other_costs_pesewas)} className="input py-2" /></div>
            <div><label className="label">Expected arrival</label><input name="expected_at" type="date" defaultValue={po.expected_at ?? ""} className="input py-2" /></div>
            <div><label className="label">Notes / tracking</label><textarea name="notes" rows={3} defaultValue={po.notes ?? ""} className="input py-2" /></div>
            <SubmitButton variant="accent" className="w-full">Save</SubmitButton>
          </ActionForm>
        </div>
      </div>
    </div>
  );
}
