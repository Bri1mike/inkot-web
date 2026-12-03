"use client";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCart } from "@/components/cart-provider";
import { ProductImage } from "@/components/product-image";
import { formatGHS } from "@/lib/money";
import { QuickAddCard } from "@/components/quick-add";
import { FreeDeliveryBar } from "@/components/free-delivery-bar";
import { useRecommendations } from "@/components/use-recommendations";

export default function CartPage() {
  const { lines, ready, setQuantity, remove, subtotal } = useCart();
  const recs = useRecommendations(lines.map((l) => l.productId), ready && lines.length > 0);
  const upsells = recs.items.filter((i) => !lines.some((l) => l.productId === i.id)).slice(0, 4);
  if (!ready) return <div className="container-x py-20" />;
  return (
    <div className="container-x py-10">
      <h1 className="h-display mb-8 text-4xl">Your bag</h1>
      {lines.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-muted">Your bag is empty.</p>
          <Link href="/shop" className="btn-primary mt-6">Start shopping</Link>
        </div>
      ) : (
        <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
          <ul className="divide-y divide-line border-y border-line">
            {lines.map((l) => (
              <li key={l.variantId} className="flex gap-5 py-6">
                <Link href={`/product/${l.slug}`}><ProductImage src={l.image} alt={l.name} className="h-32 w-26 rounded-xl" sizes="104px" /></Link>
                <div className="flex flex-1 flex-col">
                  <div className="flex justify-between gap-4">
                    <div>
                      <Link href={`/product/${l.slug}`} className="font-semibold hover:underline">{l.name}</Link>
                      <p className="text-sm text-muted">{l.variantLabel}</p>
                      <p className="mt-1 text-sm">{formatGHS(l.unitPrice)}</p>
                    </div>
                    <p className="font-semibold">{formatGHS(l.unitPrice * l.quantity)}</p>
                  </div>
                  <div className="mt-auto flex items-center gap-4">
                    <div className="flex items-center rounded-full border border-line">
                      <button className="p-2.5" onClick={() => setQuantity(l.variantId, l.quantity - 1)} aria-label="Decrease"><Minus className="size-3.5" /></button>
                      <span className="w-8 text-center text-sm">{l.quantity}</span>
                      <button className="p-2.5 disabled:opacity-30" disabled={l.quantity >= l.maxQuantity} onClick={() => setQuantity(l.variantId, l.quantity + 1)} aria-label="Increase"><Plus className="size-3.5" /></button>
                    </div>
                    <button onClick={() => remove(l.variantId)} className="flex items-center gap-1 text-sm text-muted hover:text-ink"><Trash2 className="size-4" /> Remove</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <aside className="card h-fit space-y-4 p-6">
            <FreeDeliveryBar subtotal={subtotal} threshold={recs.freeDeliveryThreshold} />
            <div className="flex justify-between"><span>Subtotal</span><span className="font-semibold">{formatGHS(subtotal)}</span></div>
            <div className="flex justify-between text-sm text-muted"><span>Delivery</span><span>At checkout</span></div>
            <Link href="/checkout" className="btn-accent w-full">Proceed to checkout</Link>
            <Link href="/shop" className="block text-center text-sm underline underline-offset-4">Continue shopping</Link>
          </aside>
        </div>
      )}
      {upsells.length > 0 && (
        <section className="mt-16">
          <h2 className="h-display mb-6 text-2xl">Complete your look</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">{upsells.map((u) => <QuickAddCard key={u.id} item={u} />)}</div>
        </section>
      )}
    </div>
  );
}
