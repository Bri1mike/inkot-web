"use client";
import { MapPin, Phone, Store } from "lucide-react";
import { formatGHS } from "@/lib/money";
import { CHANNEL_LABEL, ORDER_STATUS_LABEL, type OrderStatus, type SalesChannel } from "@/lib/types";
import type { ScanOrder } from "./actions";

export function OrderCard({ o, children }: { o: ScanOrder; children?: React.ReactNode }) {
  const cod = o.payment_method === "cod" && o.payment_status !== "paid";
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-extrabold">{o.order_number}</p>
          <p className="text-xs text-muted">{CHANNEL_LABEL[o.channel as SalesChannel] ?? o.channel} · {ORDER_STATUS_LABEL[o.status as OrderStatus] ?? o.status}</p>
        </div>
        <div className="text-right">
          <p className="font-bold">{formatGHS(o.total_pesewas)}</p>
          <p className={`text-xs font-semibold ${cod ? "text-flame" : "text-olive"}`}>{cod ? "Collect on delivery" : o.payment_status === "paid" ? "Paid" : o.payment_status}</p>
        </div>
      </div>
      <div className="mt-3 space-y-1 text-sm">
        <p className="font-semibold">{o.full_name}</p>
        {o.phone && <a href={`tel:${o.phone}`} className="flex items-center gap-2 text-muted"><Phone className="size-3.5" />{o.phone}</a>}
        {o.delivery_method === "delivery" && <p className="flex items-start gap-2 text-muted"><MapPin className="mt-0.5 size-3.5 shrink-0" />{[o.address_line, o.landmark, o.city, o.region].filter(Boolean).join(", ")}</p>}
        {o.delivery_method === "pickup" && <p className="flex items-center gap-2 text-muted"><Store className="size-3.5" />Pickup: {o.pickup_points?.name ?? "—"}</p>}
        {o.customer_note && <p className="rounded-lg bg-paper p-2 text-xs">“{o.customer_note}”</p>}
      </div>
      {children}
    </div>
  );
}
