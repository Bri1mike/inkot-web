"use client";
import { useTransition } from "react";
import { Check, Loader2, RotateCcw } from "lucide-react";
import { setMessageStatus } from "./actions";

export function StatusButton({ id, status }: { id: string; status: "new" | "handled" }) {
  const [pending, start] = useTransition();
  const next = status === "new" ? "handled" : "new";
  return (
    <button className="btn-outline btn-sm" disabled={pending} onClick={() => start(async () => { await setMessageStatus(id, next); })}>
      {pending ? <Loader2 className="size-4 animate-spin" /> : status === "new" ? <Check className="size-4" /> : <RotateCcw className="size-4" />}
      {status === "new" ? "Mark as handled" : "Mark as new"}
    </button>
  );
}
