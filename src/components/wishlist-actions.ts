"use server";
import { createAdminClient, createPublicClient } from "@/lib/supabase/server";

const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200;
const validId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function addWishlistItem(email: string, productId: string) {
  const e = email.trim().toLowerCase();
  if (!validEmail(e) || !validId(productId)) return;
  const sb = createAdminClient();
  const { data: p } = await sb.from("products").select("price_pesewas").eq("id", productId).eq("status", "active").maybeSingle();
  if (!p) return;
  await sb.from("wishlist_items").upsert({ email: e, product_id: productId, price_at_save: p.price_pesewas }, { onConflict: "email,product_id", ignoreDuplicates: true });
}

export async function removeWishlistItem(email: string, productId: string) {
  const e = email.trim().toLowerCase();
  if (!validEmail(e) || !validId(productId)) return;
  await createAdminClient().from("wishlist_items").delete().eq("email", e).eq("product_id", productId);
}

/** Turns on sale alerts for everything saved on this device. */
export async function saveWishlistEmail(email: string, productIds: string[]): Promise<{ ok: boolean; error?: string }> {
  const e = email.trim().toLowerCase();
  if (!validEmail(e)) return { ok: false, error: "Please enter a valid email address." };
  const ids = productIds.filter(validId).slice(0, 100);
  if (!ids.length) return { ok: true };
  const sb = createAdminClient();
  const { data: prods } = await sb.from("products").select("id, price_pesewas").in("id", ids).eq("status", "active");
  if (prods?.length) {
    const { error } = await sb.from("wishlist_items").upsert(prods.map((p) => ({ email: e, product_id: p.id, price_at_save: p.price_pesewas })),
      { onConflict: "email,product_id", ignoreDuplicates: true });
    if (error) return { ok: false, error: "Couldn't save. Please try again." };
  }
  await sb.from("email_optouts").delete().eq("email", e);
  return { ok: true };
}

export async function getWishlistProducts(ids: string[]) {
  const clean = ids.filter(validId).slice(0, 100);
  if (!clean.length) return [];
  const { data } = await createPublicClient().from("products")
    .select("*, product_media(*), product_variants(*), categories(name, slug), collections(name, slug)")
    .in("id", clean).eq("status", "active");
  return data ?? [];
}
