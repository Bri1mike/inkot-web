import type { Metadata } from "next";
import { getTheme } from "@/lib/site";
import { getDept } from "@/lib/department-server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getAvailability, getProductBySlug, getProductReviews, getProducts, getRecommendations, getVariantAvailability } from "@/lib/catalog";
import { ProductReviews } from "@/components/product-reviews";
import { toUpsellItem } from "@/lib/upsell";
import { QuickAddCard } from "@/components/quick-add";
import { ProductDetail } from "./product-detail";
import { ProductCard } from "@/components/product-card";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic"; // live stock levels

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Not found" };
  const image = product.product_media.find((m) => m.kind === "image")?.url;
  return {
    title: product.name,
    description: product.description?.slice(0, 155) ?? undefined,
    openGraph: { title: product.name, images: image ? [image] : undefined },
  };
}

function fitConsensus(r: { runs_small: number; true_to_size: number; runs_large: number }): "small" | "true" | "large" | null {
  const votes = r.runs_small + r.true_to_size + r.runs_large;
  if (votes < 3) return null;
  if (r.runs_small / votes >= 0.5) return "small";
  if (r.runs_large / votes >= 0.5) return "large";
  return "true";
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const [theme, dept] = await Promise.all([getTheme(), getDept()]);
  const [availability, related, recs, { rating, reviews }] = await Promise.all([
    getAvailability(product.id),
    product.category_id ? getProducts({ category: product.categories?.slug, limit: 5, dept }) : Promise.resolve([]),
    getRecommendations([product.id], 4, dept),
    getProductReviews(product.id),
  ]);
  const recAvailability = await getVariantAvailability(recs.map((r) => r.id));
  const completeTheLook = recs.map((r) => toUpsellItem(r, recAvailability)).filter((i) => i.variants.some((v) => v.available > 0));

  const totalAvailable = Object.values(availability).reduce((a, b) => a + b, 0);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.product_media.filter((m) => m.kind === "image").map((m) => m.url),
    sku: product.product_variants[0]?.sku,
    brand: { "@type": "Brand", name: "KOTARE" },
    offers: {
      "@type": "Offer",
      priceCurrency: "GHS",
      price: (product.price_pesewas / 100).toFixed(2),
      availability: totalAvailable > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${env.siteUrl}/product/${product.slug}`,
    },
    ...(rating ? {
      aggregateRating: { "@type": "AggregateRating", ratingValue: Number(rating.average), reviewCount: rating.total },
      review: reviews.slice(0, 5).map((r) => ({ "@type": "Review", reviewRating: { "@type": "Rating", ratingValue: r.rating }, author: { "@type": "Person", name: r.author_name }, reviewBody: r.body ?? undefined, datePublished: r.created_at.slice(0, 10) })),
    } : {}),
  };

  return (
    <div className="container-x py-8">
      <nav className="mb-6 text-xs text-muted" aria-label="Breadcrumb">
        <Link href="/shop" className="hover:text-ink">Shop</Link>
        {product.categories && <> / <Link href={`/shop?category=${product.categories.slug}`} className="hover:text-ink">{product.categories.name}</Link></>}
        {" / "}<span className="text-ink">{product.name}</span>
      </nav>
      <ProductDetail product={product} availability={availability} rating={rating ? { average: Number(rating.average), total: rating.total, fit: fitConsensus(rating) } : null} />
      <ProductReviews rating={rating} reviews={reviews} />
      {completeTheLook.length > 0 && (
        <section className="mt-20 rounded-3xl bg-paper p-6 sm:p-10">
          <p className="eyebrow">{theme.text.completeTheLook}</p>
          <h2 className="h-display mb-8 mt-2 text-2xl">Pairs well with {product.name}</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">{completeTheLook.map((u) => <QuickAddCard key={u.id} item={u} />)}</div>
        </section>
      )}
      {related.filter((p) => p.id !== product.id && !completeTheLook.some((c) => c.id === p.id)).length > 0 && (
        <section className="mt-24">
          <h2 className="h-display mb-8 text-2xl">You may also like</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4">
            {related.filter((p) => p.id !== product.id && !completeTheLook.some((c) => c.id === p.id)).slice(0, 4).map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </div>
  );
}
