import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { getCollections } from "@/lib/catalog";
import { getDept } from "@/lib/department-server";
import { DEPT_LABEL, isDept } from "@/lib/department";
import { RememberDept } from "@/components/department-switch";

export const metadata: Metadata = { title: "Collections" };

export default async function CollectionsPage({ searchParams }: { searchParams: Promise<{ dept?: string }> }) {
  const sp = await searchParams;
  const cookieDept = await getDept();
  const urlDept = isDept(sp.dept) ? sp.dept : null;
  const dept = urlDept ?? cookieDept;
  const collections = await getCollections(dept);
  return (
    <div className="container-x py-10">
      {urlDept && urlDept !== cookieDept && <RememberDept dept={urlDept} />}
      <h1 className="h-display mb-8 text-4xl">{dept ? DEPT_LABEL[dept] + " · Collections" : "Collections"}</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        {collections.map((c) => (
          <Link key={c.id} href={`/shop?${dept ? `dept=${dept}&` : ""}collection=${c.slug}`}
            className={`group relative flex min-h-72 items-end justify-between overflow-hidden rounded-2xl p-8 ${c.image_url ? "text-white" : "card hover:border-ink"}`}>
            {c.image_url && (
              <>
                <Image src={c.image_url} alt="" fill sizes="(min-width:640px) 50vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-transparent" />
              </>
            )}
            <div className="relative">
              <p className="h-display text-2xl">{c.name}</p>
              <p className={`text-sm ${c.image_url ? "text-white/80" : "text-muted"}`}>{c.description}</p>
            </div>
            <ArrowRight className="relative size-5 transition group-hover:translate-x-1" />
          </Link>
        ))}
      </div>
    </div>
  );
}
