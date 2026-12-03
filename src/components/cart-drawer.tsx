"use client";
import Link from "next/link";
import { Minus, Plus, Trash2, X } from "lucide-react";
import { useCart } from "./cart-provider";
import { useSiteText } from "./site-text";
import { ProductImage } from "./product-image";
import { QuickAddCard } from "./quick-add";
import { FreeDeliveryBar } from "./free-delivery-bar";
import { useRecommendations } from "./use-recommendations";
import { formatGHS } from "@/lib/money";
import { cn } from "@/lib/utils";

export function CartDrawer() {
  const t = useSiteText();
  const { lines, isOpen, close, setQuantity, remove, subtotal } = useCart();
  const recs = useRecommendations(lines.map((l) => l.productId), isOpen && lines.length > 0);
  const upsells = recs.items.filter((i) => !lines.some((l) => l.productId === i.id)).slice(0, 3);
  return (
    <div className={cn("fixed inset-0 z-50", isOpen ? "" : "pointer-events-none")} aria-hidden={!isOpen}>
      <div className={cn("absolute inset-0 bg-ink/40 transition-opacity", isOpen ? "opacity-100" : "opacity-0")} onClick={close} />
      <aside className={cn("absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white transition-transform",
        isOpen ? "translate-x-0" : "translate-x-full")} aria-label="Shopping bag">
        <div className="flex items-center justify-between border-b border-line px-6 py-5">
          <h2 className="font-display text-lg font-bold">Your bag</h2>
          <button onClick={close} aria-label="Close bag"><X className="size-5" /></button>
        </div>
        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <p className="text-muted">{t.emptyBag}</p>
            <Link href="/shop" onClick={close} className="btn-primary">Start shopping</Link>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto">
            <div className="px-6 pt-4"><FreeDeliveryBar subtotal={subtotal} threshold={recs.freeDeliveryThreshold} /></div>
            <ul className="divide-y divide-line px-6">
              {lines.map((l) => (
                <li key={l.variantId} className="flex gap-4 py-5">
                  <Link href={`/product/${l.slug}`} onClick={close} className="shrink-0">
                    <ProductImage src={l.image} alt={l.name} className="h-24 w-20 rounded-lg" sizes="80px" />
                  </Link>
                  <div className="flex flex-1 flex-col">
                    <div className="flex justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{l.name}</p>
                        <p className="text-xs text-muted">{l.variantLabel}</p>
                      </div>
                      <p className="text-sm font-semibold">{formatGHS(l.unitPrice * l.quantity)}</p>
                    </div>
                    <div className="mt-auto flex items-center justify-between">
                      <div className="flex items-center rounded-full border border-line">
                        <button className="p-2" onClick={() => setQuantity(l.variantId, l.quantity - 1)} aria-label="Decrease"><Minus className="size-3" /></button>
                        <span className="w-6 text-center text-sm">{l.quantity}</span>
                        <button className="p-2 disabled:opacity-30" disabled={l.quantity >= l.maxQuantity}
                          onClick={() => setQuantity(l.variantId, l.quantity + 1)} aria-label="Increase"><Plus className="size-3" /></button>
                      </div>
                      <button onClick={() => remove(l.variantId)} className="text-muted hover:text-ink" aria-label="Remove"><Trash2 className="size-4" /></button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            {upsells.length > 0 && (
              <div className="border-t border-line bg-paper/50 px-6 py-5">
                <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted">Complete your look</p>
                <div className="space-y-4">{upsells.map((u) => <QuickAddCard key={u.id} item={u} compact />)}</div>
              </div>
            )}
            </div>
            <div className="space-y-4 border-t border-line p-6">
              <div className="flex justify-between text-sm"><span>Subtotal</span><span className="font-semibold">{formatGHS(subtotal)}</span></div>
              <p className="text-xs text-muted">Delivery calculated at checkout.</p>
              <Link href="/checkout" onClick={close} className="btn-accent w-full">{t.checkoutButton}</Link>
              <Link href="/cart" onClick={close} className="btn-outline w-full">View bag</Link>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
