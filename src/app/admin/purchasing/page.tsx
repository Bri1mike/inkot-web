import Link from "next/link";
import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { createPurchaseOrder, saveSupplier } from "../actions";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Purchasing" };

export default async function PurchasingPage() {
  const { sb } = await requireStaff({ perm: "purchasing" });
  const [{ data: pos }, { data: suppliers }] = await Promise.all([
    sb.from("purchase_orders").select("*, suppliers(name, country), purchase_order_items(qty_ordered, qty_received, unit_cost_foreign)").order("created_at", { ascending: false }).limit(100),
    sb.from("suppliers").select("*").order("name"),
  ]);

  return (
    <>
      <PageHeader title="Purchasing" description="Order from suppliers in China (and later Bangladesh), track shipments, and receive stock with true landed cost." />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="p-3">PO</th><th className="p-3">Supplier</th><th className="p-3">Status</th><th className="p-3">Units</th><th className="p-3">Value</th><th className="p-3">Expected</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(pos ?? []).map((po) => {
                const items = po.purchase_order_items as { qty_ordered: number; qty_received: number; unit_cost_foreign: number }[];
                const ordered = items.reduce((n, i) => n + i.qty_ordered, 0);
                const received = items.reduce((n, i) => n + i.qty_received, 0);
                const value = items.reduce((n, i) => n + i.qty_ordered * Number(i.unit_cost_foreign), 0);
                const s = po.suppliers as unknown as { name: string; country: string } | null;
                return (
                  <tr key={po.id} className="hover:bg-paper">
                    <td className="p-3"><Link href={`/admin/purchasing/${po.id}`} className="font-semibold hover:underline">{po.po_number}</Link><p className="text-xs text-muted">{formatDate(po.created_at)}</p></td>
                    <td className="p-3">{s?.name}<p className="text-xs text-muted">{s?.country}</p></td>
                    <td className="p-3"><StatusBadge status={po.status} /></td>
                    <td className="p-3">{received}/{ordered}</td>
                    <td className="p-3">{po.currency} {value.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                    <td className="p-3">{formatDate(po.expected_at)}</td>
                  </tr>
                );
              })}
              {!pos?.length && <tr><td colSpan={6} className="p-10 text-center text-muted">No purchase orders yet.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <p className="mb-3 text-sm font-semibold">New purchase order</p>
            <ActionForm action={createPurchaseOrder} className="space-y-3">
              <select name="supplier_id" required className="input py-2" defaultValue="">
                <option value="" disabled>Choose supplier…</option>
                {(suppliers ?? []).filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name} ({s.country})</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="label">Currency</label><select name="currency" className="input py-2"><option>CNY</option><option>USD</option><option>BDT</option><option>GHS</option></select></div>
                <div><label className="label">GH₵ per 1 unit</label><input name="exchange_rate" inputMode="decimal" placeholder="e.g. 2.10" required className="input py-2" /></div>
              </div>
              <div><label className="label">Expected arrival</label><input name="expected_at" type="date" className="input py-2" /></div>
              <SubmitButton variant="accent" className="w-full">Create PO</SubmitButton>
            </ActionForm>
          </div>

          <div className="card p-5">
            <p className="mb-3 text-sm font-semibold">Suppliers</p>
            <ul className="mb-4 divide-y divide-line text-sm">
              {(suppliers ?? []).map((s) => (
                <li key={s.id} className="py-2"><p className="font-medium">{s.name}</p>
                  <p className="text-xs text-muted">{[s.country, s.channel, s.contact_name, s.wechat && `WeChat: ${s.wechat}`, s.phone].filter(Boolean).join(" · ")}</p></li>
              ))}
            </ul>
            <details>
              <summary className="cursor-pointer text-sm underline">Add supplier</summary>
              <ActionForm action={saveSupplier} resetOnSuccess className="mt-3 grid grid-cols-2 gap-2">
                <input name="name" placeholder="Supplier name" required className="input col-span-2 py-2" />
                <select name="country" className="input py-2"><option>China</option><option>Bangladesh</option><option>Ghana</option><option>Turkey</option><option>Other</option></select>
                <select name="channel" className="input py-2"><option value="">Channel…</option><option>1688</option><option>Alibaba</option><option>Factory direct</option><option>Wholesale market</option><option>Agent</option></select>
                <input name="contact_name" placeholder="Contact person" className="input py-2" />
                <input name="phone" placeholder="Phone" className="input py-2" />
                <input name="wechat" placeholder="WeChat ID" className="input py-2" />
                <input name="email" placeholder="Email" className="input py-2" />
                <input name="website" placeholder="Store link" className="input col-span-2 py-2" />
                <textarea name="notes" placeholder="Notes: MOQ, lead time, quality…" className="input col-span-2 py-2" />
                <div className="col-span-2"><SubmitButton>Save supplier</SubmitButton></div>
              </ActionForm>
            </details>
          </div>
        </div>
      </div>
    </>
  );
}
