"use client";
import { useState } from "react";
import { formatGHS } from "@/lib/money";
import { CHANNEL_LABEL, type SalesChannel } from "@/lib/types";
import { Barcode, PrintBar, QR } from "../barcode";

export interface LabelOrder {
  id: string; order_number: string; created_at: string; channel: string; status: string; full_name: string; phone: string | null; email: string | null;
  region: string | null; city: string | null; address_line: string | null; landmark: string | null; gps_address: string | null;
  delivery_method: string; payment_method: string; payment_status: string; payment_channel: string | null;
  subtotal_pesewas: number; delivery_pesewas: number; discount_pesewas: number; total_pesewas: number; customer_note: string | null;
  courier: string | null; tracking_code: string | null;
  delivery_zones: { name: string } | null; pickup_points: { name: string; address: string; city: string; phone: string | null } | null;
  order_items: { product_name: string; variant_label: string | null; sku: string; quantity: number; unit_price_pesewas: number; line_total_pesewas: number }[];
}

const FORMATS: Record<string, { label: string; page: string; w: string; h: string }> = {
  "4x6": { label: "Parcel sticker 4 × 6 in (100 × 150 mm)", page: "100mm 150mm", w: "100mm", h: "150mm" },
  a6: { label: "A6 (105 × 148 mm)", page: "A6", w: "105mm", h: "148mm" },
  a4: { label: "A4 packing slip", page: "A4", w: "210mm", h: "297mm" },
  receipt: { label: "Till receipt (80 mm roll)", page: "80mm auto", w: "80mm", h: "auto" },
};
const PAY: Record<string, string> = { cash: "Cash", mobile_money: "Mobile Money", card: "Card", bank: "Bank transfer" };

