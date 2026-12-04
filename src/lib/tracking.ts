import "server-only";
import { cookies } from "next/headers";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { normaliseGhanaPhone } from "@/lib/utils";
import type { OrderStatus } from "@/lib/types";

export const TRACK_COOKIE = (n: string) => `inkot_trk_${n.replace(/[^A-Z0-9-]/gi, "")}`;

export interface TrackingData {
  full: boolean;
  order: {
    id: string; order_number: string; status: OrderStatus; created_at: string; paid_at: string | null; channel: string;
    delivery_method: "delivery" | "pickup" | "in_store"; payment_method: string; payment_status: string; total_pesewas: number;
    courier: string | null; tracking_code: string | null; access_token: string;
    full_name: string; phone: string | null; city: string | null; region: string | null; address_line: string | null; landmark: string | null;
    subtotal_pesewas: number; delivery_pesewas: number; discount_pesewas: number;
  };
  zone: { name: string; eta_min_days: number; eta_max_days: number } | null;
  pickup: { name: string; address: string; city: string; hours: string | null; phone: string | null } | null;
  events: { status: OrderStatus | null; note: string | null; created_at: string }[];
  items: { product_name: string; variant_label: string | null; quantity: number; image_url: string | null; line_total_pesewas: number; returned_qty: number }[];
}

export function cleanNumber(raw: string) {
  const s = raw.trim().toUpperCase().replace(/\s+/g, "");
  const m = s.match(/(KOT|INK)-?(\d{4,})/);
  return m ? `${m[1]}-${m[2]}` : s;
}

/** Order number + the phone or email used: the same check as /track. */
export function contactMatches(order: { email: string | null; phone: string | null }, contact: string) {
  const c = contact.trim().toLowerCase();
  if (!c) return false;
  if (order.email && order.email.toLowerCase() === c) return true;
  const phone = normaliseGhanaPhone(c);
  return Boolean(phone && order.phone && normaliseGhanaPhone(order.phone) === phone);
}

export async function getTracking(number: string, token?: string): Promise<TrackingData | null> {
  const admin = createAdminClient();
  const { data: o } = await admin.from("orders")
    .select("id, order_number, status, created_at, paid_at, channel, delivery_method, payment_method, payment_status, total_pesewas, courier, tracking_code, access_token, full_name, phone, email, city, region, address_line, landmark, subtotal_pesewas, delivery_pesewas, discount_pesewas, customer_id, delivery_zone_id, pickup_point_id")
    .eq("order_number", cleanNumber(number)).maybeSingle();
  if (!o) return null;

  // Full details: secret link, a remembered verification, the signed-in owner, or staff.
  const jar = await cookies();
  let full = Boolean(token && token === o.access_token) || jar.get(TRACK_COOKIE(o.order_number))?.value === o.access_token;
  if (!full) {
    const sb = await createClient();
    const { data: auth } = await sb.auth.getUser();
    if (auth.user) {
      if (auth.user.id === o.customer_id) full = true;
      else { const { data: staff } = await sb.rpc("is_staff"); full = Boolean(staff); }
    }
  }

  const [{ data: events }, { data: items }, { data: zone }, { data: pickup }] = await Promise.all([
    admin.from("order_events").select("status, note, created_at").eq("order_id", o.id).eq("is_public", true).order("created_at"),
    full ? admin.from("order_items").select("product_name, variant_label, quantity, image_url, line_total_pesewas, returned_qty").eq("order_id", o.id)
      : Promise.resolve({ data: [] }),
    o.delivery_zone_id ? admin.from("delivery_zones").select("name, eta_min_days, eta_max_days").eq("id", o.delivery_zone_id).maybeSingle() : Promise.resolve({ data: null }),
    o.pickup_point_id ? admin.from("pickup_points").select("name, address, city, hours, phone").eq("id", o.pickup_point_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const { email: _e, customer_id: _c, delivery_zone_id: _z, pickup_point_id: _p, ...order } = o;
  void _e; void _c; void _z; void _p;
  return {
    full,
    order: full ? order as TrackingData["order"] : {
      ...(order as TrackingData["order"]),
      access_token: "", full_name: order.full_name.split(" ")[0], phone: null, address_line: null, landmark: null, region: null,
    },
    zone: zone as TrackingData["zone"],
    pickup: pickup as TrackingData["pickup"],
    events: ((events ?? []) as TrackingData["events"]).map((e) => (full ? e : { ...e, note: null })),
    items: (items ?? []) as TrackingData["items"],
  };
}
