"use server";
import { createAdminClient } from "@/lib/supabase/server";

export async function requestStockAlert(variantId: string, email: string): Promise<{ ok: boolean; error?: string }> {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) return { ok: false, error: "Please enter a valid email address." };
  if (!/^[0-9a-f-]{36}$/i.test(variantId)) return { ok: false, error: "Something went wrong." };
  const sb = createAdminClient();
  const { count } = await sb.from("stock_alerts").select("id", { count: "exact", head: true }).eq("email", e).is("notified_at", null);
  if ((count ?? 0) >= 30) return { ok: false, error: "You already have lots of alerts waiting. We'll be in touch soon." };
  const { error } = await sb.from("stock_alerts").upsert({ variant_id: variantId, email: e, notified_at: null }, { onConflict: "variant_id,email" });
  if (error) return { ok: false, error: "Couldn't save. Please try again." };
  return { ok: true };
}
