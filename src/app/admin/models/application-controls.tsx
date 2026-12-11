"use client";
import { useState, useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { deleteModelApplication, updateModelApplication, type ModelStatus } from "./actions";

const LABELS: Record<ModelStatus, string> = { new: "New", contacted: "Contacted", shortlisted: "Shortlisted", booked: "Booked", declined: "Not this time" };

export function ApplicationControls({ id, status, notes }: { id: string; status: ModelStatus; notes: string | null }) {
  const [s, setS] = useState(status);
  const [n, setN] = useState(notes ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, start] = useTransition();
  const dirty = s !== status || n !== (notes ?? "");
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor={`st-${id}`}>Status</label>
          <select id={`st-${id}`} className="input" value={s} onChange={(e) => setS(e.target.value as ModelStatus)}>
            {(Object.keys(LABELS) as ModelStatus[]).map((k) => <option key={k} value={k}>{LABELS[k]}</option>)}
          </select></div>
        <div className="min-w-56 flex-1"><label className="label" htmlFor={`nt-${id}`}>Team notes</label>
          <input id={`nt-${id}`} className="input" maxLength={2000} value={n} onChange={(e) => setN(e.target.value)} placeholder="e.g. Great for the Osu street shoot" /></div>
        <button className="btn-primary btn-sm" disabled={busy || !dirty}
          onClick={() => start(async () => { const r = await updateModelApplication(id, { status: s, notes: n }); setMsg(r.error ?? "Saved."); })}>
          {busy && <Loader2 className="size-4 animate-spin" />}Save
        </button>
        {confirm ? (
          <span className="flex items-center gap-2 text-sm">
            Delete with photos?
            <button className="btn-sm rounded-full bg-red-600 px-3 py-1.5 font-semibold text-white" disabled={busy}
              onClick={() => start(async () => { const r = await deleteModelApplication(id); if (r.error) setMsg(r.error); })}>Delete</button>
            <button className="btn-outline btn-sm" onClick={() => setConfirm(false)}>Keep</button>
          </span>
        ) : (
          <button className="btn-outline btn-sm" aria-label="Delete application" onClick={() => setConfirm(true)}><Trash2 className="size-4" /></button>
        )}
      </div>
      {msg && <p className="text-xs text-muted" role="status">{msg}</p>}
    </div>
  );
}
