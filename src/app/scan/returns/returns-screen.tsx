"use client";
import { useState, useTransition } from "react";
import { Check, Loader2, Minus } from "lucide-react";
import { CameraScanner, feedback } from "@/components/scan/camera-scanner";
import { cn } from "@/lib/utils";
import { getScanOrder, lookupCode, returnItems, type ScanOrder } from "../actions";
import { OrderCard } from "../order-card";
import { Toast, useToast } from "../toast";

export function ReturnsScreen() {
  const [order, setOrder] = useState<ScanOrder | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [damaged, setDamaged] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState("");
  const [done, setDone] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const { toast, show } = useToast();

  async function onScan(code: string) {
    setBusy(true);
    try {
      const r = await lookupCode(code);
      if (!r.ok) { feedback("error"); return show(r.error, "error"); }
      if (!order) {
        if (r.data.type !== "order") { feedback("error"); return show("Scan the order QR or type the order number first", "error"); }
        const o = await getScanOrder(r.data.order_id);
        if (!o.ok) { feedback("error"); return show(o.error, "error"); }
        feedback("ok"); setOrder(o.data); setQty({}); setDamaged({}); setDone(null); return;
      }
      if (r.data.type !== "variant") { feedback("error"); return show("Scan the item's sticker", "error"); }
      const vid = r.data.variant_id;
      const item = order.order_items.find((i) => i.variant_id === vid);
      if (!item) { feedback("error"); return show(`${r.data.product_name} was not in ${order.order_number}`, "error"); }
      const cur = qty[vid] ?? 0;
      if (cur >= item.quantity - item.returned_qty) { feedback("error"); return show(`All returnable ${item.product_name} already scanned`, "error"); }
      feedback("ok"); setQty({ ...qty, [vid]: cur + 1 }); show(`↩ ${item.product_name} ${item.variant_label ?? ""}`, "ok");
    } finally { setBusy(false); }
  }

  const count = Object.values(qty).reduce((s, n) => s + n, 0);

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <Toast toast={toast} />
      {done === null && <CameraScanner onScan={onScan} paused={busy || pending} compact hint={order ? "Scan each returned item" : "Scan the order QR (or type the order number)"} />}
      {order && (
        <OrderCard o={order}>
          {done !== null ? (
            <div className="mt-4 space-y-2">
              <p className="flex items-center justify-center gap-2 rounded-xl bg-olive/10 p-4 font-bold text-olive"><Check className="size-5" />{done} item{done === 1 ? "" : "s"} returned</p>
              <p className="text-center text-xs text-muted">Refund the customer separately if needed (Orders → this order).</p>
              <button onClick={() => { setOrder(null); setDone(null); setReason(""); }} className="btn-outline w-full">Next return</button>
            </div>
          ) : (
            <>
              <ul className="mt-4 space-y-2">
                {order.order_items.map((i) => {
                  const n = qty[i.variant_id] ?? 0;
                  const left = i.quantity - i.returned_qty;
                  return (
                    <li key={i.id} className={cn("rounded-xl border p-3 text-sm", n ? "border-ink" : "border-line")}>
                      <div className="flex items-center gap-2">
                        <span className="flex-1"><b>{i.product_name}</b> <span className="text-muted">{i.variant_label}</span>
                          <span className="block text-xs text-muted">Sold {i.quantity}{i.returned_qty ? ` · already returned ${i.returned_qty}` : ""}</span></span>
                        <span className="font-bold">{n}/{left}</span>
                        {n > 0 && <button aria-label="Less" onClick={() => setQty({ ...qty, [i.variant_id]: n - 1 })} className="rounded-full border border-line p-1"><Minus className="size-3.5" /></button>}
                      </div>
                      {n > 0 && (
                        <label className="mt-2 flex items-center gap-2 text-xs">
                          <input type="checkbox" checked={!!damaged[i.variant_id]} onChange={(e) => setDamaged({ ...damaged, [i.variant_id]: e.target.checked })} className="size-4 accent-flame" />
                          Damaged — don&apos;t put back on sale
                        </label>
                      )}
                    </li>
                  );
                })}
              </ul>
              <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (e.g. wrong size)" className="mt-3 w-full rounded-xl border border-line p-3 text-base" />
              <button disabled={count === 0 || pending} onClick={() => start(async () => {
                const items = Object.entries(qty).filter(([, n]) => n > 0).map(([variant_id, quantity]) => ({ variant_id, quantity, restock: !damaged[variant_id] }));
                const r = await returnItems(order.id, items, reason);
                if (!r.ok) { feedback("error"); show(r.error, "error"); return; }
                feedback("done"); setDone(r.data);
              })} className="btn-accent mt-3 w-full py-4 text-base disabled:opacity-40">
                {pending && <Loader2 className="size-4 animate-spin" />}{count ? `Return ${count} item${count === 1 ? "" : "s"}` : "Scan the returned items"}
              </button>
              <button onClick={() => setOrder(null)} className="mt-2 w-full text-sm text-muted underline">Different order</button>
            </>
          )}
        </OrderCard>
      )}
    </div>
  );
}
