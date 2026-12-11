import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { getProducts } from "@/lib/catalog";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await getProducts();
  const base = ["", "/shop", "/collections", "/create", "/help/size-guide", "/pages/shipping-policy", "/pages/return-policy", "/pages/faqs", "/pages/contact", "/pages/about", "/pages/terms-and-conditions", "/pages/privacy-policy", "/students", "/model"]
    .map((p) => ({ url: env.siteUrl + p, changeFrequency: "weekly" as const }));
  return [...base, ...products.map((p) => ({ url: `${env.siteUrl}/product/${p.slug}`, lastModified: p.published_at ?? undefined }))];
}
