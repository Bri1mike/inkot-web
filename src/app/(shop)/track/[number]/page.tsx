import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Clock, Lock, MapPin, MessageCircle, Package, PackageCheck, Phone, ShoppingBag, Store, Truck, XCircle } from "lucide-react";
import { formatGHS } from "@/lib/money";
import { getTheme } from "@/lib/site";
import { cleanNumber, getTracking, type TrackingData } from "@/lib/tracking";
import type { OrderStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ProductImage } from "@/components/product-image";
import { TrackForm } from "../track-form";
import { AutoRefresh } from "./auto-refresh";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ number: string }>; searchParams: Promise<{ token?: string; error?: string }> };

type Step = { key: string; label: string; done: boolean; current: boolean; at: string | null; text: string; icon: typeof Check };

const fmt = (d: string | null | undefined, time = true) => d ? new Date(d).toLocaleString("en-GH", { day: "numeric", month: "short", ...(time ? { hour: "numeric", minute: "2-digit" } : {}), timeZone: "Africa/Accra" }) : null;

function buildSteps(t: TrackingData): Step[] {
  const o = t.order;
  const firstAt = (s: OrderStatus) => t.events.find((e) => e.status === s)?.created_at ?? null;
  const pickup = o.delivery_method === "pickup";
  const cod = o.payment_method === "cod";
  const order: OrderStatus[] = ["confirmed", "processing", "packed", "shipped", "delivered"];
  const rank = (s: OrderStatus) => (s === "paid" ? 0 : order.indexOf(s));
  const now = rank(o.status);
  const raw = [
    { key: "placed", label: "Order placed", at: o.created_at, text: "We've received your order.", icon: ShoppingBag, r: -1 },
    { key: "confirmed", label: cod ? "Confirmed" : "Payment confirmed", at: firstAt("paid") ?? firstAt("confirmed") ?? o.paid_at, text: cod ? `Pay ${pickup ? "when you collect" : "on delivery"}.` : "Thank you — your payment went through.", icon: Check, r: 0 },
    { key: "processing", label: "Preparing", at: firstAt("processing"), text: "Our team is picking your items.", icon: Clock, r: 1 },
    { key: "packed", label: pickup ? "Ready for collection" : "Packed", at: firstAt("packed"), text: pickup ? "Your order is waiting at the pickup point." : "Every item was checked and sealed.", icon: PackageCheck, r: 2 },
    ...(pickup ? [] : [{ key: "shipped", label: "On the way", at: firstAt("shipped"), text: o.courier ? `With ${o.courier}${o.tracking_code ? ` · ${o.tracking_code}` : ""}.` : "Your parcel has left our warehouse.", icon: Truck, r: 3 }]),
    { key: "delivered", label: pickup ? "Collected" : "Delivered", at: firstAt("delivered"), text: "Enjoy your KOTARE pieces!", icon: Package, r: 4 },
  ];
  return raw.map((s) => ({ ...s, done: s.r <= now, current: s.r === now || (s.key === "packed" && pickup && now === 3) }));
}

