"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, Loader2, Printer, RotateCcw } from "lucide-react";
import { CameraScanner, feedback } from "@/components/scan/camera-scanner";
import { cn } from "@/lib/utils";
import { getScanOrder, lookupCode, packReset, packScan, setScanStatus, type ScanOrder } from "../actions";
import { OrderCard } from "../order-card";
import { Toast, useToast } from "../toast";

type Q = { id: string; order_number: string; full_name: string; status: string; delivery_method: string; units: number };

export function PackScreen({ queue }: { queue: Q[] }) {
  const router = useRouter();
  const [order, setOrder] = useState<ScanOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const { toast, show } = useToast();

  async function open(id: string) {
    setBusy(true);
    const r = await getScanOrder(id);
    setBusy(false);
    if (!r.ok) { feedback("error"); return show(r.error, "error"); }
    if (!["paid", "confirmed", "processing"].includes(r.data.status)) {
      feedback("error");
      return show(r.data.status === "packed" ? `${r.data.order_number} is already packed` : `${r.data.order_number} is ${r.data.status.replace("_", " ")} — nothing to pack`, "error");
    }
    feedback("ok"); setOrder(r.data); setDone(false);
  }

  async function onScan(code: string) {
    if (busy) return;
    if (!order) {
      setBusy(true);
      const r = await lookupCode(code);
      setBusy(false);
      if (!r.ok) { feedback("error"); return show(r.error, "error"); }
      if (r.data.type !== "order") { feedback("error"); return show("Scan the order's QR code or packing slip first", "error"); }
      return open(r.data.order_id);
    }
    setBusy(true);
    const r = await packScan(order.id, code);
    setBusy(false);
    if (!r.ok) { feedback("error"); return show(r.error, "error"); }
    const d = r.data;
    if (!d.ok) {
      feedback("error");
      return show(d.reason === "not_in_order" ? `✗ WRONG ITEM: ${d.product_name ?? ""} ${d.variant ?? ""} is not in this order`
        : d.reason === "already_packed" ? `Already scanned all ${d.product_name} ${d.variant ?? ""}`
        : d.reason === "unknown_code" ? "Unknown code — is this an KOTARE sticker?" : `Order is ${d.status}`, "error");
    }
    setOrder((o) => o && { ...o, status: "processing", order_items: o.order_items.map((i) => (i.product_name === d.product_name && i.variant_label === d.variant && i.packed_qty < i.quantity && i.packed_qty + 1 === d.packed ? { ...i, packed_qty: d.packed! } : i)) });
    // Re-sync from the server so counts are exact.
    const fresh = await getScanOrder(order.id);
    if (fresh.ok) setOrder(fresh.data);
    feedback(d.complete ? "done" : "ok");
    show(d.complete ? "All items scanned ✓" : `✓ ${d.product_name} ${d.variant ?? ""} (${d.packed}/${d.quantity})`, "ok");
  }

  const left = order ? order.order_items.reduce((s, i) => s + i.quantity - i.packed_qty, 0) : 0;
  const total = order ? order.order_items.reduce((s, i) => s + i.quantity, 0) : 0;

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <Toast toast={toast} />
      {!done && <CameraScanner onScan={onScan} paused={busy || pending} compact hint={order ? "Scan each item as you pack it" : "Scan the order QR on the packing slip"} />}

      {!order && (
        <div className="rounded-2xl border border-line bg-white">
          <p className="border-b border-line px-4 py-3 text-sm font-bold">Waiting to be packed ({queue.length})</p>
          {queue.length === 0 ? <p className="p-4 text-sm text-muted">Nothing to pack right now.</p> : (
            <ul className="divide-y divide-line">
              {queue.map((q) => (
                <li key={q.id}><button onClick={() => open(q.id)} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm">
                  <span><span className="font-semibold">{q.order_number}</span> · {q.full_name}<span className="block text-xs text-muted">{q.units} item{q.units === 1 ? "" : "s"} · {q.delivery_method === "pickup" ? "Pickup" : "Delivery"}{q.status === "processing" ? " · started" : ""}</span></span>
                  <ChevronRight className="size-4 text-muted" /></button></li>
              ))}
            </ul>
          )}
        </div>
      )}

      {order && (
        <OrderCard o={order}>
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-bold">{done ? "Packed ✓" : left === 0 ? "All items scanned" : `${total - left} of ${total} scanned`}</span>
              {!done && total - left > 0 && <button onClick={() => start(async () => { await packReset(order.id); const f = await getScanOrder(order.id); if (f.ok) setOrder(f.data); })} className="flex items-center gap-1 text-xs text-muted"><RotateCcw className="size-3" />Start again</button>}
            </div>
            <div className="mb-3 h-2 overflow-hidden rounded-full bg-paper"><div className="h-full bg-olive transition-all" style={{ width: `${total ? ((total - left) / total) * 100 : 0}%` }} /></div>
            <ul className="space-y-2">
              {order.order_items.map((i) => {
                const full = i.packed_qty >= i.quantity;
                return (
                  <li key={i.id} className={cn("flex items-center gap-3 rounded-xl border p-2.5", full ? "border-olive/40 bg-olive/5" : "border-line")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {i.image_url ? <img src={i.image_url} alt="" className="size-12 rounded-lg object-cover" /> : <div className="size-12 rounded-lg bg-paper" />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{i.product_name}</p>
                      <p className="text-xs text-muted">{i.variant_label} · <span className="font-mono">{i.sku}</span></p>
                    </div>
                    <span className={cn("flex h-8 min-w-12 items-center justify-center rounded-full px-2 text-sm font-bold", full ? "bg-olive text-white" : "bg-paper")}>
                      {full ? <Check className="size-4" /> : `${i.packed_qty}/${i.quantity}`}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="mt-4 grid gap-2">
            {!done ? (
              <button disabled={left > 0 || pending} onClick={() => start(async () => {
                const r = await setScanStatus(order.id, "packed");
                if (!r.ok) { feedback("error"); show(r.error, "error"); return; }
                feedback("done"); setDone(true); router.refresh();
              })} className="btn-accent w-full py-4 text-base disabled:opacity-40">
                {pending && <Loader2 className="size-4 animate-spin" />}{left > 0 ? `Scan ${left} more item${left === 1 ? "" : "s"}` : "Seal parcel · mark packed"}
              </button>
            ) : (
              <>
                <a href={`/admin/orders/${order.id}/label`} target="_blank" className="btn-primary w-full py-4 text-base"><Printer className="size-4" />Print parcel sticker</a>
                <button onClick={() => { setOrder(null); setDone(false); }} className="btn-outline w-full">Next order</button>
              </>
            )}
            {!done && <button onClick={() => setOrder(null)} className="text-sm text-muted underline">Cancel — pack another order</button>}
          </div>
        </OrderCard>
      )}
    </div>
  );
}
