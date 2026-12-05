import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/server";
import { RestoreCart, type RestoreLine } from "./restore-cart";

export const metadata: Metadata = { title: "Your bag", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Rebuilds a bag from an unfinished order (link in the reminder email). */
export default async function RestorePage({ searchParams }: { searchParams: Promise<{ o?: string; t?: string; promo?: string }> }) {
  const { o = "", t = "", promo } = await searchParams;
  let lines: RestoreLine[] = [];
  if (/^(KOT|INK)-\d{4,}$/.test(o) && /^[0-9a-f-]{36}$/i.test(t)) {
    const sb = createAdminClient();
    const { data: order } = await sb.from("orders").select("id, access_token, order_items(variant_id, quantity)").eq("order_number", o).maybeSingle();
    if (order && order.access_token === t) {
      const items = (order.order_items ?? []) as { variant_id: string; quantity: number }[];
      const ids = items.map((i) => i.variant_id);
      const [{ data: variants }, { data: stock }] = await Promise.all([
        sb.from("product_variants").select("id, sku, color, size, price_pesewas, is_active, products(id, slug, name, price_pesewas, status, product_media(url, kind, color, sort_order))").in("id", ids),
        sb.rpc("catalog_variant_stock"),
      ]);
      const avail = new Map(((stock ?? []) as { variant_id: string; available: number }[]).map((s) => [s.variant_id, s.available]));
      type V = { id: string; sku: string; color: string | null; size: string | null; price_pesewas: number | null; is_active: boolean;
        products: { id: string; slug: string; name: string; price_pesewas: number; status: string; product_media: { url: string; kind: string; color: string | null; sort_order: number }[] } };
      lines = items.flatMap((i) => {
        const v = (variants as unknown as V[] ?? []).find((x) => x.id === i.variant_id);
        const left = avail.get(i.variant_id) ?? 0;
        if (!v || !v.is_active || v.products.status !== "active" || left <= 0) return [];
        const media = [...v.products.product_media].filter((m) => m.kind === "image").sort((a, b) => a.sort_order - b.sort_order);
        return [{
          variantId: v.id, productId: v.products.id, slug: v.products.slug, name: v.products.name,
          variantLabel: [v.color, v.size].filter(Boolean).join(" / "), sku: v.sku,
          image: (media.find((m) => m.color === v.color) ?? media[0])?.url ?? null,
          unitPrice: v.price_pesewas ?? v.products.price_pesewas, quantity: Math.min(i.quantity, left), maxQuantity: left,
        }];
      });
    }
  }
  return <RestoreCart lines={lines} promo={promo && /^[A-Za-z0-9-]{3,30}$/.test(promo) ? promo.toUpperCase() : null} />;
}
