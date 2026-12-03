"use client";
import { useState } from "react";
import { X } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { adjustStock, recordCount, setBinLocation } from "../actions";

export function StockRowActions({ variantId, sku, onHand, bin }: { variantId: string; sku: string; onHand: number; bin: string | null }) {
  const [open, setOpen] = useState<null | "adjust" | "count" | "bin">(null);
  return (
    <>
      <div className="flex justify-end gap-2 text-xs">
        <button onClick={() => setOpen("adjust")} className="underline">Adjust</button>
        <button onClick={() => setOpen("count")} className="underline">Count</button>
        <button onClick={() => setOpen("bin")} className="underline">Shelf</button>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" onClick={() => setOpen(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 text-left" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <p className="font-display text-lg font-bold">{open === "adjust" ? "Stock movement" : open === "count" ? "Record a count" : "Shelf location"}</p>
              <button onClick={() => setOpen(null)} aria-label="Close"><X className="size-5" /></button>
            </div>
            <p className="mb-4 font-mono text-xs text-muted">{sku} · {onHand} on hand</p>
            {open === "adjust" && (
              <ActionForm action={adjustStock} className="space-y-3">
                <input type="hidden" name="variant_id" value={variantId} />
                <div><label className="label">Type</label>
                  <select name="type" className="input">
                    <option value="receipt">Opening stock / receipt without PO (+)</option>
                    <option value="return">Customer return (+)</option>
                    <option value="damage">Damaged / defective write-off (−)</option>
                    <option value="adjustment">Correction (+ or −)</option>
                    <option value="production_use">Used for printing (−)</option>
                  </select></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label">Quantity</label><input name="quantity" type="number" required className="input" placeholder="e.g. 10 or -2" /></div>
                  <div><label className="label">Unit cost (GH₵)</label><input name="unit_cost" inputMode="decimal" className="input" placeholder="for receipts" /></div>
                </div>
                <div><label className="label">Reason / note</label><input name="note" className="input" placeholder="Required for corrections & damage" /></div>
                <SubmitButton variant="accent">Record movement</SubmitButton>
              </ActionForm>
            )}
            {open === "count" && (
              <ActionForm action={recordCount} className="space-y-3">
                <input type="hidden" name="variant_id" value={variantId} />
                <div><label className="label">Counted on the shelf</label><input name="counted" type="number" min={0} required className="input" autoFocus /></div>
                <div><label className="label">Note</label><input name="note" className="input" defaultValue="Stock count" /></div>
                <SubmitButton variant="accent">Save count</SubmitButton>
                <p className="text-xs text-muted">The system records the difference as a count correction.</p>
              </ActionForm>
            )}
            {open === "bin" && (
              <ActionForm action={setBinLocation} className="space-y-3">
                <input type="hidden" name="variant_id" value={variantId} />
                <div><label className="label">Shelf / bin code</label><input name="bin" defaultValue={bin ?? ""} className="input uppercase" placeholder="A-03-2" autoFocus /></div>
                <SubmitButton variant="accent">Save</SubmitButton>
              </ActionForm>
            )}
          </div>
        </div>
      )}
    </>
  );
}
