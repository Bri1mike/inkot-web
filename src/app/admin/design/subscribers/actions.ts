"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin";
import { addToMarketingList, emailConfigured } from "@/lib/brevo";
import { sendWelcome } from "@/lib/welcome-email";

/** Sends welcome emails that couldn't go out before (e.g. before Brevo was connected). */
export async function sendPendingWelcomes(): Promise<{ message: string }> {
  const { sb } = await requireStaff({ perm: "design" });
  if (!emailConfigured()) return { message: "Email isn't connected yet. Add the Brevo settings in Vercel first." };
  const { data } = await sb.from("newsletter_subscribers").select("id").not("email", "is", null).is("welcome_sent_at", null).is("unsubscribed_at", null)
    .order("created_at").limit(100);
  let sent = 0, failed = 0;
  for (const r of data ?? []) {
    const res = await sendWelcome(r.id);
    if (res === "sent") sent++; else if (res === "failed") failed++;
  }
  revalidatePath("/admin/design/subscribers");
  return { message: `${sent} welcome email${sent === 1 ? "" : "s"} sent${failed ? `, ${failed} failed (see logs)` : ""}.` };
}

/** Puts every email subscriber on the Brevo promotions list. */
export async function syncAllToBrevo(): Promise<{ message: string }> {
  const { sb } = await requireStaff({ perm: "design" });
  if (!process.env.BREVO_API_KEY || !process.env.BREVO_LIST_ID) return { message: "Add BREVO_API_KEY and BREVO_LIST_ID in Vercel first." };
  const { data } = await sb.from("newsletter_subscribers").select("id, email").not("email", "is", null).is("unsubscribed_at", null).is("email_synced_at", null).limit(500);
  let ok = 0, failed = 0;
  for (const r of data ?? []) {
    try { await addToMarketingList(r.email!); ok++; await sb.from("newsletter_subscribers").update({ email_synced_at: new Date().toISOString() }).eq("id", r.id); }
    catch (e) { failed++; console.error("brevo sync", e instanceof Error ? e.message : e); }
  }
  revalidatePath("/admin/design/subscribers");
  return { message: `${ok} added to your Brevo list${failed ? `, ${failed} failed` : ""}.` };
}
