"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin";

export interface CodeInput {
  id?: string | null; code: string; description: string; kind: "percent" | "fixed" | "free_delivery";
  value: number; minSubtotal: number; startsAt: string; endsAt: string; maxUses: string;
  oncePerCustomer: boolean; firstOrderOnly: boolean; isActive: boolean;
}

const cedis = (n: number) => Math.round(Math.max(0, n) * 100);
const date = (v: string) => (v ? new Date(v).toISOString() : null);

export async function saveCode(input: CodeInput): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "settings" });
  const code = input.code.trim().toUpperCase().replace(/\s+/g, "");
  if (!input.id && !/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(code)) return { error: "Codes use 3–30 letters, numbers or dashes, e.g. XMAS15." };
  if (input.kind === "percent" && !(input.value >= 1 && input.value <= 100)) return { error: "Percent must be between 1 and 100." };
  if (input.kind === "fixed" && !(input.value > 0)) return { error: "Enter the amount off in cedis." };
  const maxUses = input.maxUses.trim() ? Math.max(1, Math.floor(Number(input.maxUses))) : null;
  const { error } = await sb.rpc("save_discount_code", {
    p_id: input.id ?? null, p_code: code, p_description: input.description.slice(0, 200), p_kind: input.kind,
    p_value: input.kind === "percent" ? Math.round(input.value) : input.kind === "fixed" ? cedis(input.value) : 0,
    p_min_subtotal: cedis(input.minSubtotal), p_starts_at: date(input.startsAt), p_ends_at: date(input.endsAt),
    p_max_uses: maxUses, p_once_per_customer: input.oncePerCustomer, p_first_order_only: input.firstOrderOnly, p_is_active: input.isActive,
  });
  if (error) return { error: error.message.includes("duplicate") ? "That code already exists." : error.message.includes("discount_dates") ? "The end date must be after the start date." : "Couldn't save the code." };
  revalidatePath("/admin/discounts");
  return {};
}

export async function toggleCode(id: string, isActive: boolean): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "settings" });
  const { data: c } = await sb.from("discount_codes").select("*").eq("id", id).single();
  if (!c) return { error: "Code not found" };
  const { error } = await sb.rpc("save_discount_code", {
    p_id: id, p_code: c.code, p_description: c.description ?? "", p_kind: c.kind, p_value: c.value, p_min_subtotal: c.min_subtotal_pesewas,
    p_starts_at: c.starts_at, p_ends_at: c.ends_at, p_max_uses: c.max_uses, p_once_per_customer: c.once_per_customer,
    p_first_order_only: c.first_order_only, p_is_active: isActive,
  });
  if (error) return { error: "Couldn't update the code." };
  revalidatePath("/admin/discounts");
  return {};
}

export async function saveWelcomeOffer(input: { enabled: boolean; percent: number; minSubtotal: number; validDays: number }): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "settings" });
  if (!(input.percent >= 1 && input.percent <= 90)) return { error: "Percent must be between 1 and 90." };
  if (!(input.validDays >= 1 && input.validDays <= 365)) return { error: "Valid days must be between 1 and 365." };
  const { error } = await sb.rpc("save_welcome_offer", {
    p_enabled: input.enabled, p_percent: Math.round(input.percent), p_min_subtotal: cedis(input.minSubtotal), p_valid_days: Math.round(input.validDays),
  });
  if (error) return { error: "Couldn't save the welcome offer." };
  revalidatePath("/admin/discounts");
  return {};
}