export default async function TrackOrderPage({ params, searchParams }: Props) {
  const [{ number }, { token, error }, theme] = await Promise.all([params, searchParams, getTheme()]);
  const t = await getTracking(number, token);
  if (!t) notFound();
  const o = t.order;
  const closed = ["cancelled", "expired", "refunded"].includes(o.status);
  const awaitingPayment = o.status === "pending_payment";
  const pickup = o.delivery_method === "pickup";
  const inStore = o.delivery_method === "in_store";
  const steps = buildSteps(t);
  const final = closed || o.status === "delivered" || inStore;
  const cod = o.payment_method === "cod" && o.payment_status !== "paid";
  const wa = theme.social.whatsapp?.replace(/\D/g, "");
  const waLink = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(`Hi ${theme.brand.name}, I need help with order ${o.order_number}.`)}` : null;

  // Delivery estimate from the zone's delivery times, counted from confirmation.
  let eta: string | null = null;
  if (!final && !pickup && t.zone) {
    const start = new Date(o.paid_at ?? t.events.find((e) => e.status === "confirmed")?.created_at ?? o.created_at);
    const a = new Date(start); a.setDate(a.getDate() + t.zone.eta_min_days);
    const b = new Date(start); b.setDate(b.getDate() + t.zone.eta_max_days);
    const d = (x: Date) => x.toLocaleDateString("en-GH", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Accra" });
    eta = t.zone.eta_min_days === t.zone.eta_max_days ? d(a) : `${d(a)} – ${d(b)}`;
  }
  const headline = closed ? `Order ${o.status}` : awaitingPayment ? "Waiting for payment" : inStore ? "Bought in store" :
    o.status === "delivered" ? (pickup ? "Collected" : "Delivered") : o.status === "shipped" ? "On the way" :
    o.status === "packed" ? (pickup ? "Ready for collection" : "Packed — leaving soon") : o.status === "processing" ? "Being prepared" : "Order confirmed";

  return (
    <div className="bg-paper pb-16">
      {!final && <AutoRefresh seconds={60} />}
      <section className="bg-ink text-white">
        <div className="container-x max-w-4xl py-10">
          <Link href="/track" className="text-sm text-white/60 hover:text-white">← Track another order</Link>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-white/60">Order {o.order_number}{t.full ? ` · ${o.full_name.split(" ")[0]}` : ""}</p>
              <h1 className="h-display mt-1 text-4xl sm:text-5xl">{headline}</h1>
              {eta && <p className="mt-2 text-white/80">Expected delivery: <b className="text-white">{eta}</b></p>}
              {pickup && o.status === "packed" && t.pickup && <p className="mt-2 text-white/80">Collect from <b className="text-white">{t.pickup.name}</b>{t.pickup.hours ? ` · ${t.pickup.hours}` : ""}</p>}
            </div>
            {cod && !closed && (
              <div className="rounded-2xl bg-flame px-5 py-3 text-right">
                <p className="text-xs font-semibold uppercase tracking-wide text-white/80">To pay {pickup ? "on collection" : "on delivery"}</p>
                <p className="text-2xl font-extrabold">{formatGHS(o.total_pesewas)}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="container-x -mt-6 grid max-w-4xl gap-6 md:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          {closed ? (
            <div className="card flex items-start gap-3 p-6"><XCircle className="mt-0.5 size-6 shrink-0 text-muted" />
              <div><p className="font-semibold">This order was {o.status}.</p><p className="text-sm text-muted">{o.status === "expired" ? "Payment wasn't completed in time, so the items were released." : o.status === "refunded" ? "Your money has been refunded." : "If you didn't expect this, contact us."}</p></div></div>
          ) : awaitingPayment ? (
            <div className="card p-6 text-sm">We haven&apos;t received payment for this order yet. {t.full && o.access_token && <Link className="font-semibold underline" href={`/order/${o.order_number}?token=${o.access_token}`}>Open your order</Link>}</div>
          ) : inStore ? (
            <div className="card flex items-center gap-3 p-6"><Store className="size-6 text-olive" /><p>You bought this in our shop on {fmt(o.created_at)}. Keep your receipt for exchanges.</p></div>
          ) : (
            <div className="card p-6">
              <ol className="relative">
                {steps.map((s, i) => (
                  <li key={s.key} className="relative flex gap-4 pb-7 last:pb-0">
                    {i < steps.length - 1 && <span className={cn("absolute left-[15px] top-8 h-[calc(100%-2rem)] w-0.5", steps[i + 1].done ? "bg-flame" : "bg-line")} />}
                    <span className={cn("relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full",
                      s.current && !final ? "bg-flame text-white ring-4 ring-flame/20" : s.done ? "bg-flame text-white" : "bg-paper text-muted")}>
                      <s.icon className="size-4" />
                    </span>
                    <div className="pt-1">
                      <p className={cn("font-semibold", !s.done && "text-muted")}>{s.label}{s.current && !final && <span className="ml-2 rounded-full bg-flame/10 px-2 py-0.5 text-xs text-flame">Now</span>}</p>
                      {s.done && <p className="text-sm text-muted">{s.text}</p>}
                      {s.done && s.at && <p className="mt-0.5 text-xs text-muted">{fmt(s.at)}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {t.full ? (
            <>
              {t.items.length > 0 && (
                <div className="card divide-y divide-line">
                  {t.items.map((it, i) => (
                    <div key={i} className="flex items-center gap-4 p-4">
                      <ProductImage src={it.image_url} alt={it.product_name} className="h-16 w-14 rounded-lg" sizes="56px" />
                      <div className="flex-1 text-sm"><p className="font-semibold">{it.product_name}</p>
                        <p className="text-muted">{it.variant_label} · Qty {it.quantity}{it.returned_qty ? ` · ${it.returned_qty} returned` : ""}</p></div>
                      <p className="text-sm font-semibold">{formatGHS(it.line_total_pesewas)}</p>
                    </div>
                  ))}
                  <div className="space-y-1 p-4 text-sm">
                    <div className="flex justify-between"><span className="text-muted">Items</span><span>{formatGHS(o.subtotal_pesewas)}</span></div>
                    {o.discount_pesewas > 0 && <div className="flex justify-between"><span className="text-muted">Discount</span><span>− {formatGHS(o.discount_pesewas)}</span></div>}
                    {!inStore && <div className="flex justify-between"><span className="text-muted">{pickup ? "Pickup" : "Delivery"}</span><span>{o.delivery_pesewas ? formatGHS(o.delivery_pesewas) : "Free"}</span></div>}
                    <div className="flex justify-between pt-1 font-bold"><span>Total</span><span>{formatGHS(o.total_pesewas)}</span></div>
                  </div>
                </div>
              )}
              {t.events.some((e) => e.note) && (
                <div className="card p-6">
                  <p className="mb-3 font-semibold">All updates</p>
                  <ul className="space-y-3 text-sm">
                    {[...t.events].reverse().filter((e) => e.note).map((e, i) => (
                      <li key={i} className="flex gap-3"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-flame" /><div><p>{e.note}</p><p className="text-xs text-muted">{fmt(e.created_at)}</p></div></li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <div className="card p-6">
              <p className="flex items-center gap-2 font-semibold"><Lock className="size-4" />See your full order details</p>
              <p className="mb-4 mt-1 text-sm text-muted">For your privacy, enter the phone number or email used for this order. We&apos;ll remember it on this device.</p>
              <TrackForm number={o.order_number} error={error} back={`/track/${o.order_number}`} requireContact />
            </div>
          )}
        </div>

        <aside className="space-y-6">
          {!inStore && (
            <div className="card p-5 text-sm">
              <p className="label">{pickup ? "Collection point" : "Delivery"}</p>
              {pickup && t.pickup ? (
                <>
                  <p className="font-semibold">{t.pickup.name}</p>
                  <p className="flex items-start gap-1.5 text-muted"><MapPin className="mt-0.5 size-3.5 shrink-0" />{t.pickup.address}, {t.pickup.city}</p>
                  {t.pickup.hours && <p className="text-muted">Open {t.pickup.hours}</p>}
                  {t.pickup.phone && <a href={`tel:${t.pickup.phone}`} className="mt-1 flex items-center gap-1.5 underline"><Phone className="size-3.5" />{t.pickup.phone}</a>}
                  <p className="mt-2 text-xs text-muted">Bring your order number{cod ? " and the payment" : ""}.</p>
                </>
              ) : t.full ? (
                <>
                  <p className="font-semibold">{o.full_name}</p>
                  <p className="text-muted">{o.address_line}{o.landmark ? `, near ${o.landmark}` : ""}</p>
                  <p className="text-muted">{[o.city, o.region].filter(Boolean).join(", ")}</p>
                  {o.phone && <p className="mt-1 text-muted">{o.phone}</p>}
                </>
              ) : (
                <p className="text-muted">To {o.city ?? "your address"}{t.zone ? ` · ${t.zone.name}` : ""}</p>
              )}
              {(o.courier || o.tracking_code) && (
                <p className="mt-3 border-t border-line pt-3">Courier: <b>{o.courier ?? "—"}</b>{o.tracking_code && <><br />Tracking: <b className="font-mono">{o.tracking_code}</b></>}</p>
              )}
            </div>
          )}
          <div className="card p-5 text-sm">
            <p className="label">Payment</p>
            <p>{o.payment_status === "paid" ? "Paid ✓" : cod ? `${formatGHS(o.total_pesewas)} to pay ${pickup ? "on collection" : "on delivery"} — cash or MoMo` : "Not paid yet"}</p>
          </div>
          <div className="card p-5 text-sm">
            <p className="label">Need help?</p>
            {waLink ? <a href={waLink} target="_blank" rel="noreferrer" className="btn-primary btn-sm w-full"><MessageCircle className="size-4" />WhatsApp us</a>
              : <Link href="/help/delivery" className="underline">Delivery help</Link>}
            {!final && <p className="mt-3 text-xs text-muted">This page updates automatically.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number } = await params;
  return { title: `Tracking ${cleanNumber(number)}`, robots: { index: false } };
}
