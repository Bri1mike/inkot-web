import { NextResponse } from "next/server";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { initializeTransaction } from "@/lib/paystack";
import { env } from "@/lib/env";
import { normaliseGhanaPhone } from "@/lib/utils";
import type { Order } from "@/lib/types";
import { discountMessage } from "@/lib/discounts";
import { kickEmails } from "@/lib/emails/kick";

const schema = z.object({
  items: z.array(z.object({ variantId: z.string().uuid(), quantity: z.number().int().min(1).max(20) })).min(1).max(50),
  deliveryMethod: z.enum(["delivery", "pickup"]).default("delivery"),
  zoneId: z.string().uuid().optional().nullable(),
  pickupPointId: z.string().uuid().optional().nullable(),
  paymentMethod: z.enum(["paystack", "cod"]).default("paystack"),
  discountCode: z.string().trim().max(30).optional().nullable(),
  returnUrl: z.string().url().optional(), // mobile app deep link, must match APP_RETURN_URL_PREFIX
  customer: z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(200),
    phone: z.string().trim().min(9).max(20),
    region: z.string().trim().max(60).optional().default(""),
    city: z.string().trim().max(80).optional().default(""),
    addressLine: z.string().trim().max(250).optional().default(""),
    landmark: z.string().trim().max(200).optional().default(""),
    gpsAddress: z.string().trim().max(20).optional().default(""),
    note: z.string().trim().max(500).optional().default(""),
  }),
});

const FRIENDLY: Record<string, string> = {
  OUT_OF_STOCK: "Sorry — one of the items in your bag just sold out. Please review your bag.",
  ITEM_UNAVAILABLE: "One of the items in your bag is no longer available.",
  INVALID_QUANTITY: "Please check the quantities in your bag.",
  INVALID_DELIVERY_ZONE: "Please choose a delivery area.",
  INVALID_PICKUP_POINT: "Please choose where you'll collect your order.",
  PICKUP_UNAVAILABLE: "Pickup isn't available right now. Please choose home delivery.",
  COD_UNAVAILABLE: "Pay on delivery isn't available right now. Please pay online.",
  COD_LIMIT: "This order is above the limit for pay on delivery. Please pay online with MoMo or card.",
  CART_EMPTY: "Your bag is empty.",
  MISSING_CUSTOMER_DETAILS: "Please complete your delivery details.",
};

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Please check your details and try again.", issues: parsed.error.flatten() }, { status: 400 });
  }
  const { items, zoneId, customer, returnUrl, deliveryMethod, pickupPointId, paymentMethod, discountCode } = parsed.data;
  if (deliveryMethod === "delivery" && (customer.city.length < 2 || customer.addressLine.length < 4 || customer.region.length < 2)) {
    return NextResponse.json({ error: "Please complete your delivery address." }, { status: 400 });
  }
  const appPrefix = process.env.APP_RETURN_URL_PREFIX; // e.g. "inkot://"
  const safeReturn = returnUrl && appPrefix && returnUrl.startsWith(appPrefix) ? returnUrl : null;
  const phone = normaliseGhanaPhone(customer.phone);
  if (!phone) return NextResponse.json({ error: "Please enter a valid Ghana phone number, e.g. 024 123 4567." }, { status: 400 });

  // Link the order to the signed-in customer, if any. Web uses the session cookie;
  // the future mobile app sends "Authorization: Bearer <supabase access token>".
  const admin = createAdminClient();
  const bearer = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  const { data: auth } = bearer ? await admin.auth.getUser(bearer) : await (await createClient()).auth.getUser();

  const { data: order, error } = await admin.rpc("place_order_with_discount", {
    p_items: items.map((i) => ({ variant_id: i.variantId, quantity: i.quantity })),
    p_customer: {
      full_name: customer.fullName, email: customer.email, phone, region: customer.region, city: customer.city,
      address_line: customer.addressLine, landmark: customer.landmark, gps_address: customer.gpsAddress, note: customer.note,
    },
    p_zone_id: deliveryMethod === "delivery" ? zoneId ?? null : null,
    p_customer_id: auth.user?.id ?? null,
    p_delivery_method: deliveryMethod,
    p_pickup_point_id: deliveryMethod === "pickup" ? pickupPointId ?? null : null,
    p_payment_method: paymentMethod,
    p_discount_code: discountCode || null,
  });

  if (error || !order) {
    const code = error?.message.split(":")[0] ?? "";
    const variantId = error?.message.split(":")[1];
    console.error("place_order failed", error?.message);
    const message = code.startsWith("DISCOUNT_") ? discountMessage(error?.message ?? "") : FRIENDLY[code];
    return NextResponse.json({ error: message ?? "We couldn't place your order. Please try again.", code, variantId }, { status: 409 });
  }

  const o = order as Order;
  if (o.payment_method === "cod") {
    kickEmails();
    return NextResponse.json({ redirectUrl: `/order/${o.order_number}?token=${o.access_token}`, orderNumber: o.order_number, orderToken: o.access_token, total: o.total_pesewas });
  }
  const reference = `${o.order_number}-${randomBytes(4).toString("hex")}`;
  const { error: refErr } = await admin.from("orders").update({ paystack_reference: reference }).eq("id", o.id);
  if (refErr) {
    console.error("could not save reference", refErr.message);
    return NextResponse.json({ error: "We couldn't start payment. Please try again." }, { status: 500 });
  }

  try {
    const init = await initializeTransaction({
      email: o.email ?? "",
      amountPesewas: o.total_pesewas,
      reference,
      callbackUrl: safeReturn
        ? `${safeReturn}${safeReturn.includes("?") ? "&" : "?"}order=${o.order_number}&token=${o.access_token}`
        : `${env.siteUrl}/order/${o.order_number}?token=${o.access_token}`,
      metadata: { order_id: o.id, order_number: o.order_number, custom_fields: [
        { display_name: "Order", variable_name: "order_number", value: o.order_number },
        { display_name: "Phone", variable_name: "phone", value: o.phone },
      ] },
    });
    return NextResponse.json({
      authorizationUrl: init.data.authorization_url, accessCode: init.data.access_code, reference,
      orderNumber: o.order_number, orderToken: o.access_token, total: o.total_pesewas,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Payment service is unavailable right now. Your items are held for 30 minutes — please try again shortly." }, { status: 502 });
  }
}
