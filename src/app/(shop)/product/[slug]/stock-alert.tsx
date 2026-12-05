"use client";
import { useEffect, useState, useTransition } from "react";
import { BellRing, Check, Loader2 } from "lucide-react";
import { requestStockAlert } from "./stock-alert-action";

/** "Notify me" for a sold-out size. */
export function StockAlert({ variantId, label }: { variantId: string; label: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "done" | string>("idle");
  const [busy, start] = useTransition();
  useEffect(() => { setState("idle"); try { setEmail(localStorage.getItem("kotare.wishlist.email") ?? ""); } catch { /* ignore */ } }, [variantId]);
  if (state === "done") return <p className="mt-4 flex items-center gap-2 rounded-xl bg-paper p-4 text-sm font-medium" role="status"><Check className="size-4 text-flame" />We&apos;ll email you as soon as {label} is back.</p>;
  return (
    <form className="mt-4 rounded-xl border border-line p-4"
      onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await requestStockAlert(variantId, email); setState(r.ok ? "done" : r.error ?? "Something went wrong."); }); }}>
      <p className="flex items-center gap-2 text-sm font-semibold"><BellRing className="size-4 text-flame" aria-hidden />Sold out in {label}. Get an email when it&apos;s back.</p>
      <div className="mt-3 flex gap-2">
        <label htmlFor={`sa-${variantId}`} className="sr-only">Email</label>
        <input id={`sa-${variantId}`} type="email" required placeholder="Your email" className="input flex-1" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn-primary" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Notify me</button>
      </div>
      {state !== "idle" && <p className="mt-2 text-sm text-danger" role="alert">{state}</p>}
    </form>
  );
}
