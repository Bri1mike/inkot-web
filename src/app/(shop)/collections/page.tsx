import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getCollections } from "@/lib/catalog";

export const metadata: Metadata = { title: "Collections" };
export const revalidate = 300;

export default async function CollectionsPage() {
  const collections = await getCollections();
  return (
    <div className="container-x py-10">
      <h1 className="h-display mb-8 text-4xl">Collections</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        {collections.map((c) => (
          <Link key={c.id} href={`/shop?collection=${c.slug}`} className="group card flex items-center justify-between p-8 hover:border-ink">
            <div>
              <p className="h-display text-2xl">{c.name}</p>
              <p className="text-sm text-muted">{c.description}</p>
            </div>
            <ArrowRight className="size-5 transition group-hover:translate-x-1" />
          </Link>
        ))}
      </div>
    </div>
  );
}
