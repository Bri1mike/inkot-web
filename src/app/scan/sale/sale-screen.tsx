"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Check, Loader2, Minus, Plus, Printer, Search, Trash2, X } from "lucide-react";
import { CameraScanner, feedback } from "@/components/scan/camera-scanner";
import { formatGHS } from "@/lib/money";
import type { DeliveryZone, PickupPoint } from "@/lib/types";
import { createSale, linkBarcode, lookupCode, searchVariants, type VariantHit } from "../actions";
import { Toast, useToast } from "../toast";
import { Chips, Field, Section } from "../ui";

interface Line { variant_id: string; name: string; label: string; sku: string; price: number; available: number; qty: number }
const label = (c: string | null, s: string | null) => [c, s].filter(Boolean).join(" / ");

const CHANNELS = [["in_store", "In store"], ["whatsapp", "WhatsApp"], ["phone", "Phone"], ["instagram", "Instagram"], ["tiktok", "TikTok"], ["other", "Other"]] as const;
const PAYMENTS = [["cash", "Cash"], ["mobile_money", "MoMo"], ["card", "Card"], ["bank", "Bank transfer"], ["cod", "Pay on delivery"]] as const;

export function SaleScreen({ zones, pickups, canLink }: { zones: DeliveryZone[]; pickups: PickupPoint[]; canLink: boolean }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [step, setStep] = useState<"items" | "checkout" | "done">("items");
  const [busy, setBusy] = useState(false);
  const { toast, show } = useToast();
  const [search, setSearch] = useState("");
  const [hits, setHits] = useState<VariantHit[]>([]);
  const [unknown, setUnknown] = useState<string | null>(null);

  const [channel, setChannel] = useState<string>("in_store");
  const [method, setMethod] = useState<"in_store" | "delivery" | "pickup">("in_store");
  const [payment, setPayment] = useState<string>("cash");
  const [cust, setCust] = useState({ full_name: "", phone: "", email: "", city: "", address_line: "", landmark: "", region: "" });
  const [zoneId, setZoneId] = useState<string>("");
  const [fee, setFee] = useState<string>("");
  const [pickupId, setPickupId] = useState<string>(pickups[0]?.id ?? "");
  const [discount, setDiscount] = useState<string>("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<{ id: string; order_number: string; total_pesewas: number; status: string } | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Keep the basket if the phone locks or the page reloads.
  useEffect(() => {
    try { const s = localStorage.getItem("inkot-sale"); if (s) setLines(JSON.parse(s)); } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) try { localStorage.setItem("inkot-sale", JSON.stringify(lines)); } catch {} }, [lines, loaded]);

  useEffect(() => {
    if (search.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(async () => { const r = await searchVariants(search); if (r.ok) setHits(r.data); }, 250);
    return () => clearTimeout(t);
  }, [search]);

  function addLine(l: Omit<Line, "qty">) {
    setLines((prev) => {
      const i = prev.findIndex((x) => x.variant_id === l.variant_id);
      const cur = i >= 0 ? prev[i].qty : 0;
      if (cur + 1 > l.available) {
        feedback("error"); show(`Only ${l.available} ${l.name} ${l.label} available`, "error");
        return prev;
      }
      feedback("ok"); show(`Added ${l.name} ${l.label}`, "ok");
      if (i >= 0) return prev.map((x, j) => (j === i ? { ...x, qty: x.qty + 1, available: l.available } : x));
      return [{ ...l, qty: 1 }, ...prev];
    });
  }

  async function onScan(code: string) {
    if (busy) return;
    setBusy(true);
    const r = await lookupCode(code);
    setBusy(false);
    if (!r.ok) { feedback("error"); return show(r.error, "error"); }
    const d = r.data;
    if (d.type === "variant") {
      if (!d.is_active || d.product_status === "archived") { feedback("error"); return show(`${d.product_name} is not on sale`, "error"); }
      addLine({ variant_id: d.variant_id, name: d.product_name, label: label(d.color, d.size), sku: d.sku, price: d.price_pesewas, available: d.available });
    } else if (d.type === "order") {
      feedback("error"); show(`That's parcel ${d.order_number}, not a product`, "error");
    } else {
      feedback("error"); setUnknown(code);
    }
  }

  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const disc = Math.min(Math.round((parseFloat(discount) || 0) * 100), subtotal);
  const zone = zones.find((z) => z.id === zoneId);
  const feeP = method === "delivery" ? (fee !== "" ? Math.round((parseFloat(fee) || 0) * 100) : zone?.fee_pesewas ?? 0) : 0;
  const total = subtotal - disc + feeP;
  const units = lines.reduce((s, l) => s + l.qty, 0);

  function submit() {
    setError(null);
    start(async () => {
      const r = await createSale({
        items: lines.map((l) => ({ variant_id: l.variant_id, quantity: l.qty })),
        customer: cust, channel, deliveryMethod: method, payment: method === "in_store" && payment === "cod" ? "cash" : payment,
        zoneId: zoneId || null, pickupPointId: method === "pickup" ? pickupId : null,
        deliveryFee: method === "delivery" ? feeP : null, discount: disc, note,
      });
      if (!r.ok) { feedback("error"); setError(r.error); return; }
      feedback("done"); setResult(r.data); setStep("done"); setLines([]);
    });
  }

  function reset() {
    setResult(null); setStep("items"); setCust({ full_name: "", phone: "", email: "", city: "", address_line: "", landmark: "", region: "" });
    setDiscount(""); setNote(""); setFee(""); setMethod("in_store"); setChannel("in_store"); setPayment("cash"); setError(null);
  }

  if (step === "done" && result) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-4 text-center">
        <div className="mx-auto mt-6 flex size-16 items-center justify-center rounded-full bg-olive text-white"><Check className="size-8" /></div>
        <div>
          <p className="text-2xl font-extrabold">{result.order_number}</p>
          <p className="text-muted">{formatGHS(result.total_pesewas)} · {result.status === "delivered" ? "Sold and handed over" : result.status === "paid" ? "Paid — goes to packing" : "Confirmed — pay on delivery"}</p>
        </div>
        <p className="text-sm text-muted">Stock has been updated on the website.</p>
        <div className="grid gap-2">
          <a href={`/admin/orders/${result.id}/label`} target="_blank" className="btn-outline w-full"><Printer className="size-4" />{result.status === "delivered" ? "Print receipt" : "Print parcel sticker"}</a>
          <button onClick={reset} className="btn-accent w-full">Next sale</button>
          <Link href="/scan" className="text-sm text-muted underline">Back to scanner</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <Toast toast={toast} />
      {step === "items" && (
        <>
          <CameraScanner onScan={onScan} paused={busy || unknown !== null} compact hint="Scan each item's sticker" />
          {unknown && (
            <UnknownCode code={unknown} canLink={canLink} onClose={() => setUnknown(null)}
              onLinked={(h) => { setUnknown(null); addLine({ variant_id: h.variant_id, name: h.product_name, label: label(h.color, h.size), sku: h.sku, price: h.price_pesewas, available: h.available }); }} />
          )}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="No sticker? Search by name"
              className="w-full rounded-xl border border-line bg-white py-3 pl-9 pr-9 text-base focus:border-ink focus:outline-none" />
            {search && <button onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2" aria-label="Clear"><X className="size-4" /></button>}
            {hits.length > 0 && (
              <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-line bg-white shadow-lg">
                {hits.map((h) => (
                  <li key={h.variant_id}>
                    <button disabled={h.available < 1} onClick={() => { addLine({ variant_id: h.variant_id, name: h.product_name, label: label(h.color, h.size), sku: h.sku, price: h.price_pesewas, available: h.available }); setSearch(""); }}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-paper disabled:opacity-40">
                      <span><span className="block font-medium">{h.product_name}</span><span className="text-xs text-muted">{label(h.color, h.size)} · {h.sku}</span></span>
                      <span className="text-right text-xs"><span className="block font-semibold">{formatGHS(h.price_pesewas)}</span><span className="text-muted">{h.available} left</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-white">
            {lines.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted">Scanned items appear here.</p>
            ) : (
              <ul className="divide-y divide-line">
                {lines.map((l) => (
                  <li key={l.variant_id} className="flex items-center gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{l.name}</p>
                      <p className="text-xs text-muted">{l.label} · {formatGHS(l.price)}</p>
                    </div>
                    <div className="flex items-center rounded-full border border-line">
                      <button aria-label="Less" onClick={() => setLines((p) => p.flatMap((x) => (x.variant_id === l.variant_id ? (x.qty > 1 ? [{ ...x, qty: x.qty - 1 }] : []) : [x])))} className="p-2">{l.qty > 1 ? <Minus className="size-4" /> : <Trash2 className="size-4 text-flame" />}</button>
                      <span className="w-6 text-center text-sm font-bold">{l.qty}</span>
                      <button aria-label="More" disabled={l.qty >= l.available} onClick={() => setLines((p) => p.map((x) => (x.variant_id === l.variant_id ? { ...x, qty: x.qty + 1 } : x)))} className="p-2 disabled:opacity-30"><Plus className="size-4" /></button>
                    </div>
                    <p className="w-20 text-right text-sm font-semibold">{formatGHS(l.price * l.qty)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="sticky bottom-0 -mx-4 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur">
            <button disabled={lines.length === 0} onClick={() => setStep("checkout")} className="btn-accent w-full py-4 text-base disabled:opacity-40">
              Continue · {units} item{units === 1 ? "" : "s"} · {formatGHS(subtotal)}
            </button>
          </div>
        </>
      )}

      {step === "checkout" && (
        <div className="space-y-4">
          <button onClick={() => setStep("items")} className="text-sm text-muted underline">← Back to items ({units})</button>
          <Section title="Where did the sale come from?">
            <Chips value={channel} options={CHANNELS} onChange={(v) => { setChannel(v); if (v !== "in_store" && method === "in_store") setMethod("delivery"); }} />
          </Section>
          <Section title="How does the customer get it?">
            <Chips value={method} options={[["in_store", "Takes it now"], ["delivery", "Delivery"], ...(pickups.length ? [["pickup", "Pickup point"] as const] : [])]}
              onChange={(v) => { setMethod(v as typeof method); if (v === "in_store" && payment === "cod") setPayment("cash"); }} />
          </Section>
          <Section title="Customer">
            <Field label={method === "in_store" ? "Name (optional)" : "Name"} value={cust.full_name} onChange={(v) => setCust({ ...cust, full_name: v })} />
            <Field label={method === "in_store" ? "Phone (optional)" : "Phone"} type="tel" value={cust.phone} onChange={(v) => setCust({ ...cust, phone: v })} />
            {method === "delivery" && (
              <>
                <Field label="Town / city" value={cust.city} onChange={(v) => setCust({ ...cust, city: v })} />
                <Field label="Area & street" value={cust.address_line} onChange={(v) => setCust({ ...cust, address_line: v })} />
                <Field label="Landmark (optional)" value={cust.landmark} onChange={(v) => setCust({ ...cust, landmark: v })} />
                <label className="block text-sm"><span className="mb-1 block font-medium">Delivery zone</span>
                  <select value={zoneId} onChange={(e) => { setZoneId(e.target.value); setFee(""); }} className="w-full rounded-xl border border-line bg-white p-3 text-base">
                    <option value="">Choose…</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name} · {formatGHS(z.fee_pesewas)}</option>)}
                  </select></label>
                <Field label="Delivery fee charged (GH₵)" type="number" value={fee !== "" ? fee : zone ? (zone.fee_pesewas / 100).toString() : ""} onChange={setFee} />
              </>
            )}
            {method === "pickup" && (
              <label className="block text-sm"><span className="mb-1 block font-medium">Pickup point</span>
                <select value={pickupId} onChange={(e) => setPickupId(e.target.value)} className="w-full rounded-xl border border-line bg-white p-3 text-base">
                  {pickups.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.city}</option>)}
                </select></label>
            )}
          </Section>
          <Section title="Payment">
            <Chips value={payment} options={PAYMENTS.filter(([v]) => method !== "in_store" || v !== "cod")} onChange={setPayment} />
            <Field label="Discount (GH₵, optional)" type="number" value={discount} onChange={setDiscount} />
            <Field label="Note (optional)" value={note} onChange={setNote} />
          </Section>
          <div className="rounded-2xl border border-line bg-white p-4 text-sm">
            <Row k={`Items (${units})`} v={formatGHS(subtotal)} />
            {disc > 0 && <Row k="Discount" v={`− ${formatGHS(disc)}`} />}
            {method === "delivery" && <Row k="Delivery" v={formatGHS(feeP)} />}
            <div className="mt-2 flex justify-between border-t border-line pt-2 text-base font-extrabold"><span>Total</span><span>{formatGHS(total)}</span></div>
          </div>
          {error && <p className="rounded-xl bg-flame/10 p-3 text-sm text-flame">{error}</p>}
          <button onClick={submit} disabled={pending} className="btn-accent w-full py-4 text-base">
            {pending && <Loader2 className="size-4 animate-spin" />}
            {payment === "cod" ? `Confirm order · ${formatGHS(total)} to collect` : `Paid · record sale ${formatGHS(total)}`}
          </button>
        </div>
      )}
    </div>
  );
}

function UnknownCode({ code, canLink, onClose, onLinked }: { code: string; canLink: boolean; onClose: () => void; onLinked: (h: VariantHit) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<VariantHit[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(async () => { const r = await searchVariants(q); if (r.ok) setHits(r.data); }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="rounded-2xl border-2 border-flame bg-white p-4 text-sm">
      <div className="flex items-start justify-between gap-2">
        <p><b>Unknown code</b> <span className="font-mono text-xs">{code}</span><br />
          <span className="text-muted">{canLink ? "If this is a supplier's barcode, link it to the item once and it will scan from now on." : "Ask someone with Products access to link this barcode, or search by name."}</span></p>
        <button onClick={onClose} aria-label="Close"><X className="size-4" /></button>
      </div>
      {canLink && (
        <div className="mt-3 space-y-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find the item (name or SKU)" className="w-full rounded-xl border border-line p-3 text-base" />
          {hits.map((h) => (
            <button key={h.variant_id} onClick={async () => { const r = await linkBarcode(h.variant_id, code); if (r.ok) { feedback("ok"); onLinked(h); } else setErr(r.error); }}
              className="flex w-full justify-between rounded-lg border border-line p-2.5 text-left hover:border-ink">
              <span>{h.product_name} <span className="text-muted">{label(h.color, h.size)}</span></span><span className="text-xs font-semibold text-flame">Link</span>
            </button>
          ))}
          {err && <p className="text-flame">{err}</p>}
        </div>
      )}
    </div>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between py-0.5"><span className="text-muted">{k}</span><span>{v}</span></div>;
