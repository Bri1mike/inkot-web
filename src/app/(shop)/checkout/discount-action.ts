"use server";
import { createAdminClient } from "@/lib/supabase/server";
import { discountMessage } from "@/lib/discounts";
import { normaliseGhanaPhone } from "@/lib/utils";

export async function previewDiscount(input: { code: string; email: string; phone: string; subtotal: number; delivery: number }):
  Promise<{ ok: true; code: string; amount: number; kind: string } | { ok: false; error: string }> {
  const code = input.code.trim().toUpperCase().slice(0, 30);
  if (!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(code)) return { ok: false, error: "That code isn't valid. Check the spelling and try again." };
  const { data, error } = await createAdminClient().rpc("check_discount", {
    p_code: code, p_email: input.email.slice(0, 200), p_phone: normaliseGhanaPhone(input.phone) ?? "",
    p_subtotal: Math.max(0, Math.round(input.subtotal)), p_delivery: Math.max(0, Math.round(input.delivery)),
  });
  if (error || !data) return { ok: false, error: "We couldn't check that code. Please try again." };
  const r = data as { ok: boolean; code?: string; amount?: number; kind?: string; error?: string };
  return r.ok ? { ok: true, code: r.code!, amount: r.amount!, kind: r.kind! } : { ok: false, error: discountMessage(r.error ?? "") };
}
