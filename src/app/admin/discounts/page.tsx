import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/admin";
import { formatGHS } from "@/lib/money";
import { cn, formatDate } from "@/lib/utils";
import { NewCodeForm, ToggleCode, WelcomeOfferForm } from "./forms";

export const metadata: Metadata = { title: "Discounts" };
export const dynamic = "force-dynamic";

type Code = { id: string; code: string; description: string | null; kind: string; value: number; min_subtotal_pesewas: number; starts_at: string | null; ends_at: string | null; max_uses: number | null; uses: number; once_per_customer: boolean; first_order_only: boolean; is_active: boolean; created_at: string };

function offer(c: Code) {
  const what = c.kind === "percent" ? `${c.value}% off` : c.kind === "fixed" ? `${formatGHS(c.value)} off` : "Free delivery";
  return what + (c.min_subtotal_pesewas ? ` over ${formatGHS(c.min_subtotal_pesewas)}` : "");
}
function status(c: Code) {
  const now = Date.now();
  if (!c.is_active) return ["Off", "bg-paper text-muted"] as const;
  if (c.ends_at && new Date(c.ends_at).getTime() < now) return ["Expired", "bg-paper text-muted"] as const;
  if (c.starts_at && new Date(c.starts_at).getTime() > now) return ["Scheduled", "bg-paper text-ink"] as const;
  if (c.max_uses != null && c.uses >= c.max_uses) return ["Used up", "bg-paper text-muted"] as const;
  return ["Active", "bg-flame/10 text-flame"] as const;
}

export default async function DiscountsPage() {
  const { sb } = await requireStaff({ perm: "settings" });
  const [{ data: settings }, { data: codes }, welcome, redeemed, revenue] = await Promise.all([
    sb.from("store_settings").select("welcome_enabled, welcome_percent, welcome_min_subtotal_pesewas, welcome_valid_days").limit(1).maybeSingle(),
    sb.from("discount_codes").select("*").eq("source", "manual").order("created_at", { ascending: false }),
    sb.from("discount_codes").select("id", { count: "exact", head: true }).eq("source", "welcome"),
    sb.from("discount_codes").select("id", { count: "exact", head: true }).eq("source", "welcome").gt("uses", 0),
    sb.from("discount_redemptions").select("amount_pesewas, order:orders(total_pesewas, payment_status)").eq("status", "active"),
  ]);
  const rows = (codes ?? []) as Code[];
  const reds = (revenue.data ?? []) as unknown as { amount_pesewas: number; order: { total_pesewas: number; payment_status: string } | null }[];
  const paid = reds.filter((r) => r.order?.payment_status === "paid");
  const sales = paid.reduce((a, r) => a + (r.order?.total_pesewas ?? 0), 0);
  const given = paid.reduce((a, r) => a + r.amount_pesewas, 0);
  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold">Discounts</h1>
        <p className="text-sm text-muted">Promo codes customers type at checkout, and the welcome offer for new email subscribers.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        {[["Welcome codes sent", String(welcome.count ?? 0)], ["Welcome codes used", String(redeemed.count ?? 0)],
          ["Paid orders with a code", String(paid.length)], ["Sales from those orders", formatGHS(sales)]].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-line bg-white p-4"><p className="text-xs uppercase tracking-wide text-muted">{l}</p><p className="mt-1 text-xl font-bold">{v}</p></div>
        ))}
      </div>
      {given > 0 && <p className="-mt-5 text-xs text-muted">Discounts given on paid orders: {formatGHS(given)}.</p>}

      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="mb-1 font-display text-lg font-bold">Welcome offer</h2>
        <p className="mb-4 text-sm text-muted">Emailed automatically when someone joins your list. See who got one in <Link className="underline" href="/admin/design/subscribers">Subscribers</Link>.</p>
        <WelcomeOfferForm initial={{ enabled: settings?.welcome_enabled ?? true, percent: settings?.welcome_percent ?? 10,
          minSubtotal: (settings?.welcome_min_subtotal_pesewas ?? 15000) / 100, validDays: settings?.welcome_valid_days ?? 30 }} />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-display text-lg font-bold">Promo codes</h2>
            <p className="text-sm text-muted">Create a code, then put it in a Brevo campaign or on social media. Tip: link to <span className="font-mono">yoursite/?promo=CODE</span> and it&apos;s added at checkout automatically.</p></div>
          <NewCodeForm />
        </div>
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-line bg-paper/60 text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Offer</th><th className="px-4 py-3">Used</th><th className="px-4 py-3">Dates</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-muted">No promo codes yet. Create one for your next campaign.</td></tr>}
              {rows.map((c) => {
                const [label, cls] = status(c);
                return (
                  <tr key={c.id}>
                    <td className="px-4 py-3"><p className="font-mono font-semibold">{c.code}</p>{c.description && <p className="text-xs text-muted">{c.description}</p>}</td>
                    <td className="px-4 py-3">{offer(c)}<p className="text-xs text-muted">{[c.once_per_customer && "once per customer", c.first_order_only && "first orders only"].filter(Boolean).join(" · ")}</p></td>
                    <td className="px-4 py-3">{c.uses}{c.max_uses != null && ` / ${c.max_uses}`}</td>
                    <td className="px-4 py-3 text-xs text-muted">{c.starts_at ? formatDate(c.starts_at) : "Now"} – {c.ends_at ? formatDate(c.ends_at) : "No end"}</td>
                    <td className="px-4 py-3"><span className={cn("badge", cls)}>{label}</span></td>
                    <td className="px-4 py-3 text-right"><ToggleCode id={c.id} active={c.is_active} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
