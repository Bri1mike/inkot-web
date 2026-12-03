"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, Plus } from "lucide-react";
import { useCart } from "./cart-provider";
import { ProductImage } from "./product-image";
import { formatGHS } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { UpsellItem } from "@/lib/upsell";

/** Small product card with one-tap add — used for upsells. */
export function QuickAddCard({ item, compact = false, onAdded }: { item: UpsellItem; compact?: boolean; onAdded?: () => void }) {
  const { add } = useCart();
  const sellable = item.variants.filter((v) => v.available > 0);
  const [variantId, setVariantId] = useState(sellable.length === 1 ? sellable[0].id : "");
  const [added, setAdded] = useState(false);
  const chosen = item.variants.find((v) => v.id === variantId);

  function addToBag() {
    if (!chosen) return;
    add({
      variantId: chosen.id, productId: item.id, slug: item.slug, name: item.name, variantLabel: chosen.label,
      sku: chosen.sku, image: item.image, unitPrice: chosen.price, maxQuantity: chosen.available,
    }, 1);
    setAdded(true);
    onAdded?.();
    setTimeout(() => setAdded(false), 1800);
  }

  return (
    <div className={cn("flex gap-3", compact ? "items-center" : "flex-col")}>
      <Link href={`/product/${item.slug}`} className={compact ? "shrink-0" : "block"}>
        <ProductImage src={item.image} alt={item.name} className={compact ? "h-20 w-16 rounded-lg" : "aspect-[4/5] rounded-xl"} sizes={compact ? "64px" : "(min-width:1024px) 20vw, 45vw"} />
      </Link>
      <div className="min-w-0 flex-1 space-y-1.5">
        <Link href={`/product/${item.slug}`} className="line-clamp-1 text-sm font-semibold hover:underline">{item.name}</Link>
        <p className="text-sm">{formatGHS(chosen?.price ?? item.price)}
          {item.compareAt && item.compareAt > item.price && <span className="ml-1.5 text-xs text-muted line-through">{formatGHS(item.compareAt)}</span>}</p>
        <div className="flex gap-1.5">
          {sellable.length > 1 && (
            <select value={variantId} onChange={(e) => setVariantId(e.target.value)} aria-label={`Choose option for ${item.name}`}
              className="min-w-0 flex-1 rounded-lg border border-line bg-white px-2 py-1.5 text-xs">
              <option value="">Choose…</option>
              {item.variants.map((v) => <option key={v.id} value={v.id} disabled={v.available <= 0}>{v.label}{v.available <= 0 ? " — sold out" : ""}</option>)}
            </select>
          )}
          <button onClick={addToBag} disabled={!chosen}
            className={cn("flex shrink-0 items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              added ? "bg-olive text-white" : "bg-ink text-white hover:bg-ink-soft disabled:bg-line disabled:text-muted")}>
            {added ? <><Check className="size-3.5" />Added</> : <><Plus className="size-3.5" />Add</>}
          </button>
        </div>
      </div>
    </div>
  );
}
