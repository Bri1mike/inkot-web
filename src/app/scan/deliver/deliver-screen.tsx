"use client";
import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { CameraScanner, feedback } from "@/components/scan/camera-scanner";
import { formatGHS } from "@/lib/money";
import { collectPayment, getScanOrder, lookupCode, setScanStatus, type ScanOrder } from "../actions";
import { OrderCard } from "../order-card";
import { Chips } from "../ui";
import { Toast, useToast } from "../toast";

export function DeliverScreen() {
  const [order, setOrder] = useState<ScanOrder | null>(null);
  const [channel, setChannel] = useState<"cash" | "mobile_money" | "card">("cash");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const { toast, show } = useToast();

  async function onScan(code: string) {
    setBusy(true);
    const r = await lookupCode(code);
    if (!r.ok || r.data.type !== "order") { setBusy(false); feedback("error"); return show(r.ok ? "Scan the parcel's QR sticker" : r.error, "error"); }
    const o = await getScanOrder(r.data.order_id);
    setBusy(false);
    if (!o.ok) { feedback("error"); return show(o.error, "error"); }
    feedback("ok"); setOrder(o.data); setDone(o.data.status === "delivered");
  }

  const cod = order && order.payment_method === "cod" && order.payment_status !== "paid";
  const ready = order && (order.status === "shipped" || (order.status === "packed" && order.delivery_method === "pickup"));

  function confirm() {
    if (!order) return;
    start(async () => {
      if (cod) {
        const p = await collectPayment(order.id, channel);
        if (!p.ok) { feedback("error"); show(p.error, "error"); return; }
      }
      const s = await setScanStatus(order.id, "delivered");
      if (!s.ok) { feedback("error"); show(s.error, "error"); return; }
      feedback("done"); setDone(true);
    });
  }

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <Toast toast={toast} />
      {!order && <CameraScanner onScan={onScan} paused={busy} hint="Scan the parcel QR when handing it over" />}
      {order && (
        <OrderCard o={order}>
          <ul className="mt-3 space-y-1 text-sm">{order.order_items.map((i) => <li key={i.id}>{i.quantity}× {i.product_name} <span className="text-muted">{i.variant_label}</span></li>)}</ul>
          <div className="mt-4 space-y-3">
            {done ? (
              <p className="flex items-center justify-center gap-2 rounded-xl bg-olive/10 p-4 font-bold text-olive"><Check className="size-5" />{order.delivery_method === "pickup" ? "Collected" : "Delivered"}</p>
            ) : !ready ? (
              <p className="rounded-xl bg-flame/10 p-3 text-sm text-flame">
                {order.status === "packed" ? "This parcel hasn't been dispatched yet. Scan it on the Dispatch screen first." : `This order is ${order.status.replace("_", " ")}, so it can't be handed over yet.`}
              </p>
            ) : (
              <>
                {cod && (
                  <div className="rounded-xl border-2 border-flame p-3">
                    <p className="text-sm">Collect from the customer</p>
                    <p className="text-2xl font-extrabold">{formatGHS(order.total_pesewas)}</p>
                    <div className="mt-2"><Chips value={channel} options={[["cash", "Cash"], ["mobile_money", "MoMo"], ["card", "Card"]] as const} onChange={setChannel} /></div>
                  </div>
                )}
                <button onClick={confirm} disabled={pending} className="btn-accent w-full py-4 text-base">
                  {pending && <Loader2 className="size-4 animate-spin" />}
                  {cod ? `Money received · confirm ${order.delivery_method === "pickup" ? "collected" : "delivered"}` : `Confirm ${order.delivery_method === "pickup" ? "collected" : "delivered"}`}
                </button>
              </>
            )}
            <button onClick={() => { setOrder(null); setDone(false); }} className="btn-outline w-full">Scan next parcel</button>
          </div>
        </OrderCard>
      )}
    </div>
  );
}
