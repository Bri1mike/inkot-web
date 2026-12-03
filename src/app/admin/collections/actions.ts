"use server";
import { revalidatePath } from "next/cache";
import { dbError, requireStaff } from "@/lib/admin";
import { slugify } from "@/lib/utils";

export async function saveCollection(input: {
  id?: string; name: string; description: string; image_url: string | null; is_active: boolean; sort_order: number;
}): Promise<{ ok: boolean; error?: string }> {
  const { sb } = await requireStaff({ perm: "catalog" });
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Name is required" };
  const row = { name, description: input.description.trim() || null, image_url: input.image_url, is_active: input.is_active, sort_order: input.sort_order };
  const { error } = input.id
    ? await sb.from("collections").update(row).eq("id", input.id)
    : await sb.from("collections").insert({ ...row, slug: slugify(name) });
  if (error) return { ok: false, error: dbError(error.message) };
  revalidatePath("/admin/collections");
  revalidatePath("/collections");
  revalidatePath("/");
  return { ok: true };
}
