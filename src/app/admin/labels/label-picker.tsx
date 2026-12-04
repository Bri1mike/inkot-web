"use client";
import { useMemo, useState } from "react";
import { Printer, Search } from "lucide-react";
import { formatGHS } from "@/lib/money";

export interface PickProduct { id: string; name: string; variants: { id: string; sku: string; barcode: string | null; color: string | null; size: string | null; price: number; onHand: number }[] }

export function LabelPicker({ products, preset, presetLabel }: { products: PickProduct[]; preset: Record<string, number>; presetLabel: string | null }) {
  const [qty, setQty] = useState<Record<string, number>>(preset);
  const [q, setQ] = useState("");
  const [size, setSize] = useState("40x30");
  const [price, setPrice] = useState(true);
  const shown = useMemo(() => products.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()) || p.variants.some((v) => v.sku.toLowerCase().includes(q.toLowerCase()))), [products, q]);
  const total = Object.values(qty).reduce((s, n) => s + (n || 0), 0);
  const set = (id: string, n: number) => setQty((p) => ({ ...p, [id]: Math.max(0, Math.min(500, n || 0)) }));

  function print() {
    const items = Object.entries(qty).filter(([, n]) => n > 0).map(([id, n]) => `${id}:${n}`).join(",");
    window.open(`/print/products?items=${items}&size=${size}&price=${price ? 1 : 0}`, "_blank");
  }

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-3">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products or SKU" className="w-full rounded-lg border border-line py-2 pl-9 pr-3 text-sm" />
        </div>
        <select value={size} onChange={(e) => setSize(e.target.value)} className="rounded-lg border border-line px-2 py-2 text-sm">
          <option value="40x30">Thermal 40 × 30 mm</option><option value="50x30">Thermal 50 × 30 mm</option><option value="50x25">Thermal 50 × 25 mm</option>
          <option value="a4-24">A4 sheet · 24 per page</option><option value="a4-40">A4 sheet · 40 per page</option>
        </select>
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={price} onChange={(e) => setPrice(e.target.checked)} />Price on sticker</label>
        <button onClick={() => setQty(Object.fromEntries(products.flatMap((p) => p.variants.map((v) => [v.id, Math.max(v.onHand, 0)]))))} className="btn-outline btn-sm">One per unit in stock</button>
        {total > 0 && <button onClick={() => setQty({})} className="text-sm text-muted underline">Clear</button>}
        <button disabled={!total} onClick={print} className="btn-primary btn-sm disabled:opacity-40"><Printer className="size-4" />Print {total} sticker{total === 1 ? "" : "s"}</button>
      </div>
      {presetLabel && <p className="text-sm text-olive">{presetLabel}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {shown.map((p) => (
          <section key={p.id} className="rounded-xl border border-line bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-semibold">{p.name}</h2>
              <button onClick={() => p.variants.forEach((v) => set(v.id, v.onHand))} className="text-xs text-muted underline">Fill with stock</button>
            </div>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted"><tr><th className="pb-1">Variant</th><th className="pb-1">Code on sticker</th><th className="pb-1 text-right">Stock</th><th className="pb-1 text-right">Print</th></tr></thead>
              <tbody className="divide-y divide-line">
                {p.variants.map((v) => (
                  <tr key={v.id}>
                    <td className="py-1.5">{[v.color, v.size].filter(Boolean).join(" / ") || "—"}<span className="block text-xs text-muted">{formatGHS(v.price)}</span></td>
                    <td className="py-1.5 font-mono text-xs">{v.barcode || v.sku}{v.barcode && <span className="block font-sans text-[10px] text-muted">supplier barcode</span>}</td>
                    <td className="py-1.5 text-right">{v.onHand}</td>
                    <td className="py-1.5 text-right">
                      <input type="number" min={0} max={500} value={qty[v.id] ?? ""} placeholder="0" onChange={(e) => set(v.id, Number(e.target.value))}
                        className="w-16 rounded-lg border border-line px-2 py-1 text-right" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </div>
  );
}
