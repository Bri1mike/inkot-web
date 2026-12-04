import Link from "next/link";
import { AlertTriangle, Boxes, Coins, PackageCheck, TrendingUp } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { ScannerCard } from "@/components/admin/scanner-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { formatGHS } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import type { Order, VariantStock } from "@/lib/types";

export const metadata = { title: { absolute: "Dashboard · KOTARE Admin" } };

interface Stats {
  can_see_financials: boolean;
  revenue_pesewas: number; orders_paid: number; gross_profit_pesewas: number; units_sold: number;
  to_fulfil: number; needs_attention: number; cod_outstanding: number; cod_outstanding_pesewas: number | null; low_stock: number; stock_units: number; stock_value_pesewas: number;
  daily: { day: string; revenue_pesewas: number; orders: number }[];
  top_products: { name: string; units: number; revenue_pesewas: number }[] | null;
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const { sb, can } = await requireStaff();
  const [{ data: statsRaw, error }, { data: recent }, { data: low }] = await Promise.all([
    sb.rpc("admin_dashboard_stats", { p_days: 30 }),
    can("orders") ? sb.from("orders").select("*").neq("status", "expired").order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: null }),
    sb.from("variant_stock").select("*").eq("is_low_stock", true).eq("is_active", true).eq("product_status", "active").order("available").limit(8),
  ]);
  if (error) return <p className="text-red-600">Could not load stats: {error.message}</p>;
  const s = statsRaw as Stats;
  const maxDay = Math.max(1, ...s.daily.map((d) => d.revenue_pesewas));
  const margin = s.revenue_pesewas ? Math.round((s.gross_profit_pesewas / s.revenue_pesewas) * 100) : 0;

  const fin = s.can_see_financials;
  const kpis = [
    fin ? { label: "Revenue (30 days)", value: formatGHS(s.revenue_pesewas), sub: `${s.orders_paid} paid orders · excl. delivery`, icon: TrendingUp }
        : { label: "Paid orders (30 days)", value: String(s.orders_paid), sub: `${s.units_sold} items sold`, icon: TrendingUp },
    fin ? { label: "Gross profit", value: formatGHS(s.gross_profit_pesewas), sub: `${margin}% margin on landed cost`, icon: Coins }
        : { label: "Low stock items", value: String(s.low_stock), sub: "At or below reorder point", icon: Coins, href: "/admin/inventory?filter=low" },
    { label: "To fulfil", value: String(s.to_fulfil), sub: s.needs_attention ? `${s.needs_attention} need attention` : "Paid, not yet shipped", icon: PackageCheck, href: "/admin/orders?status=to_fulfil" },
    { label: "Stock on hand", value: s.stock_units.toLocaleString(), sub: fin ? `Valued at ${formatGHS(s.stock_value_pesewas)}` : "Units across all SKUs", icon: Boxes, href: "/admin/inventory" },
  ];

  return (
    <>
      <PageHeader title="Dashboard" description="Last 30 days at a glance." />
      {(can("scanner") || can("sales")) && <ScannerCard canSell={can("sales")} />}
      {denied && <p className="mb-6 rounded-xl border border-line bg-white p-4 text-sm">You don&apos;t have access to that section. Ask an admin if you need it.</p>}
      {s.cod_outstanding > 0 && (
        <Link href="/admin/orders?status=all" className="mb-4 flex items-center gap-3 rounded-xl border border-line bg-white p-4 text-sm">
          <Coins className="size-5 text-flame" /> {s.cod_outstanding} cash-on-delivery order{s.cod_outstanding > 1 ? "s" : ""} still to collect{s.cod_outstanding_pesewas != null && <> · <b>{formatGHS(s.cod_outstanding_pesewas)}</b></>}
        </Link>
      )}
      {s.needs_attention > 0 && (
        <Link href="/admin/orders?attention=1" className="mb-6 flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="size-5" /> {s.needs_attention} order{s.needs_attention > 1 ? "s" : ""} need attention (payment mismatch or stock shortfall). Review now →
        </Link>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ label, value, sub, icon: Icon, href }) => {
          const body = (
            <div className="card h-full p-5">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted">{label}<Icon className="size-4" /></div>
              <p className="mt-3 font-display text-3xl font-extrabold">{value}</p>
              <p className="mt-1 text-xs text-muted">{sub}</p>
            </div>
          );
          return href ? <Link key={label} href={href} className="hover:[&>div]:border-ink">{body}</Link> : <div key={label}>{body}</div>;
        })}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
        {fin && <div className="card p-5">
          <p className="mb-4 text-sm font-semibold">Revenue — last 14 days</p>
          <div className="flex h-48 items-end gap-1.5">
            {s.daily.map((d) => (
              <div key={d.day} className="group flex h-full flex-1 flex-col items-center gap-1">
                <div className="relative w-full flex-1">
                  <div className="absolute bottom-0 w-full rounded-t bg-flame/80 transition group-hover:bg-flame"
                    style={{ height: `${(d.revenue_pesewas / maxDay) * 100}%`, minHeight: d.revenue_pesewas ? 4 : 1 }} />
                  <div className="pointer-events-none absolute -top-8 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-ink px-2 py-1 text-[10px] text-white group-hover:block">
                    {formatGHS(d.revenue_pesewas)} · {d.orders} orders
                  </div>
                </div>
                <span className="text-[10px] text-muted">{new Date(d.day).getDate()}</span>
              </div>
            ))}
          </div>
        </div>}
        <div className="card p-5">
          <p className="mb-4 text-sm font-semibold">Best sellers (30 days)</p>
          {s.top_products?.length ? (
            <ol className="space-y-3 text-sm">
              {s.top_products.map((p, i) => (
                <li key={p.name} className="flex justify-between gap-2"><span><span className="text-muted">{i + 1}.</span> {p.name}</span><span className="text-muted">{p.units} sold</span></li>
              ))}
            </ol>
          ) : <p className="text-sm text-muted">No sales yet.</p>}
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        {can("orders") && <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line p-4"><p className="text-sm font-semibold">Recent orders</p><Link href="/admin/orders" className="text-xs underline">All orders</Link></div>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-line">
              {((recent ?? []) as Order[]).map((o) => (
                <tr key={o.id} className="hover:bg-paper">
                  <td className="p-3"><Link href={`/admin/orders/${o.id}`} className="font-semibold hover:underline">{o.order_number}</Link><p className="text-xs text-muted">{o.full_name}</p></td>
                  <td className="p-3"><StatusBadge status={o.status} /></td>
                  <td className="p-3 text-right">{formatGHS(o.total_pesewas)}<p className="text-xs text-muted">{formatDate(o.created_at)}</p></td>
                </tr>
              ))}
              {!recent?.length && <tr><td className="p-6 text-center text-muted">No orders yet.</td></tr>}
            </tbody>
          </table>
        </div>}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line p-4"><p className="text-sm font-semibold">Low stock — reorder soon ({s.low_stock})</p><Link href="/admin/inventory?filter=low" className="text-xs underline">View all</Link></div>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-line">
              {((low ?? []) as VariantStock[]).map((v) => (
                <tr key={v.variant_id}>
                  <td className="p-3"><p className="font-medium">{v.product_name}</p><p className="font-mono text-xs text-muted">{v.sku}</p></td>
                  <td className="p-3 text-right"><span className={v.available <= 0 ? "font-bold text-red-600" : "font-bold text-amber-600"}>{v.available}</span><p className="text-xs text-muted">reorder at {v.reorder_point}</p></td>
                </tr>
              ))}
              {!low?.length && <tr><td className="p-6 text-center text-muted">All stock levels healthy.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
