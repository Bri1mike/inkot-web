import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Circle, Clock, Package, Truck, XCircle } from "lucide-react";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { verifyAndConfirm } from "@/lib/orders";
import { formatGHS } from "@/lib/money";
import { cn, formatDate } from "@/lib/utils";
import { ORDER_STATUS_LABEL, type Order, type OrderEvent, type OrderItem } from "@/lib/types";
import { ProductImage } from "@/components/product-image";
import { ClearCartOnPaid } from "./clear-cart";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ number: string }>; searchParams: Promise<{ token?: string; reference?: string }> };

const STEPS = [
  { key: "paid", label: "Confirmed", icon: CheckCircle2 },
  { key: "processing", label: "Preparing", icon: Clock },
  { key: "packed", label: "Packed", icon: Package },
  { key: "shipped", label: "On the way", icon: Truck },
  { key: "delivered", label: "Delivered", icon: CheckCircle2 },
] as const;

export default async function OrderPage({ params, searchParams }: Props) {
  const { number } = await params;
  const { token, reference } = await searchParams;
  const admin = createAdminClient();

  const { data: found } = await admin.from("orders").select("*").eq("order_number", number).maybeSingle();
  if (!found) notFound();
  let order = found as Order;

  // Access: secret link token, or the signed-in owner.
  const { data: auth } = await (await createClient()).auth.getUser();
  const allowed = (token && token === order.access_token) || (auth.user && auth.user.id === order.customer_id);
  if (!allowed) notFound();

  // Returning from Paystack: verify now so the customer sees the result immediately.
  let paymentMessage: string | null = null;
  if (reference && order.payment_status !== "paid" && reference === order.paystack_reference) {
    try {
      const res = await verifyAndConfirm(reference);
      if (res.order) order = res.order;
      else paymentMessage = res.status === "abandoned" ? "Payment was not completed." : `Payment status: ${res.status}.`;
    } catch (e) {
      console.error(e);
      paymentMessage = "We're confirming your payment. This page will update shortly — no need to pay again.";
    }
  }

  const [{ data: items }, { data: events }] = await Promise.all([
    admin.from("order_items").select("*").eq("order_id", order.id),
    admin.from("order_events").select("*").eq("order_id", order.id).eq("is_public", true).order("created_at", { ascending: false }),
  ]);

  const paid = order.payment_status === "paid";
  const isCod = order.payment_method === "cod";
  const confirmed = paid || (isCod && !["cancelled", "expired", "refunded"].includes(order.status));
  const stepKey = order.status === "confirmed" ? "paid" : order.status;
  const stepIndex = STEPS.findIndex((s) => s.key === stepKey);
  const isPickup = order.delivery_method === "pickup";
  const { data: pickupPoint } = isPickup && order.pickup_point_id
    ? await admin.from("pickup_points").select("*").eq("id", order.pickup_point_id).maybeSingle()
    : { data: null };
  const closed = ["cancelled", "expired", "refunded"].includes(order.status);

  return (
    <div className="container-x max-w-4xl py-12">
      {confirmed && <ClearCartOnPaid />}
      <div className="mb-10 text-center">
        {confirmed ? <CheckCircle2 className="mx-auto mb-4 size-14 text-olive" /> : closed ? <XCircle className="mx-auto mb-4 size-14 text-muted" /> : <Clock className="mx-auto mb-4 size-14 text-flame" />}
        <h1 className="h-display text-3xl sm:text-4xl">
          {confirmed ? `Thank you, ${order.full_name.split(" ")[0]}!` : closed ? `Order ${ORDER_STATUS_LABEL[order.status].toLowerCase()}` : "Awaiting payment"}
        </h1>
        <p className="mt-2 text-muted">Order <span className="font-semibold text-ink">{order.order_number}</span> · {formatDate(order.created_at, true)}</p>
        {paymentMessage && <p className="mx-auto mt-4 max-w-md rounded-xl bg-paper p-3 text-sm">{paymentMessage}</p>}
        {isCod && !paid && !closed && (
          <p className="mx-auto mt-4 max-w-md rounded-xl bg-paper p-3 text-sm">
            Your order is confirmed. Please have <b>{formatGHS(order.total_pesewas)}</b> ready to pay {isPickup ? "when you collect it" : "the rider when it arrives"} — cash or Mobile Money.
          </p>
        )}
        {!confirmed && !closed && (
          <p className="mx-auto mt-4 max-w-md text-sm text-muted">Your items are held until {formatDate(order.reserved_until, true)}. If payment went through, it will appear here automatically.</p>
        )}
      </div>

      {confirmed && !closed && (
        <div className="card mb-8 p-6">
          <ol className="grid grid-cols-5 gap-2">
            {STEPS.map((s, i) => {
              const done = i <= stepIndex;
              const Icon = done ? s.icon : Circle;
              return (
                <li key={s.key} className="flex flex-col items-center gap-2 text-center">
                  <Icon className={cn("size-6", done ? "text-flame" : "text-line")} />
                  <span className={cn("text-xs", done ? "font-semibold" : "text-muted")}>{s.label}</span>
                </li>
              );
            })}
          </ol>
          {order.tracking_code && (
            <p className="mt-6 text-center text-sm">Courier: <b>{order.courier ?? "—"}</b> · Tracking: <b>{order.tracking_code}</b></p>
          )}
        </div>
      )}

      <div className="grid gap-8 md:grid-cols-[1fr_300px]">
        <div className="card divide-y divide-line">
          {((items ?? []) as OrderItem[]).map((it) => (
            <div key={it.id} className="flex gap-4 p-4">
              <ProductImage src={it.image_url} alt={it.product_name} className="h-20 w-16 rounded-lg" sizes="64px" />
              <div className="flex-1 text-sm">
                <p className="font-semibold">{it.product_name}</p>
                <p className="text-muted">{it.variant_label} · Qty {it.quantity}</p>
              </div>
              <p className="text-sm font-semibold">{formatGHS(it.line_total_pesewas)}</p>
            </div>
          ))}
          <div className="space-y-1 p-4 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatGHS(order.subtotal_pesewas)}</span></div>
            <div className="flex justify-between"><span>{isPickup ? "Pickup" : "Delivery"}</span><span>{order.delivery_pesewas ? formatGHS(order.delivery_pesewas) : "Free"}</span></div>
            {order.discount_pesewas > 0 && <div className="flex justify-between font-semibold text-flame"><span>Discount</span><span>−{formatGHS(order.discount_pesewas)}</span></div>}
            <div className="flex justify-between pt-2 text-base font-bold"><span>Total</span><span>{formatGHS(order.total_pesewas)}</span></div>
          </div>
        </div>
        <div className="space-y-6">
          <div className="card p-5 text-sm">
            {isPickup ? (
              <>
                <p className="label">Pick up from</p>
                <p className="font-semibold">{pickupPoint?.name ?? "KOTARE pickup point"}</p>
                {pickupPoint && <p>{pickupPoint.address}, {pickupPoint.city}</p>}
                {pickupPoint?.hours && <p className="text-muted">Open {pickupPoint.hours}</p>}
                {pickupPoint?.phone && <p className="text-muted">{pickupPoint.phone}</p>}
                <p className="mt-2 text-xs text-muted">We&apos;ll message you when it&apos;s ready. Bring your order number.</p>
              </>
            ) : (
              <>
                <p className="label">Delivering to</p>
                <p className="font-semibold">{order.full_name}</p>
                <p>{order.address_line}</p>
                <p>{order.city}, {order.region}</p>
                {order.landmark && <p className="text-muted">Near {order.landmark}</p>}
              </>
            )}
            <p className="mt-2 text-muted">{order.phone}</p>
            <p className="label mt-4">Payment</p>
            <p>{isCod ? (paid ? "Paid on " + (isPickup ? "collection" : "delivery") : `Pay ${isPickup ? "on collection" : "on delivery"} — ${formatGHS(order.total_pesewas)}`) : paid ? "Paid online" : "Awaiting payment"}</p>
          </div>
          <div className="card p-5">
            <p className="label">Updates</p>
            <ul className="space-y-3 text-sm">
              {((events ?? []) as OrderEvent[]).map((ev) => (
                <li key={ev.id}><p>{ev.note}</p><p className="text-xs text-muted">{formatDate(ev.created_at, true)}</p></li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-10 text-center">
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={`/track/${order.order_number}?token=${order.access_token}`} className="btn-primary">Track this order</Link>
          <Link href="/shop" className="btn-outline">Continue shopping</Link>
        </div>
      </div>
    </div>
  );
}
