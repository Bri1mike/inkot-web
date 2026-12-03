import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { changeOrderStatus, saveOrderNote } from "../../actions";
import { formatGHS } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { env } from "@/lib/env";
import type { Order, OrderEvent, OrderItem } from "@/lib/types";
import { PrintButton } from "./print-button";

export const metadata = { title: "Order" };

const NEXT: Record<string, { status: string; label: string }[]> = {
  paid: [{ status: "processing", label: "Start processing" }, { status: "packed", label: "Mark packed" }],
  processing: [{ status: "packed", label: "Mark packed" }],
  packed: [{ status: "shipped", label: "Mark shipped" }],
  shipped: [{ status: "delivered", label: "Mark delivered" }],
};

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { sb, can } = await requireStaff({ perm: "orders" });
  const { id } = await params;
  const { data: order } = await sb.from("orders").select("*, delivery_zones(name)").eq("id", id).maybeSingle();
  if (!order) notFound();
  const o = order as Order & { delivery_zones: { name: string } | null };
  const [{ data: items }, { data: events }, { data: payments }] = await Promise.all([
    sb.from("order_items").select("*").eq("order_id", id),
    sb.from("order_events").select("*").eq("order_id", id).order("created_at", { ascending: false }),
    sb.from("payments").select("reference, amount_pesewas, status, channel, verified_at").eq("order_id", id),
  ]);
  const lines = (items ?? []) as OrderItem[];
  const cost = lines.reduce((n, l) => n + l.unit_cost_pesewas * l.quantity, 0);
  const closed = ["cancelled", "refunded", "expired"].includes(o.status);
  const phoneIntl = o.phone.replace(/^0/, "233");

  return (
    <>
      <PageHeader
        title={o.order_number}
        description={`Placed ${formatDate(o.created_at, true)}`}
        actions={<>
          <StatusBadge status={o.status} />
          <PrintButton />
          <a href={`${env.siteUrl}/order/${o.order_number}?token=${o.access_token}`} target="_blank" rel="noreferrer" className="btn-outline btn-sm"><ExternalLink className="size-3.5" /> Customer view</a>
        </>}
      />
      {o.needs_attention && (
        <div className="mb-6 flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="size-5 shrink-0" /><div><p className="font-semibold">Needs attention</p><p className="whitespace-pre-line">{o.internal_note}</p></div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <div className="card overflow-hidden print:border-0">
            <div className="hidden p-4 print:block"><p className="text-xl font-bold">INKOT · Packing slip · {o.order_number}</p></div>
            <table className="w-full text-sm">
              <thead className="border-b border-line text-left text-xs uppercase text-muted"><tr><th className="p-3">Item</th><th className="p-3">SKU</th><th className="p-3 text-center">Qty</th><th className="p-3 text-right">Total</th></tr></thead>
              <tbody className="divide-y divide-line">
                {lines.map((l) => (
                  <tr key={l.id}><td className="p-3 font-medium">{l.product_name}<p className="text-xs text-muted">{l.variant_label}</p></td>
                    <td className="p-3 font-mono text-xs">{l.sku}</td><td className="p-3 text-center text-base font-bold">{l.quantity}</td>
                    <td className="p-3 text-right">{formatGHS(l.line_total_pesewas)}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="space-y-1 border-t border-line p-4 text-sm">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatGHS(o.subtotal_pesewas)}</span></div>
              <div className="flex justify-between"><span>Delivery ({o.delivery_zones?.name})</span><span>{formatGHS(o.delivery_pesewas)}</span></div>
              <div className="flex justify-between font-bold"><span>Total</span><span>{formatGHS(o.total_pesewas)}</span></div>
              {can("reports") && <div className="flex justify-between text-xs text-muted print:hidden"><span>Landed cost of goods · gross profit</span><span>{formatGHS(cost)} · {formatGHS(o.subtotal_pesewas - cost)}</span></div>}
            </div>
          </div>

          <div className="card p-5">
            <p className="mb-3 text-sm font-semibold">Timeline</p>
            <ul className="space-y-3 text-sm">
              {((events ?? []) as OrderEvent[]).map((e) => (
                <li key={e.id} className="flex gap-3">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-flame" />
                  <div><p>{e.status && <b className="capitalize">{e.status.replace("_", " ")} · </b>}{e.note}{!e.is_public && <span className="ml-1 text-xs text-muted">(internal)</span>}</p>
                    <p className="text-xs text-muted">{formatDate(e.created_at, true)}</p></div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="space-y-6 print:hidden">
          {!closed && o.payment_status === "paid" && (
            <div className="card p-5">
              <p className="mb-3 text-sm font-semibold">Fulfilment</p>
              <ActionForm action={changeOrderStatus} className="space-y-3">
                <input type="hidden" name="order_id" value={o.id} />
                <select name="status" className="input py-2" defaultValue={NEXT[o.status]?.[0]?.status ?? o.status}>
                  {["processing", "packed", "shipped", "delivered"].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input name="courier" placeholder="Courier (e.g. Handova)" defaultValue={o.courier ?? ""} className="input py-2" />
                  <input name="tracking_code" placeholder="Tracking code" defaultValue={o.tracking_code ?? ""} className="input py-2" />
                </div>
                <input name="note" placeholder="Message to customer (optional)" className="input py-2" />
                <SubmitButton variant="accent" className="w-full">Update order</SubmitButton>
              </ActionForm>
            </div>
          )}

          <div className="card p-5 text-sm">
            <p className="label">Customer</p>
            <p className="font-semibold">{o.full_name}</p>
            <p><a href={`tel:${o.phone}`} className="underline">{o.phone}</a> · <a href={`https://wa.me/${phoneIntl}`} target="_blank" rel="noreferrer" className="underline">WhatsApp</a></p>
            <p className="text-muted">{o.email}</p>
            <p className="label mt-4">Deliver to</p>
            <p>{o.address_line}</p><p>{o.city}, {o.region}</p>
            {o.landmark && <p>Landmark: {o.landmark}</p>}
            {o.gps_address && <p>GPS: <span className="font-mono">{o.gps_address}</span></p>}
            {o.customer_note && <p className="mt-2 rounded-lg bg-paper p-2">“{o.customer_note}”</p>}
          </div>

          <div className="card p-5 text-sm">
            <p className="label">Payment</p>
            <p>Status: <b className="capitalize">{o.payment_status}</b>{o.paid_at && ` · ${formatDate(o.paid_at, true)}`}</p>
            {(payments ?? []).map((p) => (
              <p key={p.reference} className="mt-1 text-xs text-muted">
                {p.reference} · {formatGHS(p.amount_pesewas)} · <span className="capitalize">{p.channel?.replace("_", " ")}</span>
              </p>
            ))}
            <p className="mt-2 text-xs text-muted">Refunds are issued from your Paystack dashboard; then mark the order Refunded here to restock.</p>
          </div>

          <div className="card p-5">
            <p className="mb-3 text-sm font-semibold">Internal notes</p>
            <ActionForm action={saveOrderNote} className="space-y-3">
              <input type="hidden" name="order_id" value={o.id} />
              <textarea name="internal_note" rows={3} defaultValue={o.internal_note ?? ""} className="input" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="needs_attention" defaultChecked={o.needs_attention} /> Needs attention</label>
              <SubmitButton variant="outline">Save note</SubmitButton>
            </ActionForm>
          </div>

          {!closed && (
            <details className="card p-5">
              <summary className="cursor-pointer text-sm font-semibold text-red-700">Cancel or refund</summary>
              <ActionForm action={changeOrderStatus} className="mt-3 space-y-3">
                <input type="hidden" name="order_id" value={o.id} />
                <select name="status" className="input py-2" defaultValue="cancelled">
                  <option value="cancelled">Cancel order</option>
                  {o.payment_status === "paid" && <option value="refunded">Refunded (after refunding in Paystack)</option>}
                </select>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="restock" value="on" defaultChecked /><input type="hidden" name="restock" value="off" /> Return items to stock</label>
                <input name="note" placeholder="Reason" className="input py-2" />
                <SubmitButton className="w-full bg-red-600 hover:bg-red-700">Confirm</SubmitButton>
              </ActionForm>
            </details>
          )}
        </div>
      </div>
      <p className="mt-6 text-xs text-muted print:hidden"><Link href="/admin/orders" className="underline">← Back to orders</Link></p>
    </>
  );
}
