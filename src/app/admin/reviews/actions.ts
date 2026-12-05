"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin";

export async function moderateReview(id: string, status: "approved" | "rejected" | "pending"): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "catalog" });
  const { data, error } = await sb.from("reviews").update({ status }).eq("id", id).select("product_id, products(slug)").maybeSingle();
  if (error) return { error: "Couldn't update the review." };
  revalidatePath("/admin/reviews");
  const slug = (data as unknown as { products: { slug: string } | null } | null)?.products?.slug;
  if (slug) revalidatePath(`/product/${slug}`);
  return {};
}
