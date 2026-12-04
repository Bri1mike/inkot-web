"use client";
import { useEffect, useState, useTransition } from "react";
import { Check, ChevronRight, Loader2, Minus, Printer } from "lucide-react";
import { CameraScanner, feedback } from "@/components/scan/camera-scanner";
import { listOpenPOs, lookupCode, receiveItems, type OpenPO } from "../actions";
import { Toast, useToast } from "../toast";

type Info = Record<string, { name: string; label: string }>;

export function ReceiveScreen() {
  const [pos, setPos] = useState<OpenPO[] | null>(null);
  const [po, setPo] = useState<OpenPO | null>(null);
  const [scanned, setScanned] = useState<Record<string, number>>({}); // po item id → units
  const [info, setInfo] = useState<Info>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { toast, show } = useToast();

  useEffect(() => { listOpenPOs().then((r) => (r.ok ? setPos(r.data) : setError(r.error))); }, []);

  async function onScan(code: string) {
    if (!po) return;
    setBusy(true);
    const r = await lookupCode(code);
    setBusy(false);
    if (!r.ok) { feedback("error"); return show(r.error, "error"); }
    if (r.data.type !== "variant") { feedback("error"); return show("Unknown item — link supplier barcodes from New sale or print KOTARE stickers", "error"); }
    const d = r.data;
    const line = po.purchase_order_items.find((l) => l.variant_id === d.variant_id);
    if (!line) { feedback("error"); return show(`${d.product_name} ${d.size ?? ""} is not on ${po.po_number}`, "error"); }
    const open = line.qty_ordered - line.qty_received;
    const cur = scanned[line.id] ?? 0;
    if (cur >= open) { feedback("error"); return show(`All ${open} ordered ${d.product_name} ${d.size ?? ""} already received`, "error"); }
    setInfo((p) => ({ ...p, [line.id]: { name: d.product_name, label: [d.color, d.size].filter(Boolean).join(" / ") } }));
    setScanned({ ...scanned, [line.id]: cur + 1 });
    feedback("ok"); show(`+1 ${d.product_name} ${d.size ?? ""} (${cur + 1}/${open})`, "ok");
  }

  const units = Object.values(scanned).reduce((s, n) => s + n, 0);

  if (!po) {
    return (
      <div className="mx-auto max-w-md space-y-3 p-4">
        <p className="text-sm text-muted">Choose the purchase order you are unpacking.</p>
        {error && <p className="text-sm text-flame">{error}</p>}
        {pos === null ? <p className="text-sm text-muted">Loading…</p> : pos.length === 0 ? <p className="rounded-2xl border border-line bg-white p-4 text-sm text-muted">No purchase orders are waiting to be received.</p> : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
            {pos.map((p) => {
              const open = p.purchase_order_items.reduce((s, l) => s + l.qty_ordered - l.qty_received, 0);
              return <li key={p.id}><button onClick={() => { setPo(p); setScanned({}); setDone(null); }} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm">
                <span><b>{p.po_number}</b> · {p.suppliers?.name}<span className="block text-xs text-muted">{open} units still to receive · {p.status.replace("_", " ")}</span></span><ChevronRight className="size-4" /></button></li>;
            })}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <Toast toast={toast} />
      <div className="flex items-center justify-between text-sm"><span><b>{po.po_number}</b> · {po.suppliers?.name}</span><button onClick={() => setPo(null)} className="text-muted underline">Change</button></div>
      {done === null ? (
        <>
          <CameraScanner onScan={onScan} paused={busy || pending} compact hint="Scan each item as you unpack it" />
          <div className="rounded-2xl border border-line bg-white">
            {units === 0 ? <p className="p-4 text-sm text-muted">Scanned items appear here. Nothing is added to stock until you confirm.</p> : (
              <ul className="divide-y divide-line">
                {Object.entries(scanned).filter(([, n]) => n > 0).map(([id, n]) => {
                  const l = po.purchase_order_items.find((x) => x.id === id)!;
                  return <li key={id} className="flex items-center gap-3 px-4 py-3 text-sm">
                    <span className="flex-1"><b>{info[id]?.name}</b> <span className="text-muted">{info[id]?.label}</span></span>
                    <span className="font-bold">{n}<span className="font-normal text-muted">/{l.qty_ordered - l.qty_received}</span></span>
                    <button aria-label="Less" onClick={() => setScanned({ ...scanned, [id]: n - 1 })} className="rounded-full border border-line p-1"><Minus className="size-3.5" /></button>
                  </li>;
                })}
              </ul>
            )}
          </div>
          {error && <p className="text-sm text-flame">{error}</p>}
          <button disabled={!units || pending} onClick={() => start(async () => {
            setError(null);
            const r = await receiveItems(Object.entries(scanned).map(([itemId, quantity]) => ({ itemId, quantity })));
            if (!r.ok) { feedback("error"); setError(r.error); return; }
            feedback("done"); setDone(r.data);
          })} className="btn-accent w-full py-4 text-base disabled:opacity-40">
            {pending && <Loader2 className="size-4 animate-spin" />}Add {units} unit{units === 1 ? "" : "s"} to stock
          </button>
        </>
      ) : (
        <div className="space-y-3 rounded-2xl border border-line bg-white p-4 text-center">
          <p className="flex items-center justify-center gap-2 font-bold text-olive"><Check className="size-5" />{done} units added to stock</p>
          <a href={`/admin/labels?po=${po.id}`} target="_blank" className="btn-outline w-full"><Printer className="size-4" />Print stickers for this delivery</a>
          <button onClick={() => { setPo(null); setPos(null); listOpenPOs().then((r) => r.ok && setPos(r.data)); }} className="btn-primary w-full">Done</button>
        </div>
      )}
    </div>
  );
}
