"use server";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/server";
import { normaliseGhanaPhone } from "@/lib/utils";

export async function subscribeNewsletter(raw: string, source: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const v = raw.trim().slice(0, 200);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v.toLowerCase() : null;
  const phone = email ? null : normaliseGhanaPhone(v);
  if (!email && !phone) return { ok: false, error: "Enter a valid email or Ghana phone number." };
  const ua = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  const { error } = await createAdminClient().from("newsletter_subscribers")
    .upsert({ email, phone, source: source.slice(0, 80), user_agent: ua }, { onConflict: email ? "email" : "phone", ignoreDuplicates: true });
  if (error) { console.error("newsletter", error.message); return { ok: false, error: "Couldn't sign you up. Please try again." }; }
  return { ok: true };
}
