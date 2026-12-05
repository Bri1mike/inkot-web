"use server";
import { createAdminClient } from "@/lib/supabase/server";
import { unsubscribeEverywhere } from "@/lib/brevo";
import { verifyUnsubscribeToken } from "@/lib/welcome-email";

export async function confirmUnsubscribe(email: string, token: string): Promise<{ ok: boolean; error?: string }> {
  const e = email.trim().toLowerCase();
  if (!verifyUnsubscribeToken(e, token)) return { ok: false, error: "This unsubscribe link isn't valid. Please use the link in your latest email." };
  const sb = createAdminClient();
  await sb.from("newsletter_subscribers").update({ unsubscribed_at: new Date().toISOString() }).eq("email", e).is("unsubscribed_at", null);
  await sb.from("email_optouts").upsert({ email: e }, { onConflict: "email", ignoreDuplicates: true });
  try { await unsubscribeEverywhere(e); } catch (err) { console.error("unsubscribe", err instanceof Error ? err.message : err); }
  return { ok: true };
}
