"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Lock } from "lucide-react";
import { useCart } from "@/components/cart-provider";
import { ProductImage } from "@/components/product-image";
import { formatGHS } from "@/lib/money";
import { GHANA_REGIONS, cn } from "@/lib/utils";
import type { DeliveryZone } from "@/lib/types";

const DRAFT_KEY = "inkot.checkout.v1";

export function CheckoutForm({ zones, prefill }: { zones: DeliveryZone[]; prefill: { fullName?: string; email?: string; phone?: string } }) {
  const { lines, ready, subtotal, remove } = useCart();
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    try { setDraft(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}")); } catch { /* ignore */ }
  }, []);

  const zone = zones.find((z) => z.id === zoneId);
  const total = subtotal + (zone?.fee_pesewas ?? 0);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const customer = Object.fromEntries(
      ["fullName", "email", "phone", "region", "city", "addressLine", "landmark", "gpsAddress", "note"].map((k) => [k, String(fd.get(k) ?? "")]),
    );
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...customer, note: "" })); } catch { /* ignore */ }
    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })), zoneId, customer }),
      });
      const body = await res.json();
      if (!res.ok) {
        if (body.code === "OUT_OF_STOCK" || body.code === "ITEM_UNAVAILABLE") {
          const line = lines.find((l) => l.variantId === body.variantId);
          if (line) remove(line.variantId);
        }
        throw new Error(body.error ?? "Something went wrong");
      }
      window.location.href = body.authorizationUrl; // Paystack secure checkout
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
    <form onSubmit={onSubmit} className="grid gap-10 lg:grid-cols-[1fr_400px]" key={JSON.stringify(draft)}>
      <div className="space-y-10">
        <section>
          <h2 className="mb-4 font-display text-lg font-bold">Contact</h2>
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
          <h2 className="mb-4 font-display text-lg font-bold">Delivery</h2>
          <div className="mb-6 grid gap-3">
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
                <span className="text-sm font-semibold">{formatGHS(z.fee_pesewas)}</span>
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
            <div className="sm:col-span-2"><label className="label" htmlFor="note">Note for delivery (optional)</label>
              <textarea id="note" name="note" rows={2} className="input" /></div>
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
        <div className="space-y-2 border-t border-line pt-4 text-sm">
          <div className="flex justify-between"><span>Subtotal</span><span>{formatGHS(subtotal)}</span></div>
          <div className="flex justify-between"><span>Delivery</span><span>{zone ? formatGHS(zone.fee_pesewas) : "—"}</span></div>
          <div className="flex justify-between border-t border-line pt-3 text-base font-bold"><span>Total</span><span>{formatGHS(total)}</span></div>
        </div>
        {error && <p className="rounded-xl bg-flame/10 p-3 text-sm text-flame-dark" role="alert">{error}</p>}
        <button type="submit" disabled={submitting || !zoneId} className="btn-accent w-full py-4 text-base">
          {submitting ? <><Loader2 className="size-5 animate-spin" /> Connecting to Paystack…</> : <><Lock className="size-4" /> Pay {formatGHS(total)}</>}
        </button>
        <p className="text-center text-xs text-muted">Mobile Money (MTN, Telecel, AirtelTigo) or card. Final prices are confirmed securely before payment.</p>
      </aside>
    </form>
  );
}
