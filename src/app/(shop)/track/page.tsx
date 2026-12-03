import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { normaliseGhanaPhone } from "@/lib/utils";

export const metadata: Metadata = { title: "Track your order" };

async function track(formData: FormData) {
  "use server";
  const number = String(formData.get("number") ?? "").trim().toUpperCase();
  const contact = String(formData.get("contact") ?? "").trim().toLowerCase();
  if (!number || !contact) redirect("/track?error=1");
  const { data } = await createAdminClient().from("orders").select("order_number, access_token, email, phone").eq("order_number", number).maybeSingle();
  const phone = normaliseGhanaPhone(contact);
  if (!data || (data.email !== contact && (!phone || data.phone !== phone))) redirect("/track?error=1");
  redirect(`/order/${data.order_number}?token=${data.access_token}`);
}

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="container-x max-w-md py-16">
      <h1 className="h-display text-4xl">Track your order</h1>
      <p className="mt-2 text-muted">Enter your order number and the email or phone you used at checkout.</p>
      <form action={track} className="mt-8 space-y-4">
        <div><label className="label" htmlFor="number">Order number</label>
          <input id="number" name="number" required placeholder="INK-100123" className="input uppercase" /></div>
        <div><label className="label" htmlFor="contact">Email or phone</label>
          <input id="contact" name="contact" required className="input" /></div>
        {error && <p className="text-sm text-flame">We couldn't find an order with those details.</p>}
        <button className="btn-primary w-full">Track order</button>
      </form>
    </div>
  );
}
