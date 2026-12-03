import { cn } from "@/lib/utils";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/types";

const COLORS: Record<string, string> = {
  pending_payment: "bg-amber-100 text-amber-800",
  confirmed: "bg-teal-100 text-teal-800",
  paid: "bg-orange-100 text-orange-800",
  processing: "bg-blue-100 text-blue-800",
  packed: "bg-indigo-100 text-indigo-800",
  shipped: "bg-violet-100 text-violet-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-zinc-200 text-zinc-700",
  expired: "bg-zinc-100 text-zinc-500",
  refunded: "bg-zinc-200 text-zinc-700",
  draft: "bg-zinc-100 text-zinc-600",
  active: "bg-green-100 text-green-800",
  archived: "bg-zinc-200 text-zinc-600",
  ordered: "bg-blue-100 text-blue-800",
  in_transit: "bg-violet-100 text-violet-800",
  partially_received: "bg-amber-100 text-amber-800",
  received: "bg-green-100 text-green-800",
};

export function StatusBadge({ status }: { status: string }) {
  const label = ORDER_STATUS_LABEL[status as OrderStatus] ?? status.replace(/_/g, " ");
  return <span className={cn("badge capitalize", COLORS[status] ?? "bg-zinc-100")}>{label}</span>;
}
