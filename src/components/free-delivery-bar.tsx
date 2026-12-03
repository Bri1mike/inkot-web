import { Truck } from "lucide-react";
import { formatGHS } from "@/lib/money";

export function FreeDeliveryBar({ subtotal, threshold }: { subtotal: number; threshold: number | null }) {
  if (!threshold) return null;
  const left = threshold - subtotal;
  const pct = Math.min(100, Math.round((subtotal / threshold) * 100));
  return (
    <div className="rounded-xl bg-paper p-3">
      <p className="flex items-center gap-2 text-xs font-medium">
        <Truck className="size-4 text-flame" />
        {left > 0 ? <>Add <b>{formatGHS(left)}</b> more for <b>free delivery</b></> : <>You&apos;ve unlocked <b>free delivery</b> 🎉</>}
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-flame transition-all" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}
