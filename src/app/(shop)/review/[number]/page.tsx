import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/server";
import { ReviewForm } from "./review-form";

export const metadata: Metadata = { title: "Write a review", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ReviewPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ token?: string }> }) {
  const [{ number }, { token = "" }] = await Promise.all([params, searchParams]);
  const sb = createAdminClient();
  const { data: order } = await sb.from("orders")
    .select("id, access_token, status, full_name, order_items(product_name, variant_label, image_url, product_variants(product_id))")
    .eq("order_number", number).maybeSingle();
  const valid = order && order.access_token === token && !["pending_payment", "cancelled", "expired"].includes(order.status);
  if (!valid) {
    return <div className="container-x max-w-lg py-20 text-center"><h1 className="h-display text-3xl">Review link not valid</h1>
      <p className="mt-3 text-muted">Please use the link in your review email, or contact us if you need help.</p></div>;
  }
  type Item = { product_name: string; variant_label: string | null; image_url: string | null; product_variants: { product_id: string } | null };
  const items = (order.order_items as unknown as Item[]).filter((i) => i.product_variants);
  const unique = [...new Map(items.map((i) => [i.product_variants!.product_id, i])).values()];
  const { data: done } = await sb.from("reviews").select("product_id").eq("order_id", order.id);
  const reviewed = new Set((done ?? []).map((r) => r.product_id));
  const first = order.full_name.trim().split(/\s+/);
  const defaultName = first.length > 1 ? `${first[0]} ${first[first.length - 1][0]}.` : first[0];
  return (
    <div className="container-x max-w-2xl py-12">
      <p className="eyebrow">Order {number}</p>
      <h1 className="h-display mt-2 text-4xl">How was it?</h1>
      <p className="mt-3 text-muted">Your review helps other shoppers pick the right size. We check every review before it appears.</p>
      <div className="mt-10 space-y-8">
        {unique.map((i) => (
          <ReviewForm key={i.product_variants!.product_id} order={number} token={token} productId={i.product_variants!.product_id}
            name={i.product_name} variant={i.variant_label} image={i.image_url} defaultName={defaultName} alreadyDone={reviewed.has(i.product_variants!.product_id)} />
        ))}
      </div>
    </div>
  );
}
