import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ExternalLink, Printer, ScanLine } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { changeOrderStatus, recordCodPayment, saveOrderNote } from "../../actions";
import { formatGHS } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { env } from "@/lib/env";
import { CHANNEL_LABEL, type Order, type OrderEvent, type OrderItem, type SalesChannel } from "@/lib/types";
import { PrintButton } from "./print-button";

export const metadata = { title: "Order" };

const NEXT: Record<string, { status: string; label: string }[]> = {
  confirmed: [{ status: "processing", label: "Start processing" }],
  paid: [{ status: "processing", label: "Start processing" }, { status: "packed", label: "Mark packed" }],
  processing: [{ status: "packed", label: "Mark packed" }],
  packed: [{ status: "shipped", label: "Mark shipped" }],
  shipped: [{ status: "delivered", label: "Mark delivered" }],
};

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { sb, can } = await requireStaff({ perm: "orders" });
  const { id } = await params;
  const { data: order } = await sb.from("orders").select("*, delivery_zones(name), pickup_points(name, address, city)").eq("id", id).maybeSingle();
  if (!order) notFound();
  const o = order as Order & { delivery_zones: { name: string } | null; pickup_points: { name: string; address: string; city: string } | null };
  const isCod = o.payment_method === "cod";
  const isPickup = o.delivery_method === "pickup";
  const canFulfil = o.payment_status === "paid" || isCod;
  const [{ data: items }, { data: events }, { data: payments }] = await Promise.all([
    sb.from("order_items").select("*").eq("order_id", id),
    sb.from("order_events").select("*").eq("order_id", id).order("created_at", { ascending: false }),
    sb.from("payments").select("reference, amount_pesewas, status, channel, verified_at").eq("order_id", id),
  ]);
  const lines = (items ?? []) as OrderItem[];
  const cost = lines.reduce((n, l) => n + l.unit_cost_pesewas * l.quantity, 0);
  const closed = ["cancelled", "refunded", "expired"].includes(o.status);
  const phoneIntl = (o.phone ?? "").replace(/^0/, "233");
  const inStore = o.delivery_method === "in_store";
  const { data: seller } = o.created_by ? await sb.from("profiles").select("full_name, email").eq("id", o.created_by).maybeSingle() : { data: null };
  const { data: packer } = o.packed_by ? await sb.from("profiles").select("full_name, email").eq("id", o.packed_by).maybeSingle() : { data: null };

  return (
    <>
      <PageHeader
        title={o.order_number}
        description={`${CHANNEL_LABEL[o.channel as SalesChannel] ?? "Website"} order · ${formatDate(o.created_at, true)}${seller ? ` · recorded by ${seller.full_name || seller.email}` : ""}`}
        actions={<>
          <StatusBadge status={o.status} />
          <a href={`/print/orders?ids=${o.id}`} target="_blank" className="btn-outline btn-sm"><Printer className="size-3.5" /> {inStore ? "Receipt" : "Parcel sticker"}</a>
          <PrintButton />
          {["paid", "confirmed", "processing"].includes(o.status) && !inStore && <Link href="/scan/pack" className="btn-outline btn-sm"><ScanLine className="size-3.5" /> Scan & pack</Link>}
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
            <div className="hidden p-4 print:block"><p className="text-xl font-bold">KOTARE · Packing slip · {o.order_number}</p></div>
            <table className="w-full text-sm">
              <thead className="border-b border-line text-left text-xs uppercase text-muted"><tr><th className="p-3">Item</th><th className="p-3">SKU</th><th className="p-3 text-center">Qty</th><th className="p-3 text-center print:hidden">Scanned</th><th className="p-3 text-right">Total</th></tr></thead>
              <tbody className="divide-y divide-line">
                {lines.map((l) => (
                  <tr key={l.id}><td className="p-3 font-medium">{l.product_name}<p className="text-xs text-muted">{l.variant_label}</p></td>
                    <td className="p-3 font-mono text-xs">{l.sku}</td><td className="p-3 text-center text-base font-bold">{l.quantity}</td>
                    <td className="p-3 text-center text-xs print:hidden">{l.packed_qty >= l.quantity ? <span className="font-semibold text-olive">✓ {l.packed_qty}</span> : `${l.packed_qty}/${l.quantity}`}{l.returned_qty > 0 && <span className="block font-semibold text-flame">{l.returned_qty} returned</span>}</td>
                    <td className="p-3 text-right">{formatGHS(l.line_total_pesewas)}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="space-y-1 border-t border-line p-4 text-sm">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatGHS(o.subtotal_pesewas)}</span></div>
              <div className="flex justify-between"><span>{inStore ? "Handed over in store" : isPickup ? `Pickup (${o.pickup_points?.name ?? ""})` : `Delivery (${o.delivery_zones?.name ?? ""})`}</span><span>{o.delivery_pesewas ? formatGHS(o.delivery_pesewas) : "Free"}</span></div>
              {o.discount_pesewas > 0 && <div className="flex justify-between"><span>Discount</span><span>− {formatGHS(o.discount_pesewas)}</span></div>}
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
          {!closed && isCod && o.payment_status !== "paid" && (
            <div className="card border-amber-300 bg-amber-50 p-5">
              <p className="text-sm font-semibold">Collect {formatGHS(o.total_pesewas)} {isPickup ? "at pickup" : "on delivery"}</p>
              <p className="mb-3 text-xs text-amber-900">Record it here once the money reaches you, so it counts as revenue.</p>
              <ActionForm action={recordCodPayment} className="space-y-2">
                <input type="hidden" name="order_id" value={o.id} />
                <select name="channel" className="input py-2" defaultValue="cash">
                  <option value="cash">Cash</option><option value="mobile_money">Mobile Money</option><option value="card">Card (POS)</option>
                </select>
                <input name="note" placeholder="Note, e.g. collected by rider Kwame" className="input py-2" />
                <SubmitButton variant="accent" className="w-full">Mark as paid</SubmitButton>
              </ActionForm>
            </div>
          )}

          {["packed", "shipped", "delivered"].includes(o.status) && !inStore && (
            <div className={`card p-4 text-sm ${o.packed_verified_at ? "border-olive/40 bg-olive/5" : "border-amber-300 bg-amber-50"}`}>
              {o.packed_verified_at
                ? <p><b className="text-olive">✓ Packed by scan</b> — every item was checked{packer ? ` by ${packer.full_name || packer.email}` : ""} on {formatDate(o.packed_verified_at, true)}.</p>
                : <p><b className="text-amber-800">Packed without scanning.</b> Items were not checked one by one.</p>}
            </div>
          )}
          {!closed && canFulfil && !inStore && (
            <div className="card p-5">
              <p className="mb-3 text-sm font-semibold">Fulfilment</p>
              <ActionForm action={changeOrderStatus} className="space-y-3">
                <input type="hidden" name="order_id" value={o.id} />
                <select name="status" className="input py-2" defaultValue={NEXT[o.status]?.[0]?.status ?? o.status}>
                  {(isPickup ? [["processing", "Processing"], ["packed", "Ready for collection"], ["delivered", "Collected"]] : [["processing", "Processing"], ["packed", "Packed"], ["shipped", "Shipped"], ["delivered", "Delivered"]])
                    .map(([v, l]) => <option key={v} value={v}>{l}</option>)}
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
            {o.phone && <p><a href={`tel:${o.phone}`} className="underline">{o.phone}</a> · <a href={`https://wa.me/${phoneIntl}`} target="_blank" rel="noreferrer" className="underline">WhatsApp</a></p>}
            <p className="text-muted">{o.email}</p>
            {inStore ? <p className="mt-4 text-muted">Bought in store.</p> : isPickup ? (
              <>
                <p className="label mt-4">Customer will collect from</p>
                <p className="font-medium">{o.pickup_points?.name}</p>
                <p className="text-muted">{o.pickup_points?.address}, {o.pickup_points?.city}</p>
              </>
            ) : (
              <>
                <p className="label mt-4">Deliver to</p>
                <p>{o.address_line}</p><p>{[o.city, o.region].filter(Boolean).join(", ")}</p>
                {o.landmark && <p>Landmark: {o.landmark}</p>}
                {o.gps_address && <p>GPS: <span className="font-mono">{o.gps_address}</span></p>}
              </>
            )}
            {o.customer_note && <p className="mt-2 rounded-lg bg-paper p-2">“{o.customer_note}”</p>}
          </div>

          <div className="card p-5 text-sm">
            <p className="label">Payment</p>
            <p>Method: <b>{isCod ? (isPickup ? "Pay on collection" : "Cash on delivery") : o.payment_method === "offline" ? `Paid offline (${(o.payment_channel ?? "").replace("_", " ")})` : "Paid online (Paystack)"}</b></p>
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
