"use client";
import { useState, useTransition } from "react";
import { Loader2, Plus } from "lucide-react";
import { saveCode, saveWelcomeOffer, toggleCode, type CodeInput } from "./actions";

export function WelcomeOfferForm({ initial }: { initial: { enabled: boolean; percent: number; minSubtotal: number; validDays: number } }) {
  const [f, setF] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <form className="grid gap-4 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveWelcomeOffer(f); setMsg(r.error ?? "Saved. New subscribers get this offer."); }); }}>
      <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-4">
        <input type="checkbox" className="size-4 accent-[var(--color-flame)]" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} />
        Give new email subscribers a one-time welcome code
      </label>
      <div><label className="label" htmlFor="w-pct">Percent off</label><input id="w-pct" type="number" min={1} max={90} className="input" value={f.percent} onChange={(e) => setF({ ...f, percent: Number(e.target.value) })} /></div>
      <div><label className="label" htmlFor="w-min">Minimum spend (GH₵)</label><input id="w-min" type="number" min={0} step="1" className="input" value={f.minSubtotal} onChange={(e) => setF({ ...f, minSubtotal: Number(e.target.value) })} /></div>
      <div><label className="label" htmlFor="w-days">Valid for (days)</label><input id="w-days" type="number" min={1} max={365} className="input" value={f.validDays} onChange={(e) => setF({ ...f, validDays: Number(e.target.value) })} /></div>
      <div className="flex items-end"><button className="btn-primary w-full" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Save offer</button></div>
      {msg && <p className="text-sm sm:col-span-4" role="status">{msg}</p>}
      <p className="text-xs text-muted sm:col-span-4">Each code works once, only on the customer&apos;s first order. Changes apply to new subscribers; codes already sent keep their terms.</p>
    </form>
  );
}

const EMPTY: CodeInput = { code: "", description: "", kind: "percent", value: 10, minSubtotal: 0, startsAt: "", endsAt: "", maxUses: "", oncePerCustomer: true, firstOrderOnly: false, isActive: true };

export function NewCodeForm() {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<CodeInput>(EMPTY);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  if (!open) return <button className="btn-primary btn-sm" onClick={() => setOpen(true)}><Plus className="size-4" />New code</button>;
  const set = <K extends keyof CodeInput>(k: K, v: CodeInput[K]) => setF({ ...f, [k]: v });
  return (
    <form className="grid w-full gap-4 rounded-xl border border-line bg-white p-5 sm:grid-cols-3"
      onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveCode(f); if (r.error) setMsg(r.error); else { setF(EMPTY); setOpen(false); setMsg(null); } }); }}>
      <div><label className="label" htmlFor="c-code">Code</label><input id="c-code" required className="input font-mono uppercase" placeholder="XMAS15" value={f.code} onChange={(e) => set("code", e.target.value)} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="c-desc">Note for your team</label><input id="c-desc" className="input" placeholder="December email campaign" value={f.description} onChange={(e) => set("description", e.target.value)} /></div>
      <div><label className="label" htmlFor="c-kind">Type</label>
        <select id="c-kind" className="input" value={f.kind} onChange={(e) => set("kind", e.target.value as CodeInput["kind"])}>
          <option value="percent">Percent off</option><option value="fixed">Amount off (GH₵)</option><option value="free_delivery">Free delivery</option>
        </select></div>
      {f.kind !== "free_delivery" && <div><label className="label" htmlFor="c-val">{f.kind === "percent" ? "Percent" : "Amount (GH₵)"}</label><input id="c-val" type="number" min={1} className="input" value={f.value} onChange={(e) => set("value", Number(e.target.value))} /></div>}
      <div><label className="label" htmlFor="c-min">Minimum spend (GH₵)</label><input id="c-min" type="number" min={0} className="input" value={f.minSubtotal} onChange={(e) => set("minSubtotal", Number(e.target.value))} /></div>
      <div><label className="label" htmlFor="c-start">Starts (optional)</label><input id="c-start" type="datetime-local" className="input" value={f.startsAt} onChange={(e) => set("startsAt", e.target.value)} /></div>
      <div><label className="label" htmlFor="c-end">Ends (optional)</label><input id="c-end" type="datetime-local" className="input" value={f.endsAt} onChange={(e) => set("endsAt", e.target.value)} /></div>
      <div><label className="label" htmlFor="c-max">Total uses allowed</label><input id="c-max" type="number" min={1} className="input" placeholder="Unlimited" value={f.maxUses} onChange={(e) => set("maxUses", e.target.value)} /></div>
      <div className="flex flex-col gap-2 text-sm sm:col-span-3">
        <label className="flex items-center gap-2"><input type="checkbox" className="size-4" checked={f.oncePerCustomer} onChange={(e) => set("oncePerCustomer", e.target.checked)} />One use per customer</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="size-4" checked={f.firstOrderOnly} onChange={(e) => set("firstOrderOnly", e.target.checked)} />First orders only</label>
      </div>
      {msg && <p className="text-sm text-danger sm:col-span-3" role="alert">{msg}</p>}
      <div className="flex gap-2 sm:col-span-3">
        <button className="btn-primary" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Create code</button>
        <button type="button" className="btn-outline" onClick={() => { setOpen(false); setMsg(null); }}>Cancel</button>
      </div>
    </form>
  );
}

export function ToggleCode({ id, active }: { id: string; active: boolean }) {
  const [busy, start] = useTransition();
  return <button className="btn-outline btn-sm" disabled={busy} onClick={() => start(async () => { await toggleCode(id, !active); })}>
    {busy && <Loader2 className="size-4 animate-spin" />}{active ? "Turn off" : "Turn on"}</button>;
}
