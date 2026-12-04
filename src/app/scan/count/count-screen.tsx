"use client";
import { useEffect, useState, useTransition } from "react";
import { Check, Loader2, Minus, Plus } from "lucide-react";
import { CameraScanner, feedback } from "@/components/scan/camera-scanner";
import { cn } from "@/lib/utils";
import { lookupCode, submitCounts } from "../actions";
import { Toast, useToast } from "../toast";

type Line = { variant_id: string; name: string; label: string; sku: string; system: number; counted: number };

export function CountScreen() {
  const [lines, setLines] = useState<Line[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [review, setReview] = useState(false);
  const [note, setNote] = useState("Shelf count");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { toast, show } = useToast();

  useEffect(() => { try { const s = localStorage.getItem("inkot-count"); if (s) setLines(JSON.parse(s)); } catch {} setLoaded(true); }, []);
  useEffect(() => { if (loaded) try { localStorage.setItem("inkot-count", JSON.stringify(lines)); } catch {} }, [lines, loaded]);

  async function onScan(code: string) {
    setBusy(true);
    const r = await lookupCode(code);
    setBusy(false);
    if (!r.ok) { feedback("error"); return show(r.error, "error"); }
    if (r.data.type !== "variant") { feedback("error"); return show("Not a product sticker", "error"); }
    const d = r.data;
    setLines((p) => {
      const i = p.findIndex((x) => x.variant_id === d.variant_id);
      if (i >= 0) return p.map((x, j) => (j === i ? { ...x, counted: x.counted + 1, system: d.on_hand } : x));
      return [{ variant_id: d.variant_id, name: d.product_name, label: [d.color, d.size].filter(Boolean).join(" / "), sku: d.sku, system: d.on_hand, counted: 1 }, ...p];
    });
    feedback("ok"); show(`+1 ${d.product_name} ${d.size ?? ""}`, "ok");
  }

  const units = lines.reduce((s, l) => s + l.counted, 0);
  const diffs = lines.filter((l) => l.counted !== l.system);

  if (done !== null) {
    return (
      <div className="mx-auto max-w-md space-y-3 p-4 text-center">
        <p className="mt-6 flex items-center justify-center gap-2 text-lg font-bold text-olive"><Check className="size-6" />Count saved</p>
        <p className="text-sm text-muted">{done} item{done === 1 ? "" : "s"} corrected in stock. Every correction is in the stock ledger.</p>
        <button onClick={() => { setDone(null); setReview(false); }} className="btn-primary w-full">Count another shelf</button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <Toast toast={toast} />
      {!review ? (
        <>
          <CameraScanner onScan={onScan} paused={busy} compact hint="Scan every item on the shelf, one by one" />
          <p className="text-xs text-muted">Only the items you scan are counted. Stock numbers are hidden until you review, so the count stays honest.</p>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
            {lines.length === 0 && <li className="p-4 text-sm text-muted">Nothing counted yet.</li>}
            {lines.map((l) => (
              <li key={l.variant_id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className="flex-1"><b>{l.name}</b> <span className="text-muted">{l.label}</span></span>
                <button aria-label="Less" onClick={() => setLines((p) => p.flatMap((x) => (x.variant_id === l.variant_id ? (x.counted > 0 ? [{ ...x, counted: x.counted - 1 }] : []) : [x])))} className="rounded-full border border-line p-1"><Minus className="size-3.5" /></button>
                <span className="w-6 text-center font-bold">{l.counted}</span>
                <button aria-label="More" onClick={() => setLines((p) => p.map((x) => (x.variant_id === l.variant_id ? { ...x, counted: x.counted + 1 } : x)))} className="rounded-full border border-line p-1"><Plus className="size-3.5" /></button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            {lines.length > 0 && <button onClick={() => { if (confirm("Clear this count?")) setLines([]); }} className="btn-outline">Clear</button>}
            <button disabled={!lines.length} onClick={() => setReview(true)} className="btn-accent flex-1 py-4 disabled:opacity-40">Review {units} units</button>
          </div>
        </>
      ) : (
        <>
          <div className="rounded-2xl border border-line bg-white">
            <p className="border-b border-line px-4 py-3 text-sm font-bold">{diffs.length ? `${diffs.length} difference${diffs.length === 1 ? "" : "s"} found` : "Everything matches ✓"}</p>
            <ul className="divide-y divide-line">
              {lines.map((l) => (
                <li key={l.variant_id} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <span className="flex-1"><b>{l.name}</b> <span className="text-muted">{l.label}</span></span>
                  <span className="text-right text-xs"><span className="block">Counted <b>{l.counted}</b></span><span className="text-muted">System {l.system}</span></span>
                  <span className={cn("w-12 text-right font-bold", l.counted === l.system ? "text-olive" : "text-flame")}>{l.counted === l.system ? "✓" : `${l.counted - l.system > 0 ? "+" : ""}${l.counted - l.system}`}</span>
                </li>
              ))}
            </ul>
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (e.g. Shelf B)" className="w-full rounded-xl border border-line p-3 text-base" />
          {error && <p className="text-sm text-flame">{error}</p>}
          <div className="flex gap-2">
            <button onClick={() => setReview(false)} className="btn-outline">Keep scanning</button>
            <button disabled={pending} onClick={() => start(async () => {
              setError(null);
              const r = await submitCounts(lines.map((l) => ({ variantId: l.variant_id, counted: l.counted })), note);
              if (!r.ok) { feedback("error"); setError(r.error); return; }
              feedback("done"); setLines([]); setDone(r.data);
            })} className="btn-accent flex-1 py-4">{pending && <Loader2 className="size-4 animate-spin" />}Save count</button>
          </div>
        </>
      )}
    </div>
  );
}
