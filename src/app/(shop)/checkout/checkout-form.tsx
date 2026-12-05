"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { previewDiscount } from "./discount-action";
import { PROMO_STORAGE_KEY } from "@/lib/discounts";
import Link from "next/link";
import { Banknote, CreditCard, Loader2, Lock, MapPin, Store, Tag, Truck } from "lucide-react";
import { useCart } from "@/components/cart-provider";
import { ProductImage } from "@/components/product-image";
import { FreeDeliveryBar } from "@/components/free-delivery-bar";
import { formatGHS } from "@/lib/money";
import { GHANA_REGIONS, cn } from "@/lib/utils";
import type { DeliveryZone, PickupPoint, StoreSettings } from "@/lib/types";

const DRAFT_KEY = "inkot.checkout.v1";

type Method = "delivery" | "pickup";
type Pay = "paystack" | "cod";

function Choice({ active, onClick, icon: Icon, title, subtitle, right, disabled }: {
  active: boolean; onClick: () => void; icon: typeof Truck; title: string; subtitle: React.ReactNode; right?: React.ReactNode; disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={active}
      className={cn("flex w-full items-start gap-3 rounded-xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50",
        active ? "border-ink bg-paper ring-1 ring-ink" : "border-line hover:border-ink/40")}>
      <span className={cn("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full", active ? "bg-ink text-white" : "bg-paper")}><Icon className="size-4" /></span>
      <span className="flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs text-muted">{subtitle}</span>
      </span>
      {right && <span className="text-sm font-semibold">{right}</span>}
    </button>
  );
}

