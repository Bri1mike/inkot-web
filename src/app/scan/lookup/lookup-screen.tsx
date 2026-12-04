"use client";
import { useState } from "react";
import { CameraScanner, feedback } from "@/components/scan/camera-scanner";
import { formatGHS } from "@/lib/money";
import { CHANNEL_LABEL, ORDER_STATUS_LABEL, type OrderStatus, type SalesChannel } from "@/lib/types";
import { lookupCode, type CodeResult } from "../actions";
import { Toast, useToast } from "../toast";

export function LookupScreen({ canSeeOrders }: { canSeeOrders: boolean }) {
  const [res, setRes] = useState<CodeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast, show } = useToast();

  async function onScan(code: string) {
    setBusy(true);
    const r = await lookupCode(code);
    setBusy(false);
    if (!r.ok) { feedback("error"); return show(r.error, "error"); }
    feedback(r.data.type === "unknown" ? "error" : "ok");
    setRes(r.data);
  }

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <Toast toast={toast} />
      <CameraScanner onScan={onScan} paused={busy} compact />
      {res?.type === "variant" && (
        <div className="flex gap-4 rounded-2xl border border-line bg-white p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {res.image_url ? <img src={res.image_url} alt="" className="h-28 w-24 rounded-xl object-cover" /> : <div className="h-28 w-24 rounded-xl bg-paper" />}
          <div className="min-w-0 flex-1 space-y-1 text-sm">
            <p className="font-bold">{res.product_name}</p>
            <p className="text-muted">{[res.color, res.size].filter(Boolean).join(" / ")}</p>
            <p className="text-lg font-extrabold">{formatGHS(res.price_pesewas)}</p>
            <p><b className={res.available > 0 ? "text-olive" : "text-flame"}>{res.available} available</b> <span className="text-muted">· {res.on_hand} on shelf</span></p>
            {res.bin_location && <p className="text-muted">Shelf: <b className="text-ink">{res.bin_location}</b></p>}
            <p className="font-mono text-xs text-muted">{res.sku}{res.barcode ? ` · ${res.barcode}` : ""}</p>
            {!res.is_active || res.product_status !== "active" ? <p className="text-xs font-semibold text-flame">Not on sale on the website</p> : null}
          </div>
        </div>
      )}
      {res?.type === "order" && (
        <div className="rounded-2xl border border-line bg-white p-4 text-sm">
          <p className="text-lg font-extrabold">{res.order_number}</p>
          <p className="text-muted">{CHANNEL_LABEL[res.channel as SalesChannel] ?? res.channel} · {ORDER_STATUS_LABEL[res.status as OrderStatus] ?? res.status}</p>
          <p className="mt-2">{res.full_name} · {formatGHS(res.total_pesewas)} · {res.payment_status === "paid" ? "Paid" : "Not paid yet"}</p>
          {canSeeOrders && <a href={`/admin/orders/${res.order_id}`} className="mt-3 inline-block underline">Open in admin</a>}
        </div>
      )}
      {res?.type === "unknown" && <p className="rounded-2xl border border-flame bg-white p-4 text-sm">No product or order matches <span className="font-mono">{res.code}</span>.</p>}
    </div>
  );
}
