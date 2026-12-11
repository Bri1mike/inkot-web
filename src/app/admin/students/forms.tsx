"use client";
import { useState, useTransition } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { removeStudentDomain, saveStudentDomain, saveStudentSettings } from "./actions";

export function StudentSettingsForm({ initial }: { initial: { enabled: boolean; percent: number; min: number; maxUses: number; months: number } }) {
  const [f, setF] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const num = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: Number(e.target.value) });
  return (
    <form className="grid gap-4 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveStudentSettings(f); setMsg(r.error ?? "Saved. New student codes get these terms."); }); }}>
      <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-4">
        <input type="checkbox" className="size-4" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} />
        Students can verify and get a discount code
      </label>
      <div><label className="label" htmlFor="s-pct">Percent off</label><input id="s-pct" type="number" min={1} max={50} className="input" value={f.percent} onChange={num("percent")} /></div>
      <div><label className="label" htmlFor="s-uses">Orders per student</label><input id="s-uses" type="number" min={1} max={50} className="input" value={f.maxUses} onChange={num("maxUses")} /></div>
      <div><label className="label" htmlFor="s-months">Code lasts (months)</label><input id="s-months" type="number" min={1} max={24} className="input" value={f.months} onChange={num("months")} /></div>
      <div><label className="label" htmlFor="s-min">Minimum spend (GH₵)</label><input id="s-min" type="number" min={0} className="input" value={f.min} onChange={num("min")} /></div>
      <div className="flex items-center gap-3 sm:col-span-4"><button className="btn-primary" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Save</button>{msg && <p className="text-sm" role="status">{msg}</p>}</div>
      <p className="text-xs text-muted sm:col-span-4">Codes already given out keep their terms. When a student&apos;s code runs out or expires, they can verify again to get a new one.</p>
    </form>
  );
}

export function AddDomainForm() {
  const [f, setF] = useState({ domain: "", institution: "", status: "allowed" as "allowed" | "blocked" });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto]" onSubmit={(e) => {
      e.preventDefault();
      start(async () => { const r = await saveStudentDomain(f); if (r.error) setMsg(r.error); else { setF({ domain: "", institution: "", status: "allowed" }); setMsg(null); } });
    }}>
      <input aria-label="Email ending" required className="input font-mono" placeholder="st.upsa.edu.gh" value={f.domain} onChange={(e) => setF({ ...f, domain: e.target.value })} />
      <input aria-label="School name" required className="input" placeholder="UPSA" value={f.institution} onChange={(e) => setF({ ...f, institution: e.target.value })} />
      <select aria-label="Allow or block" className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as "allowed" | "blocked" })}>
        <option value="allowed">Allow (students)</option><option value="blocked">Block (staff)</option>
      </select>
      <button className="btn-primary" disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}Add</button>
      {msg && <p className="text-sm text-danger sm:col-span-4" role="alert">{msg}</p>}
    </form>
  );
}

export function RemoveDomain({ domain }: { domain: string }) {
  const [busy, start] = useTransition();
  return (
    <button className="btn-outline btn-sm" aria-label={`Remove ${domain}`} disabled={busy} onClick={() => start(async () => { await removeStudentDomain(domain); })}>
      {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
    </button>
  );
}