export function CheckoutForm({ zones, pickupPoints, settings, prefill }: {
  zones: DeliveryZone[]; pickupPoints: PickupPoint[]; settings: StoreSettings; prefill: { fullName?: string; email?: string; phone?: string };
}) {
  const { lines, ready, subtotal, remove } = useCart();
  const pickupAvailable = settings.pickup_enabled && pickupPoints.length > 0;
  const [method, setMethod] = useState<Method>("delivery");
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? "");
  const [pickupId, setPickupId] = useState(pickupPoints[0]?.id ?? "");
  const [pay, setPay] = useState<Pay>("paystack");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    try { setDraft(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}")); } catch { /* ignore */ }
  }, []);

  const zone = zones.find((z) => z.id === zoneId);
  const freeDelivery = method === "delivery" && settings.free_delivery_threshold_pesewas != null && subtotal >= settings.free_delivery_threshold_pesewas;
  const deliveryFee = method === "pickup" ? 0 : freeDelivery ? 0 : zone?.fee_pesewas ?? 0;
  const formRef = useRef<HTMLFormElement>(null);
  const [promoInput, setPromoInput] = useState("");
  const [promo, setPromo] = useState<{ code: string; amount: number } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const discount = promo ? Math.min(promo.amount, subtotal + deliveryFee) : 0;
  const total = subtotal + deliveryFee - discount;

  async function applyPromo(raw: string, quiet = false) {
    const code = raw.trim().toUpperCase();
    if (!code) return;
    const fd = formRef.current ? new FormData(formRef.current) : null;
    setPromoBusy(true); if (!quiet) setPromoError(null);
    const r = await previewDiscount({ code, email: String(fd?.get("email") ?? ""), phone: String(fd?.get("phone") ?? ""), subtotal, delivery: deliveryFee });
    setPromoBusy(false);
    if (r.ok) { setPromo({ code: r.code, amount: r.amount }); setPromoInput(r.code); setPromoError(null); }
    else { setPromo(null); if (!quiet) setPromoError(r.error); }
  }
  function removePromo() {
    setPromo(null); setPromoInput(""); setPromoError(null);
    try { localStorage.removeItem(PROMO_STORAGE_KEY); } catch { /* ignore */ }
  }
  // Fill in a code saved from an email link.
  useEffect(() => {
    if (!ready || !lines.length) return;
    let saved: string | null = null;
    try { saved = localStorage.getItem(PROMO_STORAGE_KEY); } catch { /* ignore */ }
    if (saved) { setPromoInput(saved); void applyPromo(saved, true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  // Recalculate when the bag or delivery changes.
  useEffect(() => {
    if (promo) void applyPromo(promo.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal, deliveryFee]);
  const codOverLimit = settings.cod_max_pesewas != null && total > settings.cod_max_pesewas;
  const codAvailable = settings.cod_enabled && !codOverLimit;

  useEffect(() => { if (pay === "cod" && !codAvailable) setPay("paystack"); }, [pay, codAvailable]);

  const pickup = useMemo(() => pickupPoints.find((p) => p.id === pickupId), [pickupPoints, pickupId]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const customer = Object.fromEntries(
      ["fullName", "email", "phone", "region", "city", "addressLine", "landmark", "gpsAddress", "note"].map((k) => [k, String(fd.get(k) ?? "")]),
    );
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, ...customer, note: "" })); } catch { /* ignore */ }
    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
          deliveryMethod: method, zoneId: method === "delivery" ? zoneId : null, pickupPointId: method === "pickup" ? pickupId : null,
          paymentMethod: pay, customer, discountCode: promo?.code ?? null,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        if (body.code === "OUT_OF_STOCK" || body.code === "ITEM_UNAVAILABLE") {
          const line = lines.find((l) => l.variantId === body.variantId);
          if (line) remove(line.variantId);
        }
        if (typeof body.code === "string" && body.code.startsWith("DISCOUNT_")) { setPromo(null); setPromoError(body.error); }
        throw new Error(body.error ?? "Something went wrong");
      }
      try { localStorage.removeItem(PROMO_STORAGE_KEY); } catch { /* ignore */ }
      window.location.href = body.redirectUrl ?? body.authorizationUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setSubmitting(false);
    }
  }

  if (!ready) return null;
  if (lines.length === 0) {
    return (
      <div className="card p-12 text-center">
        <p className="text-muted">Your bag is empty.</p>
        <Link href="/shop" className="btn-primary mt-6">Start shopping</Link>
      </div>
    );
  }

  const v = (k: string, fallback = "") => draft[k] ?? fallback;

  return (
    <form ref={formRef} key={Object.keys(draft).length ? "draft" : "empty"} onSubmit={onSubmit} className="grid gap-10 lg:grid-cols-[1fr_400px]">
      <div className="space-y-10">
        <section>
          <h2 className="mb-4 font-display text-lg font-bold">1. Contact</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><label className="label" htmlFor="fullName">Full name</label>
              <input id="fullName" name="fullName" required autoComplete="name" className="input" defaultValue={v("fullName", prefill.fullName)} /></div>
            <div><label className="label" htmlFor="phone">Phone (MoMo number)</label>
              <input id="phone" name="phone" required type="tel" inputMode="tel" autoComplete="tel" placeholder="024 123 4567" className="input" defaultValue={v("phone", prefill.phone)} /></div>
            <div><label className="label" htmlFor="email">Email (for your receipt)</label>
              <input id="email" name="email" required type="email" autoComplete="email" className="input" defaultValue={v("email", prefill.email)} /></div>
          </div>
        </section>

        <section>
          <h2 className="mb-4 font-display text-lg font-bold">2. How would you like to get it?</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Choice active={method === "delivery"} onClick={() => setMethod("delivery")} icon={Truck} title="Home delivery" subtitle="Delivered to your door across Ghana" />
            <Choice active={method === "pickup"} onClick={() => setMethod("pickup")} icon={Store} title="Pick up" disabled={!pickupAvailable}
              subtitle={pickupAvailable ? "Collect from an KOTARE pickup point — free" : "Not available right now"} right={pickupAvailable ? "Free" : undefined} />
          </div>

          {method === "delivery" ? (
            <div className="mt-6 space-y-6">
              <div className="grid gap-3">
                {zones.map((z) => (
                  <label key={z.id} className={cn("flex cursor-pointer items-start justify-between gap-4 rounded-xl border p-4 transition",
                    zoneId === z.id ? "border-ink bg-paper" : "border-line hover:border-ink/40")}>
                    <span className="flex gap-3">
                      <input type="radio" name="zone" value={z.id} checked={zoneId === z.id} onChange={() => setZoneId(z.id)} className="mt-1 accent-[#FF6A00]" />
                      <span>
                        <span className="block text-sm font-semibold">{z.name}</span>
                        <span className="block text-xs text-muted">{z.description} · {z.eta_min_days}–{z.eta_max_days} days</span>
                      </span>
                    </span>
                    <span className="text-sm font-semibold">{freeDelivery ? <><s className="mr-1 font-normal text-muted">{formatGHS(z.fee_pesewas)}</s>Free</> : formatGHS(z.fee_pesewas)}</span>
                  </label>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className="label" htmlFor="region">Region</label>
                  <select id="region" name="region" required className="input" defaultValue={v("region", "Greater Accra")}>
                    {GHANA_REGIONS.map((r) => <option key={r}>{r}</option>)}
                  </select></div>
                <div><label className="label" htmlFor="city">Town / city</label>
                  <input id="city" name="city" required autoComplete="address-level2" className="input" defaultValue={v("city")} /></div>
                <div className="sm:col-span-2"><label className="label" htmlFor="addressLine">Area & street address</label>
                  <input id="addressLine" name="addressLine" required autoComplete="street-address" placeholder="e.g. 12 Oxford Street, Osu" className="input" defaultValue={v("addressLine")} /></div>
                <div><label className="label" htmlFor="landmark">Nearest landmark (optional)</label>
                  <input id="landmark" name="landmark" placeholder="e.g. Opposite Shell filling station" className="input" defaultValue={v("landmark")} /></div>
                <div><label className="label" htmlFor="gpsAddress">Ghana Post GPS (optional)</label>
                  <input id="gpsAddress" name="gpsAddress" placeholder="GA-123-4567" className="input uppercase" defaultValue={v("gpsAddress")} /></div>
              </div>
            </div>
          ) : (
            <div className="mt-6 grid gap-3">
              {pickupPoints.map((p) => (
                <label key={p.id} className={cn("flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition",
                  pickupId === p.id ? "border-ink bg-paper" : "border-line hover:border-ink/40")}>
                  <input type="radio" name="pickup" checked={pickupId === p.id} onChange={() => setPickupId(p.id)} className="mt-1 accent-[#FF6A00]" />
                  <span className="text-sm">
                    <span className="flex items-center gap-1.5 font-semibold"><MapPin className="size-3.5 text-flame" />{p.name}</span>
                    <span className="block text-muted">{p.address}, {p.city}</span>
                    {p.hours && <span className="block text-xs text-muted">Open {p.hours}</span>}
                    {p.notes && <span className="mt-1 block text-xs">{p.notes}</span>}
                  </span>
                </label>
              ))}
            </div>
          )}
          <div className="mt-4"><label className="label" htmlFor="note">Note for us (optional)</label>
            <textarea id="note" name="note" rows={2} className="input" /></div>
        </section>

        <section>
          <h2 className="mb-4 font-display text-lg font-bold">3. Payment</h2>
          <div className="grid gap-3">
            <Choice active={pay === "paystack"} onClick={() => setPay("paystack")} icon={CreditCard} title="Pay now — Mobile Money or card"
              subtitle="MTN, Telecel, AirtelTigo, Visa or Mastercard — secured by Paystack" />
            {settings.cod_enabled && (
              <Choice active={pay === "cod"} onClick={() => setPay("cod")} icon={Banknote} disabled={!codAvailable}
                title={method === "pickup" ? "Pay when you collect" : "Pay on delivery"}
                subtitle={codOverLimit
                  ? `Available for orders up to ${formatGHS(settings.cod_max_pesewas)}. Please pay online for this order.`
                  : method === "pickup" ? "Cash or MoMo at the pickup point" : "Cash or MoMo to the rider when your order arrives"} />
            )}
          </div>
        </section>
      </div>

      <aside className="h-fit space-y-5 rounded-2xl bg-paper p-6 lg:sticky lg:top-28">
        <h2 className="font-display text-lg font-bold">Order summary</h2>
        <ul className="space-y-4">
          {lines.map((l) => (
            <li key={l.variantId} className="flex gap-3">
              <div className="relative">
                <ProductImage src={l.image} alt={l.name} className="h-16 w-14 rounded-lg" sizes="56px" />
                <span className="absolute -right-2 -top-2 flex size-5 items-center justify-center rounded-full bg-ink text-[10px] font-bold text-white">{l.quantity}</span>
              </div>
              <div className="flex-1 text-sm"><p className="font-medium">{l.name}</p><p className="text-xs text-muted">{l.variantLabel}</p></div>
              <p className="text-sm font-medium">{formatGHS(l.unitPrice * l.quantity)}</p>
            </li>
          ))}
        </ul>
        {method === "delivery" && <FreeDeliveryBar subtotal={subtotal} threshold={settings.free_delivery_threshold_pesewas} />}
        <div className="border-t border-line pt-4">
          {promo ? (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5 text-sm">
              <span className="flex items-center gap-2 font-semibold"><Tag className="size-4 text-flame" aria-hidden />{promo.code}</span>
              <button type="button" onClick={removePromo} className="text-xs font-semibold text-muted underline hover:text-ink">Remove</button>
            </div>
          ) : (
            <>
              <label htmlFor="promo" className="label">Promo code</label>
              <div className="flex gap-2">
                <input id="promo" className="input flex-1 uppercase" placeholder="e.g. WELCOME-ABC123" autoComplete="off" value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void applyPromo(promoInput); } }} />
                <button type="button" className="btn-outline shrink-0" disabled={promoBusy || !promoInput.trim()} onClick={() => applyPromo(promoInput)}>
                  {promoBusy ? <Loader2 className="size-4 animate-spin" /> : "Apply"}
                </button>
              </div>
              {promoError && <p className="mt-2 text-xs text-danger" role="alert">{promoError}</p>}
            </>
          )}
        </div>
        <div className="space-y-2 border-t border-line pt-4 text-sm">
          <div className="flex justify-between"><span>Subtotal</span><span>{formatGHS(subtotal)}</span></div>
          <div className="flex justify-between"><span>{method === "pickup" ? `Pickup${pickup ? ` · ${pickup.name}` : ""}` : "Delivery"}</span>
            <span>{deliveryFee === 0 ? "Free" : formatGHS(deliveryFee)}</span></div>
          {discount > 0 && <div className="flex justify-between font-semibold text-flame"><span>Discount ({promo?.code})</span><span>−{formatGHS(discount)}</span></div>}
          <div className="flex justify-between border-t border-line pt-3 text-base font-bold"><span>Total</span><span>{formatGHS(total)}</span></div>
        </div>
        {error && <p className="rounded-xl bg-danger/10 p-3 text-sm text-danger" role="alert">{error}</p>}
        <button type="submit" disabled={submitting || (method === "delivery" ? !zoneId : !pickupId)} className="btn-accent w-full py-4 text-base">
          {submitting
            ? <><Loader2 className="size-5 animate-spin" /> {pay === "cod" ? "Placing order…" : "Connecting to Paystack…"}</>
            : pay === "cod" ? <>Place order · {formatGHS(total)}</> : <><Lock className="size-4" /> Pay {formatGHS(total)}</>}
        </button>
        <p className="text-center text-xs text-muted">
          {pay === "cod" ? "You'll pay when your order " + (method === "pickup" ? "is collected." : "arrives.") : "Final prices are confirmed securely before payment."}
        </p>
      </aside>
    </form>
  );
}
