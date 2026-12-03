import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { formatGHS } from "@/lib/money";
import { cn, formatDate } from "@/lib/utils";
import type { Order } from "@/lib/types";

export const metadata = { title: "Orders" };

const TABS = [
  { key: "to_fulfil", label: "To fulfil", statuses: ["paid", "confirmed", "processing", "packed"] },
  { key: "shipped", label: "Shipped", statuses: ["shipped"] },
  { key: "delivered", label: "Delivered", statuses: ["delivered"] },
  { key: "pending", label: "Awaiting payment", statuses: ["pending_payment"] },
  { key: "closed", label: "Cancelled / refunded", statuses: ["cancelled", "refunded", "expired"] },
  { key: "all", label: "All", statuses: [] },
];

type SP = Promise<{ status?: string; q?: string; attention?: string; page?: string }>;

export default async function OrdersPage({ searchParams }: { searchParams: SP }) {
  const { sb } = await requireStaff({ perm: "orders" });
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.status) ?? TABS[0];
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const perPage = 50;

  let q = sb.from("orders").select("*", { count: "exact" }).order("created_at", { ascending: false })
    .range((page - 1) * perPage, page * perPage - 1);
  if (sp.attention) q = q.eq("needs_attention", true).not("status", "in", "(cancelled,refunded,expired)");
  else if (tab.statuses.length) q = q.in("status", tab.statuses);
  if (sp.q) {
    const term = sp.q.replace(/[%,()]/g, " ").trim();
    q = q.or(`order_number.ilike.%${term}%,full_name.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%`);
  }
  const { data, count } = await q;
  const orders = (data ?? []) as Order[];

  return (
    <>
      <PageHeader title="Orders" description="Paid orders move through Processing → Packed → Shipped → Delivered." />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {TABS.map((t) => (
            <Link key={t.key} href={`/admin/orders?status=${t.key}`}
              className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", !sp.attention && tab.key === t.key ? "bg-ink text-white" : "bg-white text-ink/70 hover:text-ink")}>{t.label}</Link>
          ))}
          <Link href="/admin/orders?attention=1" className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", sp.attention ? "bg-amber-500 text-white" : "bg-white text-amber-700")}>Needs attention</Link>
        </div>
        <form className="w-full sm:w-72"><input name="q" defaultValue={sp.q} placeholder="Search number, name, phone…" className="input py-2" />
          <input type="hidden" name="status" value={tab.key} /></form>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="p-3">Order</th><th className="p-3">Customer</th><th className="p-3">Destination</th><th className="p-3">Status</th><th className="p-3 text-right">Total</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-paper">
                <td className="p-3">
                  <Link href={`/admin/orders/${o.id}`} className="flex items-center gap-1.5 font-semibold hover:underline">
                    {o.needs_attention && <AlertTriangle className="size-3.5 text-amber-500" />}{o.order_number}
                  </Link>
                  <p className="text-xs text-muted">{formatDate(o.created_at, true)}</p>
                </td>
                <td className="p-3">{o.full_name}<p className="text-xs text-muted">{o.phone}</p></td>
                <td className="p-3">{o.delivery_method === "pickup" ? <span className="badge bg-paper">Pickup</span> : <>{o.city}<p className="text-xs text-muted">{o.region}</p></>}</td>
                <td className="p-3"><StatusBadge status={o.status} /></td>
                <td className="p-3 text-right font-semibold">{formatGHS(o.total_pesewas)}<p className="text-xs font-normal capitalize text-muted">{o.payment_method === "cod" ? (o.payment_status === "paid" ? "COD · collected" : <span className="font-semibold text-amber-700">COD · to collect</span>) : o.payment_channel?.replace("_", " ") ?? ""}</p></td>
              </tr>
            ))}
            {!orders.length && <tr><td colSpan={5} className="p-10 text-center text-muted">No orders here.</td></tr>}
          </tbody>
        </table>
      </div>
      {(count ?? 0) > perPage && (
        <div className="mt-4 flex justify-between text-sm">
          {page > 1 ? <Link href={`/admin/orders?status=${tab.key}&page=${page - 1}`} className="underline">← Newer</Link> : <span />}
          {page * perPage < (count ?? 0) && <Link href={`/admin/orders?status=${tab.key}&page=${page + 1}`} className="underline">Older →</Link>}
        </div>
      )}
    </>
  );
}
