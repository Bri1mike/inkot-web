"use client";
import { useTransition } from "react";
import { Check, EyeOff, Loader2, X } from "lucide-react";
import { moderateReview } from "./actions";

export function ReviewButtons({ id, status }: { id: string; status: string }) {
  const [busy, start] = useTransition();
  const go = (s: "approved" | "rejected" | "pending") => start(async () => { await moderateReview(id, s); });
  return (
    <div className="flex gap-2">
      {busy && <Loader2 className="size-4 animate-spin self-center" />}
      {status !== "approved" && <button className="btn-primary btn-sm" disabled={busy} onClick={() => go("approved")}><Check className="size-4" />Publish</button>}
      {status === "pending" && <button className="btn-outline btn-sm" disabled={busy} onClick={() => go("rejected")}><X className="size-4" />Reject</button>}
      {status === "approved" && <button className="btn-outline btn-sm" disabled={busy} onClick={() => go("rejected")}><EyeOff className="size-4" />Hide</button>}
    </div>
  );
}
