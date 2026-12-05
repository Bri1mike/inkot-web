import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { cn, formatDate } from "@/lib/utils";
import { StatusButton } from "./status-button";

export const metadata: Metadata = { title: "Messages" };
export const dynamic = "force-dynamic";

type Row = { id: string; name: string; email: string; phone: string | null; order_number: string | null; topic: string; message: string; status: "new" | "handled"; created_at: string };

function waLink(p: string) {
  const d = p.replace(/\D/g, "");
  return d.length >= 9 ? `https://wa.me/${d.startsWith("0") ? "233" + d.slice(1) : d}` : null;
}

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const filter = show === "handled" || show === "all" ? show : "new";
  const { sb } = await requireStaff({ perm: "orders" });
  let q = sb.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(200);
  if (filter !== "all") q = q.eq("status", filter);
  const [{ data }, { count: newCount }] = await Promise.all([
    q, sb.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "new"),
  ]);
  const rows = (data ?? []) as Row[];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Messages</h1>
        <p className="text-sm text-muted">Sent from the contact form on your website. Reply by email or WhatsApp, then mark them as handled.</p>
      </div>
      <div className="flex gap-2">
        {([["new", `New${newCount ? ` (${newCount})` : ""}`], ["handled", "Handled"], ["all", "All"]] as const).map(([k, l]) => (
          <Link key={k} href={k === "new" ? "/admin/messages" : `/admin/messages?show=${k}`}
            className={cn("rounded-full border px-4 py-1.5 text-sm font-semibold", filter === k ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink")}>{l}</Link>
        ))}
      </div>
      {rows.length === 0 && <div className="rounded-xl border border-line bg-white p-10 text-center text-muted">{filter === "new" ? "No new messages. You're all caught up." : "No messages here yet."}</div>}
      <div className="space-y-3">
        {rows.map((m) => {
          const wa = m.phone ? waLink(m.phone) : null;
          return (
            <article key={m.id} className={cn("rounded-xl border bg-white p-5", m.status === "new" ? "border-flame/40" : "border-line")}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{m.name} <span className="ml-2 rounded-full bg-paper px-2 py-0.5 text-xs font-medium text-muted">{m.topic}</span></p>
                  <p className="text-xs text-muted">{formatDate(m.created_at, true)}{m.order_number && <> · Order <Link className="underline" href={`/admin/orders?q=${encodeURIComponent(m.order_number)}`}>{m.order_number}</Link></>}</p>
                </div>
                <StatusButton id={m.id} status={m.status} />
              </div>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{m.message}</p>
              <div className="mt-4 flex flex-wrap gap-2 text-sm">
                <a className="btn-outline btn-sm" href={`mailto:${m.email}?subject=${encodeURIComponent("Re: your message to KOTARE")}`}><Mail className="size-4" />{m.email}</a>
                {wa && <a className="btn-outline btn-sm" href={wa} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />WhatsApp</a>}
                {m.phone && <a className="btn-outline btn-sm" href={`tel:${m.phone.replace(/[^\d+]/g, "")}`}><Phone className="size-4" />{m.phone}</a>}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