export function OrderLabels({ orders, brand, initialFormat }: { orders: LabelOrder[]; brand: string; initialFormat: string }) {
  const [format, setFormat] = useState(FORMATS[initialFormat] ? initialFormat : "4x6");
  const f = FORMATS[format];
  return (
    <>
      <style>{`@page { size: ${f.page}; margin: ${format === "a4" ? "10mm" : "0"}; } @media print { html, body { background: #fff !important; } }`}</style>
      <PrintBar>
        <p className="text-sm font-semibold">{orders.length} order{orders.length === 1 ? "" : "s"}</p>
        <select value={format} onChange={(e) => setFormat(e.target.value)} className="rounded-lg border border-line px-2 py-1.5 text-sm">
          {Object.entries(FORMATS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <p className="text-xs text-muted">Print dialog: margins none, scale 100%.</p>
      </PrintBar>
      <div className="flex flex-col items-center gap-4 p-4 print:block print:p-0">
        {orders.map((o) => format === "receipt" ? <Receipt key={o.id} o={o} brand={brand} /> : <Parcel key={o.id} o={o} brand={brand} f={f} big={format !== "a4"} />)}
      </div>
    </>
  );
}

function Parcel({ o, brand, f, big }: { o: LabelOrder; brand: string; f: { w: string; h: string }; big: boolean }) {
  const cod = o.payment_method === "cod" && o.payment_status !== "paid";
  const units = o.order_items.reduce((s, i) => s + i.quantity, 0);
  return (
    <div className="flex flex-col bg-white text-black shadow print:shadow-none" style={{ width: big ? f.w : "190mm", minHeight: big ? f.h : undefined, height: big ? f.h : undefined, padding: "4mm", breakAfter: "page", fontFamily: "Inter Variable, Arial, sans-serif", overflow: "hidden" }}>
      <div className="flex items-start justify-between border-b-2 border-black pb-2">
        <div>
          <p className="text-[18pt] font-black leading-none">{brand}</p>
          <p className="mt-1 text-[7pt]">{new Date(o.created_at).toLocaleDateString("en-GH", { day: "numeric", month: "short", year: "numeric" })} · {CHANNEL_LABEL[o.channel as SalesChannel] ?? o.channel}</p>
          <p className="mt-2 text-[15pt] font-black leading-none">{o.order_number}</p>
        </div>
        <QR value={`${typeof window !== "undefined" ? window.location.origin : ""}/track/${o.order_number}`} size={big ? 92 : 80} />
      </div>

      <div className="border-b-2 border-black py-2">
        <p className="text-[7pt] font-bold uppercase tracking-widest">{o.delivery_method === "pickup" ? "Collect at" : o.delivery_method === "in_store" ? "Customer" : "Deliver to"}</p>
        <p className="text-[13pt] font-black leading-tight">{o.full_name}</p>
        {o.phone && <p className="text-[11pt] font-bold">{o.phone}</p>}
        {o.delivery_method === "delivery" && (
          <p className="text-[9.5pt] leading-snug">{o.address_line}{o.landmark ? ` (near ${o.landmark})` : ""}<br />
            <b>{[o.city, o.region].filter(Boolean).join(", ")}</b>{o.gps_address ? ` · ${o.gps_address}` : ""}{o.delivery_zones ? ` · ${o.delivery_zones.name}` : ""}</p>
        )}
        {o.delivery_method === "pickup" && o.pickup_points && (
          <p className="text-[9.5pt] leading-snug"><b>{o.pickup_points.name}</b><br />{o.pickup_points.address}, {o.pickup_points.city}</p>
        )}
        {o.customer_note && <p className="mt-1 text-[8pt] italic">Note: {o.customer_note}</p>}
      </div>

      <div className={`my-2 flex items-center justify-between px-2 py-1.5 ${cod ? "bg-black text-white" : "border-2 border-black"}`}>
        <span className="text-[10pt] font-black uppercase">{cod ? "Collect cash / MoMo" : "Paid"}</span>
        <span className="text-[14pt] font-black">{cod ? formatGHS(o.total_pesewas) : "✓"}</span>
      </div>

      <div className="min-h-0 flex-1">
        <p className="text-[7pt] font-bold uppercase tracking-widest">Contents · {units} item{units === 1 ? "" : "s"}</p>
        <table className="mt-1 w-full text-[8pt] leading-tight">
          <tbody>
            {o.order_items.map((i, k) => (
              <tr key={k} className="border-b border-black/20 align-top">
                <td className="w-5 py-0.5 font-black">{i.quantity}×</td>
                <td className="py-0.5"><b>{i.product_name}</b> {i.variant_label}</td>
                <td className="py-0.5 text-right font-mono text-[6.5pt]">{i.sku}</td>
                <td className="w-4 py-0.5 text-right">☐</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-2 flex items-end justify-between border-t-2 border-black pt-2">
        <div className="text-[7pt]">{o.courier && <>Courier: <b>{o.courier}</b>{o.tracking_code ? ` · ${o.tracking_code}` : ""}<br /></>}Customer: scan QR to track · Staff: scan to update</div>
        <Barcode value={o.order_number} height={32} width={1.4} />
      </div>
    </div>
  );
}

function Receipt({ o, brand }: { o: LabelOrder; brand: string }) {
  return (
    <div className="bg-white p-[4mm] text-black shadow print:shadow-none" style={{ width: "80mm", breakAfter: "page", fontFamily: "Inter Variable, Arial, sans-serif" }}>
      <p className="text-center text-[16pt] font-black">{brand}</p>
      <p className="text-center text-[8pt]">Receipt · {o.order_number}<br />{new Date(o.created_at).toLocaleString("en-GH", { dateStyle: "medium", timeStyle: "short" })}</p>
      <div className="my-2 border-t border-dashed border-black" />
      <table className="w-full text-[8.5pt]">
        <tbody>
          {o.order_items.map((i, k) => (
            <tr key={k} className="align-top">
              <td className="py-0.5">{i.quantity}× {i.product_name}<br /><span className="text-[7pt]">{i.variant_label} · {formatGHS(i.unit_price_pesewas)}</span></td>
              <td className="py-0.5 text-right">{formatGHS(i.line_total_pesewas)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="my-2 border-t border-dashed border-black" />
      <div className="space-y-0.5 text-[8.5pt]">
        <Row k="Subtotal" v={formatGHS(o.subtotal_pesewas)} />
        {o.discount_pesewas > 0 && <Row k="Discount" v={`− ${formatGHS(o.discount_pesewas)}`} />}
        {o.delivery_pesewas > 0 && <Row k="Delivery" v={formatGHS(o.delivery_pesewas)} />}
        <div className="flex justify-between text-[11pt] font-black"><span>Total</span><span>{formatGHS(o.total_pesewas)}</span></div>
        <Row k="Paid by" v={o.payment_status === "paid" ? PAY[o.payment_channel ?? ""] ?? o.payment_channel ?? "—" : "Pay on delivery"} />
        {o.full_name !== "Walk-in customer" && <Row k="Customer" v={o.full_name} />}
      </div>
      <div className="mt-3 flex flex-col items-center gap-1">
        <QR value={o.order_number} size={70} />
        <p className="text-center text-[7pt]">Keep this receipt for exchanges.<br />Thank you for shopping with {brand}!</p>
      </div>
    </div>
  );
}
const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between"><span>{k}</span><span>{v}</span></div>;
