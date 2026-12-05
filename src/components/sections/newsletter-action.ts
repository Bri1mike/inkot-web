"use server";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/server";
import { normaliseGhanaPhone } from "@/lib/utils";
import { sendWelcome } from "@/lib/welcome-email";

export async function subscribeNewsletter(raw: string, source: string): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const v = raw.trim().slice(0, 200);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v.toLowerCase() : null;
  const phone = email ? null : normaliseGhanaPhone(v);
  if (!email && !phone) return { ok: false, error: "Enter a valid email or Ghana phone number." };
  const ua = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  const sb = createAdminClient();
  const { error } = await sb.from("newsletter_subscribers")
    .upsert({ email, phone, source: source.slice(0, 80), user_agent: ua }, { onConflict: email ? "email" : "phone", ignoreDuplicates: true });
  if (error) { console.error("newsletter", error.message); return { ok: false, error: "Couldn't sign you up. Please try again." }; }
  if (!email) return { ok: true, message: "You're in! Sign up with your email too to get your welcome code." };

  const { data: sub } = await sb.from("newsletter_subscribers").select("id, welcome_code_id, unsubscribed_at").eq("email", email).maybeSingle();
  if (!sub) return { ok: false, error: "Couldn't sign you up. Please try again." };
  if (sub.unsubscribed_at) await sb.from("newsletter_subscribers").update({ unsubscribed_at: null }).eq("id", sub.id);
  await sb.from("email_optouts").delete().eq("email", email);
  if (sub.welcome_code_id) {
    return { ok: true, message: "You're already on the list. Check your inbox (and spam folder) for your welcome code." };
  }
  const { data: s } = await sb.from("store_settings").select("welcome_enabled, welcome_percent").limit(1).maybeSingle();
  const result = await sendWelcome(sub.id);
  if (result === "sent" || ((result === "skipped" || result === "failed") && s?.welcome_enabled)) {
    return { ok: true, message: `You're in! Your ${s?.welcome_percent ?? 10}% welcome code is on its way to ${email}.` };
  }
  return { ok: true, message: "You're in! Look out for new drops and offers in your inbox." };
}
