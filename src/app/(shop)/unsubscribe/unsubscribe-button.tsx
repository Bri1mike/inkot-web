"use client";
import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { confirmUnsubscribe } from "./actions";

export function UnsubscribeButton({ email, token }: { email: string; token: string }) {
  const [state, setState] = useState<"idle" | "done" | string>("idle");
  const [pending, start] = useTransition();
  if (state === "done") return <p className="font-semibold" role="status">Done. You won&apos;t receive promotional emails from us anymore. Order updates will still reach you.</p>;
  return (
    <div className="space-y-3">
      <button className="btn-primary" disabled={pending} onClick={() => start(async () => { const r = await confirmUnsubscribe(email, token); setState(r.ok ? "done" : r.error ?? "Something went wrong."); })}>
        {pending && <Loader2 className="size-4 animate-spin" />}Unsubscribe
      </button>
      {state !== "idle" && <p className="text-sm text-danger" role="alert">{state}</p>}
    </div>
  );
}
