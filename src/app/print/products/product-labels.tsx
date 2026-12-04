"use client";
import { useState } from "react";
import { formatGHS } from "@/lib/money";
import { Barcode, PrintBar } from "../barcode";

export interface LabelItem { id: string; qty: number; code: string; sku: string; name: string; color: string | null; size: string | null; price: number }

const SIZES: Record<string, { label: string; page: string; w: string; h: string; cols?: number; sheet?: boolean; gap?: string; pad?: string }> = {
  "40x30": { label: "Thermal 40 × 30 mm", page: "40mm 30mm", w: "40mm", h: "30mm" },
  "50x30": { label: "Thermal 50 × 30 mm", page: "50mm 30mm", w: "50mm", h: "30mm" },
  "50x25": { label: "Thermal 50 × 25 mm", page: "50mm 25mm", w: "50mm", h: "25mm" },
  "a4-24": { label: "A4 sheet · 24 labels (70 × 37 mm)", page: "A4", w: "70mm", h: "37mm", cols: 3, sheet: true, pad: "0mm" },
  "a4-40": { label: "A4 sheet · 40 labels (52.5 × 29.7 mm)", page: "A4", w: "52.5mm", h: "29.7mm", cols: 4, sheet: true, pad: "0mm" },
};

export function ProductLabels({ items, brand, initialSize, showPrice: initialPrice }: { items: LabelItem[]; brand: string; initialSize: string; showPrice: boolean }) {
  const [size, setSize] = useState(SIZES[initialSize] ? initialSize : "40x30");
  const [showPrice, setShowPrice] = useState(initialPrice);
  const s = SIZES[size];
  const labels = items.flatMap((it) => Array.from({ length: it.qty }, (_, i) => ({ ...it, key: `${it.id}-${i}` })));
  const small = parseFloat(s.h) < 28;

  return (
    <>
      <style>{`@page { size: ${s.page}; margin: 0; } @media print { html, body { background: #fff !important; } }`}</style>
      <PrintBar>
        <p className="text-sm font-semibold">{labels.length} sticker{labels.length === 1 ? "" : "s"}</p>
        <select value={size} onChange={(e) => setSize(e.target.value)} className="rounded-lg border border-line px-2 py-1.5 text-sm">
          {Object.entries(SIZES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} />Show price</label>
        <p className="text-xs text-muted">In the print dialog choose the label printer, paper size {s.sheet ? "A4" : s.label.replace("Thermal ", "")}, margins none, scale 100%.</p>
      </PrintBar>
      {labels.length === 0 && <p className="p-8 text-center text-muted print:hidden">Nothing selected. Choose items on the Labels page.</p>}
      <div className={s.sheet ? "mx-auto my-4 bg-white print:m-0" : "flex flex-wrap gap-3 p-4 print:block print:p-0"}
        style={s.sheet ? { width: "210mm", display: "grid", gridTemplateColumns: `repeat(${s.cols}, ${s.w})`, justifyContent: "center", paddingTop: size === "a4-24" ? "4.5mm" : "0" } : undefined}>
        {labels.map((l) => (
          <div key={l.key} className="flex flex-col justify-between overflow-hidden bg-white text-black print:break-after-page"
            style={{ width: s.w, height: s.h, padding: small ? "1.2mm 2mm" : "2mm 2.5mm", breakAfter: s.sheet ? "auto" : "page", outline: "1px dashed #ddd", outlineOffset: "-1px", fontFamily: "Inter Variable, Arial, sans-serif" }}>
            <div className="flex items-start justify-between gap-1 leading-none">
              <span className="truncate font-bold" style={{ fontSize: small ? "6.5pt" : "7.5pt" }}>{l.name}</span>
              <span className="shrink-0 font-black" style={{ fontSize: "6pt" }}>{brand}</span>
            </div>
            <div className="flex items-end justify-between leading-none">
              <span className="font-black" style={{ fontSize: small ? "10pt" : "12pt" }}>{[l.size, l.color].filter(Boolean).join(" · ")}</span>
              {showPrice && <span className="font-bold" style={{ fontSize: small ? "8pt" : "9pt" }}>{formatGHS(l.price)}</span>}
            </div>
            <div className="flex flex-col items-center">
              <Barcode value={l.code} height={small ? 22 : 30} width={l.code.length > 16 ? 1 : 1.3} className="max-w-full" />
              <span className="font-mono" style={{ fontSize: "5.5pt", letterSpacing: "0.04em" }}>{l.code}</span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
