import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { ProductForm } from "../product-form";
import type { Category, Collection } from "@/lib/types";

export const metadata = { title: "New product" };

export default async function NewProduct() {
  const { sb } = await requireStaff({ perm: "catalog" });
  const [{ data: categories }, { data: collections }] = await Promise.all([
    sb.from("categories").select("*").order("sort_order"), sb.from("collections").select("*").order("sort_order"),
  ]);
  return (
    <div className="max-w-4xl">
      <PageHeader title="New product" description="Create the product, then add colours, sizes, photos and videos." />
      <ProductForm categories={(categories ?? []) as Category[]} collections={(collections ?? []) as Collection[]} />
    </div>
  );
}
