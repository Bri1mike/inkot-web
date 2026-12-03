import type { Metadata } from "next";
import { getDeliveryZones, getPickupPoints, getStoreSettings } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const [zones, pickupPoints, settings] = await Promise.all([getDeliveryZones(), getPickupPoints(), getStoreSettings()]);
  let prefill: { fullName?: string; email?: string; phone?: string } = {};
  if (isSupabaseConfigured()) {
    const sb = await createClient();
    const { data } = await sb.auth.getUser();
    if (data.user) {
      const { data: p } = await sb.from("profiles").select("full_name, email, phone").eq("id", data.user.id).maybeSingle();
      prefill = { fullName: p?.full_name ?? "", email: p?.email ?? data.user.email ?? "", phone: p?.phone ?? "" };
    }
  }
  return (
    <div className="container-x py-10">
      <h1 className="h-display mb-8 text-4xl">Checkout</h1>
      <CheckoutForm zones={zones} pickupPoints={pickupPoints} settings={settings} prefill={prefill} />
    </div>
  );
}
