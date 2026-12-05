"use client";
import { useState, useTransition } from "react";
import { Loader2, Send, UploadCloud } from "lucide-react";
import { sendPendingWelcomes, syncAllToBrevo } from "./actions";

export function EmailTools({ pending, unsynced }: { pending: number; unsynced: number }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const run = (fn: () => Promise<{ message: string }>) => start(async () => setMsg((await fn()).message));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn-outline btn-sm" disabled={busy || pending === 0} onClick={() => run(sendPendingWelcomes)}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Send pending welcome emails ({pending})</button>
      <button className="btn-outline btn-sm" disabled={busy || unsynced === 0} onClick={() => run(syncAllToBrevo)}>
        <UploadCloud className="size-4" />Add to Brevo list ({unsynced})</button>
      {msg && <p className="w-full text-sm" role="status">{msg}</p>}
    </div>
  );
}
