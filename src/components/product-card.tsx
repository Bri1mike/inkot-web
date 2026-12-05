import Link from "next/link";
import { Play } from "lucide-react";
import { ProductImage } from "./product-image";
import { WishlistHeart } from "./wishlist";
import { formatGHS } from "@/lib/money";
import type { ProductWithRelations } from "@/lib/types";

export function ProductCard({ product, available, priority }: { product: ProductWithRelations; available?: number; priority?: boolean }) {
  const images = product.product_media.filter((m) => m.kind === "image");
  const hasVideo = product.product_media.some((m) => m.kind === "video");
  const colors = Array.from(new Map(product.product_variants.filter((v) => v.color).map((v) => [v.color, v.color_hex])).entries());
  const prices = product.product_variants.map((v) => v.price_pesewas ?? product.price_pesewas);
  const minPrice = prices.length ? Math.min(...prices) : product.price_pesewas;
  const soldOut = available !== undefined && available <= 0;

  return (
    <div className="group relative">
    <Link href={`/product/${product.slug}`} className="block">
      <div className="relative">
        <ProductImage src={images[0]?.url} alt={product.name} priority={priority}
          swatch={colors[0]?.[1]} className="aspect-[4/5] rounded-[var(--card-radius,1rem)]" />
        {images[1] && (
          <ProductImage src={images[1].url} alt="" className="absolute inset-0 aspect-[4/5] rounded-[var(--card-radius,1rem)] opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        )}
        <div className="absolute left-3 top-3 flex flex-col gap-1.5">
          {hasVideo && <span className="badge gap-1 bg-white/90 text-ink"><Play className="size-3 fill-current" /> Video</span>}
          {product.compare_at_pesewas && product.compare_at_pesewas > minPrice && <span className="badge bg-spark text-ink">Sale</span>}
          {soldOut && <span className="badge bg-ink text-white">Sold out</span>}
        </div>
      </div>
      <div className="mt-3 space-y-1">
        <p className="text-sm font-semibold leading-snug group-hover:underline">{product.name}</p>
        <div className="flex items-center gap-2 text-sm">
          <span className="font-semibold">{prices.length > 1 && new Set(prices).size > 1 ? "From " : ""}{formatGHS(minPrice)}</span>
          {product.compare_at_pesewas && product.compare_at_pesewas > minPrice && (
            <span className="text-muted line-through">{formatGHS(product.compare_at_pesewas)}</span>
          )}
        </div>
        {colors.length > 1 && (
          <div className="flex gap-1 pt-1">
            {colors.slice(0, 5).map(([name, hex]) => (
              <span key={name} title={name ?? ""} className="size-3 rounded-full border border-ink/15" style={{ background: hex ?? "#ccc" }} />
            ))}
          </div>
        )}
      </div>
    </Link>
    <WishlistHeart productId={product.id} name={product.name} className="absolute right-3 top-3" />
    </div>
  );
}
