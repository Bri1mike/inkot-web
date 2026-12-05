"use server";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function submitReview(fd: FormData): Promise<{ ok: boolean; error?: string }> {
  const number = String(fd.get("order") ?? ""), token = String(fd.get("token") ?? ""), productId = String(fd.get("product") ?? "");
  const rating = Number(fd.get("rating"));
  if (!(rating >= 1 && rating <= 5)) return { ok: false, error: "Please choose a star rating." };
  const sb = createAdminClient();
  const { data: order } = await sb.from("orders").select("id, access_token, status, full_name, order_items(product_name, variant_label, product_variants(product_id))")
    .eq("order_number", number).maybeSingle();
  if (!order || order.access_token !== token) return { ok: false, error: "This review link isn't valid." };
  if (["pending_payment", "cancelled", "expired"].includes(order.status)) return { ok: false, error: "Reviews open once your order has been delivered." };
  const line = (order.order_items as unknown as { variant_label: string | null; product_variants: { product_id: string } | null }[])
    .find((i) => i.product_variants?.product_id === productId);
  if (!line) return { ok: false, error: "That item isn't in this order." };

  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 4);
  const photos: string[] = [];
  for (const f of files) {
    const ext = TYPES[f.type];
    if (!ext) return { ok: false, error: "Photos must be JPG, PNG or WebP." };
    if (f.size > 5 * 1024 * 1024) return { ok: false, error: "Each photo must be under 5 MB." };
    const path = `${order.id}/${randomUUID()}.${ext}`;
    const { error } = await sb.storage.from("review-photos").upload(path, Buffer.from(await f.arrayBuffer()), { contentType: f.type, upsert: false });
    if (error) return { ok: false, error: "Couldn't upload your photo. Please try again." };
    photos.push(sb.storage.from("review-photos").getPublicUrl(path).data.publicUrl);
  }

  const clip = (k: string, n: number) => String(fd.get(k) ?? "").trim().slice(0, n) || null;
  const fit = String(fd.get("fit") ?? "");
  const { error } = await sb.from("reviews").upsert({
    product_id: productId, order_id: order.id, rating, title: clip("title", 120), body: clip("body", 2000),
    author_name: clip("name", 60) ?? (order.full_name.split(" ")[0] || "Customer"), size_bought: clip("size", 20) ?? line.variant_label?.split(" / ").pop() ?? null,
    fit: ["small", "true", "large"].includes(fit) ? fit : null, photos, verified: true, status: "pending",
  }, { onConflict: "order_id,product_id" });
  if (error) return { ok: false, error: "Couldn't save your review. Please try again." };
  return { ok: true };
}
