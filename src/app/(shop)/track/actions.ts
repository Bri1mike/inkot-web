"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { TRACK_COOKIE, cleanNumber, contactMatches } from "@/lib/tracking";

/** Check order number + phone/email, remember it on this device, open the tracking page. */
export async function trackOrder(formData: FormData) {
  const number = cleanNumber(String(formData.get("number") ?? ""));
  const contact = String(formData.get("contact") ?? "").trim();
  const back = String(formData.get("back") ?? "/track");
  const fail = (code: string) => redirect(`${back.startsWith("/") ? back : "/track"}${back.includes("?") ? "&" : "?"}error=${code}&n=${encodeURIComponent(number)}`);
  if (!/^(KOT|INK)-\d{4,}$/.test(number)) fail("number");
  const { data } = await createAdminClient().from("orders").select("order_number, access_token, email, phone").eq("order_number", number).maybeSingle();
  if (!data) fail("notfound");
  if (!contact) redirect(`/track/${data!.order_number}`);
  if (!contactMatches(data!, contact)) fail("contact");
  (await cookies()).set(TRACK_COOKIE(data!.order_number), data!.access_token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 60, path: "/",
  });
  redirect(`/track/${data!.order_number}`);
}
