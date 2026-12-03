import Link from "next/link";
import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { cn, formatDate } from "@/lib/utils";

export const metadata = { title: "Activity log" };

const AREA: Record<string, string> = {
  products: "Product", product_variants: "Variant", product_media: "Photo/video", categories: "Category", collections: "Collection",
  suppliers: "Supplier", purchase_orders: "Purchase order", purchase_order_items: "PO line", delivery_zones: "Delivery zone",
  locations: "Location", profiles: "Team access", stock_movements: "Stock", order_events: "Order", orders: "Order note",
};
const VERB: Record<string, string> = { insert: "added", update: "changed", delete: "deleted" };

type SP = Promise<{ actor?: string; area?: string; page?: string }>;

function describe(changes: Record<string, { from: unknown; to: unknown }> | null) {
  if (!changes) return null;
  return Object.entries(changes).slice(0, 4).map(([k, v]) => {
    const show = (x: unknown) => (x == null || x === "" ? "—" : typeof x === "object" ? JSON.stringify(x) : String(x)).slice(0, 40);
    const money = k.endsWith("_pesewas");
    const fmt = (x: unknown) => (money && typeof x === "number" ? `GH₵${(x / 100).toFixed(2)}` : show(x));
    return `${k.replace(/_pesewas$/, "").replace(/_/g, " ")}: ${fmt(v.from)} → ${fmt(v.to)}`;
  }).join(" · ");
}

export default async function ActivityPage({ searchParams }: { searchParams: SP }) {
  const { sb } = await requireStaff({ perm: "team" });
  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const per = 100;
  let q = sb.from("audit_log").select("*", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * per, page * per - 1);
  if (sp.actor) q = q.eq("actor_id", sp.actor);
  if (sp.area) q = q.eq("table_name", sp.area);
  const [{ data, count }, { data: team }] = await Promise.all([
    q, sb.from("profiles").select("id, full_name, email").in("role", ["admin", "staff"]),
  ]);
  const link = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, page: undefined, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/admin/activity?${p}`;
  };

  return (
    <>
      <PageHeader title="Activity log" description="Every change made by your team, with who made it and when. Entries cannot be edited or deleted." />
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href={link({ actor: undefined })} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", !sp.actor ? "bg-ink text-white" : "bg-white")}>Everyone</Link>
        {(team ?? []).map((t) => (
          <Link key={t.id} href={link({ actor: t.id })} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", sp.actor === t.id ? "bg-ink text-white" : "bg-white")}>
            {t.full_name || t.email}</Link>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="p-3">When</th><th className="p-3">Who</th><th className="p-3">What</th><th className="p-3">Details</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(data ?? []).map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap p-3 text-xs text-muted">{formatDate(e.created_at, true)}</td>
                <td className="p-3">{e.actor_name ?? <span className="text-muted">System</span>}</td>
                <td className="p-3">
                  <Link href={link({ area: e.table_name })} className="badge bg-paper hover:bg-line">{AREA[e.table_name] ?? e.table_name}</Link>{" "}
                  <span className="text-muted">{e.table_name === "stock_movements" || e.table_name === "order_events" ? "" : VERB[e.action]}</span>{" "}
                  <span className="font-medium">{e.label}</span>
                </td>
                <td className="p-3 text-xs text-muted">{describe(e.changes)}</td>
              </tr>
            ))}
            {!data?.length && <tr><td colSpan={4} className="p-10 text-center text-muted">No activity yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {(count ?? 0) > per && (
        <div className="mt-4 flex justify-between text-sm">
          {page > 1 ? <Link className="underline" href={link({ page: String(page - 1) })}>← Newer</Link> : <span />}
          {page * per < (count ?? 0) && <Link className="underline" href={link({ page: String(page + 1) })}>Older →</Link>}
        </div>
      )}
    </>
  );
}
