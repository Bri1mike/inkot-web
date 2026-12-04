"use client";
import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { CameraScanner, feedback } from "@/components/scan/camera-scanner";
import { lookupCode, setScanStatus } from "../actions";
import { Toast, useToast } from "../toast";

type Row = { number: string; name: string; ok: boolean; msg: string };

export function DispatchScreen({ waiting }: { waiting: number }) {
  const [courier, setCourier] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const { toast, show } = useToast();
  useEffect(() => { try { setCourier(localStorage.getItem("inkot-courier") ?? ""); } catch {} }, []);

  async function onScan(code: string) {
    setBusy(true);
    try {
      const r = await lookupCode(code);
      if (!r.ok) { feedback("error"); return show(r.error, "error"); }
      if (r.data.type !== "order") { feedback("error"); return show("That's not a parcel sticker", "error"); }
      const o = r.data;
      if (rows.some((x) => x.number === o.order_number && x.ok)) { feedback("error"); return show(`${o.order_number} already scanned`, "error"); }
      if (o.delivery_method !== "delivery") {
        feedback("error"); setRows((p) => [{ number: o.order_number, name: o.full_name, ok: false, msg: "Pickup order — mark it collected at the pickup point" }, ...p]); return;
      }
      if (o.status === "shipped") { feedback("error"); return show(`${o.order_number} is already dispatched`, "error"); }
      const s = await setScanStatus(o.order_id, "shipped", courier || undefined);
      if (!s.ok) { feedback("error"); setRows((p) => [{ number: o.order_number, name: o.full_name, ok: false, msg: s.error }, ...p]); return; }
      feedback("ok");
      setRows((p) => [{ number: o.order_number, name: o.full_name, ok: true, msg: courier ? `With ${courier}` : "Dispatched" }, ...p]);
    } finally { setBusy(false); }
  }

  const sent = rows.filter((r) => r.ok).length;
  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <Toast toast={toast} />
      <label className="block rounded-2xl border border-line bg-white p-4 text-sm">
        <span className="mb-1 block font-bold">Courier / rider</span>
        <input value={courier} onChange={(e) => { setCourier(e.target.value); try { localStorage.setItem("inkot-courier", e.target.value); } catch {} }}
          placeholder="e.g. Handova, Kwame (rider)" className="w-full rounded-xl border border-line p-3 text-base" />
      </label>
      <CameraScanner onScan={onScan} paused={busy} compact hint="Scan each parcel as it leaves" />
      <p className="text-sm text-muted">{sent} dispatched now · {Math.max(waiting - sent, 0)} packed parcels still waiting</p>
      {rows.length > 0 && (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
          {rows.map((r, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-3 text-sm">
              {r.ok ? <Check className="size-5 text-olive" /> : <X className="size-5 text-flame" />}
              <span className="flex-1"><span className="font-semibold">{r.number}</span> · {r.name}<span className={`block text-xs ${r.ok ? "text-muted" : "text-flame"}`}>{r.msg}</span></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
