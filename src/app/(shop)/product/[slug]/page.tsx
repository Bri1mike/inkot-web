import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getAvailability, getProductBySlug, getProducts } from "@/lib/catalog";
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

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const [availability, related] = await Promise.all([
    getAvailability(product.id),
    product.category_id ? getProducts({ category: product.categories?.slug, limit: 5 }) : Promise.resolve([]),
  ]);

  const totalAvailable = Object.values(availability).reduce((a, b) => a + b, 0);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.product_media.filter((m) => m.kind === "image").map((m) => m.url),
    sku: product.product_variants[0]?.sku,
    brand: { "@type": "Brand", name: "INKOT" },
    offers: {
      "@type": "Offer",
      priceCurrency: "GHS",
      price: (product.price_pesewas / 100).toFixed(2),
      availability: totalAvailable > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${env.siteUrl}/product/${product.slug}`,
    },
  };

  return (
    <div className="container-x py-8">
      <nav className="mb-6 text-xs text-muted" aria-label="Breadcrumb">
        <Link href="/shop" className="hover:text-ink">Shop</Link>
        {product.categories && <> / <Link href={`/shop?category=${product.categories.slug}`} className="hover:text-ink">{product.categories.name}</Link></>}
        {" / "}<span className="text-ink">{product.name}</span>
      </nav>
      <ProductDetail product={product} availability={availability} />
      {related.filter((p) => p.id !== product.id).length > 0 && (
        <section className="mt-24">
          <h2 className="h-display mb-8 text-2xl">You may also like</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4">
            {related.filter((p) => p.id !== product.id).slice(0, 4).map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </div>
  );
}
