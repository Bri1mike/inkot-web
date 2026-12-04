import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/admin";
import type { Section, SitePage } from "@/lib/site-types";
import { PageBuilder } from "./page-builder";

export const metadata: Metadata = { title: "Page builder" };
export const dynamic = "force-dynamic";

export default async function PageBuilderRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await requireStaff({ perm: "design" });
  const [{ data: page }, { data: draft }, { data: collections }, { data: categories }, { data: products }] = await Promise.all([
    sb.from("pages").select("*").eq("id", id).maybeSingle(),
    sb.from("page_drafts").select("sections, updated_at").eq("page_id", id).maybeSingle(),
    sb.from("collections").select("slug, name").order("name"),
    sb.from("categories").select("slug, name").order("name"),
    sb.from("products").select("slug, name").neq("status", "archived").order("name"),
  ]);
  if (!page) notFound();
  const p = page as SitePage;
  return (
    <PageBuilder
      key={`${p.id}-${p.updated_at}`}
      page={p}
      initialSections={(draft?.sections as Section[] | undefined) ?? p.sections ?? []}
      hasDraft={Boolean(draft)}
      collections={collections ?? []}
      categories={categories ?? []}
      products={products ?? []}
    />
  );
}
