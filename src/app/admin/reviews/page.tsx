import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { Stars } from "@/components/product-reviews";
import { cn, formatDate } from "@/lib/utils";
import { ReviewButtons } from "./review-buttons";

export const metadata: Metadata = { title: "Reviews" };
export const dynamic = "force-dynamic";

const FIT: Record<string, string> = { small: "Runs small", true: "True to size", large: "Runs large" };

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const filter = show === "approved" || show === "rejected" ? show : "pending";
  const { sb } = await requireStaff({ perm: "catalog" });
  const [{ data }, { count: pending }] = await Promise.all([
    sb.from("reviews").select("*, products(name, slug), orders(order_number)").eq("status", filter).order("created_at", { ascending: false }).limit(100),
    sb.from("reviews").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  type R = { id: string; rating: number; title: string | null; body: string | null; author_name: string; size_bought: string | null; fit: string | null; photos: string[]; verified: boolean; status: string; created_at: string; products: { name: string; slug: string } | null; orders: { order_number: string } | null };
  const rows = (data ?? []) as unknown as R[];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Reviews</h1>
        <p className="text-sm text-muted">Customers are invited by email a few days after delivery. Reviews appear on the product page once you publish them.</p>
      </div>
      <div className="flex gap-2">
        {([["pending", `Waiting${pending ? ` (${pending})` : ""}`], ["approved", "Published"], ["rejected", "Hidden"]] as const).map(([k, l]) => (
          <Link key={k} href={k === "pending" ? "/admin/reviews" : `/admin/reviews?show=${k}`}
            className={cn("rounded-full border px-4 py-1.5 text-sm font-semibold", filter === k ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink")}>{l}</Link>
        ))}
      </div>
      {rows.length === 0 && <div className="rounded-xl border border-line bg-white p-10 text-center text-muted">{filter === "pending" ? "No reviews waiting. You're all caught up." : "Nothing here yet."}</div>}
      <div className="space-y-3">
        {rows.map((r) => (
          <article key={r.id} className="rounded-xl border border-line bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2"><Stars value={r.rating} />{r.title && <p className="font-semibold">{r.title}</p>}</div>
                <p className="mt-1 text-xs text-muted">
                  <b className="text-ink">{r.author_name}</b>{r.verified && <span className="ml-1 inline-flex items-center gap-0.5"><BadgeCheck className="size-3" />verified</span>}
                  {" · "}{r.products ? <Link className="underline" href={`/product/${r.products.slug}`}>{r.products.name}</Link> : "Product removed"}
                  {r.orders && <> · <Link className="underline" href={`/admin/orders?q=${r.orders.order_number}`}>{r.orders.order_number}</Link></>}
                  {" · "}{formatDate(r.created_at, true)}{r.size_bought && ` · size ${r.size_bought}`}{r.fit && ` · ${FIT[r.fit]}`}
                </p>
              </div>
              <ReviewButtons id={r.id} status={r.status} />
            </div>
            {r.body && <p className="mt-3 whitespace-pre-line text-sm">{r.body}</p>}
            {r.photos.length > 0 && <div className="mt-3 flex gap-2">{r.photos.map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="size-24 rounded-lg object-cover" /></a>))}</div>}
          </article>
        ))}
      </div>
    </div>
  );
}
