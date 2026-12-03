import type { ProductWithRelations } from "@/lib/types";

/** Compact product shape used by "Complete the look" cards and the bag. */
export interface UpsellItem {
  id: string; slug: string; name: string; image: string | null;
  price: number; compareAt: number | null;
  variants: { id: string; sku: string; label: string; color: string | null; price: number; available: number }[];
}

export function toUpsellItem(p: ProductWithRelations, availability: Record<string, number>): UpsellItem {
  return {
    id: p.id, slug: p.slug, name: p.name,
    image: p.product_media.find((m) => m.kind === "image")?.url ?? null,
    price: Math.min(...p.product_variants.map((v) => v.price_pesewas ?? p.price_pesewas), p.price_pesewas),
    compareAt: p.compare_at_pesewas,
    variants: p.product_variants.map((v) => ({
      id: v.id, sku: v.sku, color: v.color,
      label: [v.color, v.size].filter(Boolean).join(" / ") || "One size",
      price: v.price_pesewas ?? p.price_pesewas,
      available: availability[v.id] ?? 0,
    })),
  };
}
