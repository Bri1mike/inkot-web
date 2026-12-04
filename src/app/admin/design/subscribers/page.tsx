import type { Metadata } from "next";
import { Download } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { formatDate } from "@/lib/utils";
import { RemoveSubscriber } from "./remove";

export const metadata: Metadata = { title: "Subscribers" };
export const dynamic = "force-dynamic";

export default async function SubscribersPage() {
  const { sb } = await requireStaff({ perm: "design" });
  const { data, count } = await sb.from("newsletter_subscribers").select("id, email, phone, source, created_at", { count: "exact" }).order("created_at", { ascending: false }).limit(500);
  const rows = data ?? [];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">People who joined through a <b>Newsletter signup</b> section. {count ?? 0} in total.</p>
        {rows.length > 0 && <a href="/admin/design/subscribers/export" className="btn-outline btn-sm"><Download className="size-4" />Download CSV</a>}
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-paper/60 text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="px-4 py-3">Email / WhatsApp</th><th className="hidden px-4 py-3 sm:table-cell">Joined</th><th className="px-4 py-3" /></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 && <tr><td colSpan={3} className="px-4 py-10 text-center text-muted">No sign-ups yet. Add a Newsletter signup section to a page to start collecting them.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3">{r.email ?? <a href={`https://wa.me/233${(r.phone ?? "").slice(1)}`} target="_blank" rel="noreferrer" className="underline">{r.phone}</a>}</td>
                <td className="hidden px-4 py-3 text-muted sm:table-cell">{formatDate(r.created_at, true)}</td>
                <td className="px-4 py-3 text-right"><RemoveSubscriber id={r.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
