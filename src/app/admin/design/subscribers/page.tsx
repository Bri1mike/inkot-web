import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Download, Mail, XCircle } from "lucide-react";
import { emailConfigured } from "@/lib/brevo";
import { EmailTools } from "./email-tools";
import { requireStaff } from "@/lib/admin";
import { formatDate } from "@/lib/utils";
import { RemoveSubscriber } from "./remove";

export const metadata: Metadata = { title: "Subscribers" };
export const dynamic = "force-dynamic";

export default async function SubscribersPage() {
  const { sb } = await requireStaff({ perm: "design" });
  const [{ data, count }, pendingQ, unsyncedQ, outboxQ] = await Promise.all([
    sb.from("newsletter_subscribers").select("id, email, phone, source, created_at, welcome_sent_at, email_synced_at, unsubscribed_at, code:discount_codes(code, uses, ends_at)", { count: "exact" }).order("created_at", { ascending: false }).limit(500),
    sb.from("newsletter_subscribers").select("id", { count: "exact", head: true }).not("email", "is", null).is("welcome_sent_at", null).is("unsubscribed_at", null),
    sb.from("newsletter_subscribers").select("id", { count: "exact", head: true }).not("email", "is", null).is("email_synced_at", null).is("unsubscribed_at", null),
    sb.from("email_outbox").select("id, kind, to_email, status, last_error, created_at, sent_at").order("created_at", { ascending: false }).limit(25),
  ]);
  const KIND: Record<string, string> = { order_confirmed: "Order confirmed", order_ready_pickup: "Ready to collect", order_shipped: "Shipped", order_delivered: "Delivered",
    order_cancelled: "Cancelled", order_refunded: "Refunded", abandoned_bag: "Bag reminder", back_in_stock: "Back in stock", wishlist_sale: "Wishlist sale",
    review_request: "Review request", referral_code: "Share code", referral_reward: "Referral reward", welcome: "Welcome (retry)" };
  type Row = { id: string; email: string | null; phone: string | null; created_at: string; welcome_sent_at: string | null; email_synced_at: string | null; unsubscribed_at: string | null; code: { code: string; uses: number; ends_at: string | null } | null };
  const rows = (data ?? []) as unknown as Row[];
  const connected = emailConfigured() && Boolean(process.env.BREVO_LIST_ID);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-line bg-white p-4">
        <div className="flex gap-3">
          <span className={connected ? "text-flame" : "text-muted"}>{connected ? <CheckCircle2 className="size-5" /> : <XCircle className="size-5" />}</span>
          <div>
            <p className="font-semibold">{connected ? "Email connected (Brevo)" : "Email not connected yet"}</p>
            <p className="text-sm text-muted">{connected
              ? <>New email subscribers get their welcome code automatically and join your Brevo list. Send promotions from Brevo → Campaigns. Manage the offer in <Link href="/admin/discounts" className="underline">Discounts</Link>.</>
              : <>Sign-ups are saved and welcome codes are created, but emails wait until Brevo is connected in Vercel (BREVO_API_KEY, BREVO_LIST_ID, EMAIL_FROM, EMAIL_FROM_NAME).</>}</p>
          </div>
        </div>
        <EmailTools pending={pendingQ.count ?? 0} unsynced={connected ? unsyncedQ.count ?? 0 : 0} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">People who joined through a <b>Newsletter signup</b> section. {count ?? 0} in total.</p>
        {rows.length > 0 && <a href="/admin/design/subscribers/export" className="btn-outline btn-sm"><Download className="size-4" />Download CSV</a>}
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-paper/60 text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="px-4 py-3">Email / WhatsApp</th><th className="px-4 py-3">Welcome code</th><th className="hidden px-4 py-3 sm:table-cell">Joined</th><th className="px-4 py-3" /></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 && <tr><td colSpan={4} className="px-4 py-10 text-center text-muted">No sign-ups yet. Add a Newsletter signup section to a page to start collecting them.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3">{r.email ?? <a href={`https://wa.me/233${(r.phone ?? "").slice(1)}`} target="_blank" rel="noreferrer" className="underline">{r.phone}</a>}</td>
                <td className="px-4 py-3 text-xs">
                  {r.unsubscribed_at ? <span className="badge bg-paper text-muted">Unsubscribed</span>
                    : r.code ? <span className="inline-flex flex-wrap items-center gap-1.5"><span className="font-mono font-semibold">{r.code.code}</span>
                        {r.code.uses > 0 ? <span className="badge bg-flame/10 text-flame">Used</span>
                          : r.welcome_sent_at ? <span className="badge bg-paper text-muted"><Mail className="size-3" />Emailed</span>
                          : <span className="badge bg-spark/15 text-spark-ink">Not sent yet</span>}</span>
                    : <span className="text-muted">{r.email ? "—" : "Phone only"}</span>}
                </td>
                <td className="hidden px-4 py-3 text-muted sm:table-cell">{formatDate(r.created_at, true)}</td>
                <td className="px-4 py-3 text-right"><RemoveSubscriber id={r.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="space-y-2 pt-4">
        <h2 className="font-display text-lg font-bold">Recent emails</h2>
        <p className="text-sm text-muted">Order emails, reminders and alerts sent by the site. Welcome emails sent at signup don&apos;t appear here.</p>
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-b border-line bg-paper/60 text-left text-xs uppercase tracking-wide text-muted"><tr><th className="px-4 py-3">Email</th><th className="px-4 py-3">To</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">When</th></tr></thead>
            <tbody className="divide-y divide-line">
              {(outboxQ.data ?? []).length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-muted">No emails yet.</td></tr>}
              {(outboxQ.data ?? []).map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-2.5">{KIND[e.kind] ?? e.kind}</td>
                  <td className="px-4 py-2.5 text-muted">{e.to_email}</td>
                  <td className="px-4 py-2.5">{e.status === "sent" ? <span className="badge bg-flame/10 text-flame">Sent</span>
                    : e.status === "pending" ? <span className="badge bg-paper text-ink" title={e.last_error ?? ""}>Queued{e.last_error ? " (retrying)" : ""}</span>
                    : e.status === "skipped" ? <span className="badge bg-paper text-muted" title={e.last_error ?? ""}>Skipped</span>
                    : <span className="badge bg-danger/10 text-danger" title={e.last_error ?? ""}>Failed</span>}</td>
                  <td className="px-4 py-2.5 text-muted">{formatDate(e.sent_at ?? e.created_at, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
