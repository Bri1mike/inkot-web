"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { BellRing, Heart, Loader2 } from "lucide-react";
import { useWishlist } from "@/components/wishlist";
import { getWishlistProducts, saveWishlistEmail } from "@/components/wishlist-actions";
import { ProductImage } from "@/components/product-image";
import { WishlistHeart } from "@/components/wishlist";
import { formatGHS } from "@/lib/money";
import type { ProductWithRelations } from "@/lib/types";

export function WishlistView() {
  const w = useWishlist();
  const [products, setProducts] = useState<ProductWithRelations[] | null>(null);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();

  useEffect(() => {
    if (!w.ready) return;
    if (!w.ids.length) { setProducts([]); return; }
    void getWishlistProducts(w.ids).then((rows) => {
      const list = rows as unknown as ProductWithRelations[];
      setProducts(w.ids.map((id) => list.find((p) => p.id === id)).filter(Boolean) as ProductWithRelations[]);
    });
  }, [w.ready, w.ids]);

  if (!w.ready || products === null) return <p className="flex items-center gap-2 text-muted"><Loader2 className="size-4 animate-spin" />Loading your wishlist…</p>;

  return (
    <div>
      <h1 className="h-display text-4xl">Wishlist</h1>
      <p className="mt-2 text-muted">{products.length ? `${products.length} saved ${products.length === 1 ? "piece" : "pieces"}. Saved on this device.` : "Tap the heart on any piece to save it here."}</p>

      {products.length > 0 && (
        <div className="mt-6 rounded-2xl bg-paper p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div className="flex gap-3">
            <BellRing className="mt-0.5 size-5 shrink-0 text-flame" aria-hidden />
            <div>
              <p className="font-semibold">{w.email ? "Sale alerts are on" : "Get an email when these go on sale"}</p>
              <p className="text-sm text-muted">{w.email ? <>We&apos;ll email <b className="text-ink">{w.email}</b> if a saved piece drops in price.</> : "No spam: only price drops on pieces you saved."}</p>
            </div>
          </div>
          {!w.email && (
            <form className="mt-4 flex gap-2 sm:mt-0 sm:w-96"
              onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveWishlistEmail(email, w.ids); if (r.ok) { w.setEmail(email.trim().toLowerCase()); setMsg(null); } else setMsg(r.error ?? "Something went wrong."); }); }}>
              <label htmlFor="wl-email" className="sr-only">Email</label>
              <input id="wl-email" type="email" required placeholder="Your email" className="input flex-1" value={email} onChange={(e) => setEmail(e.target.value)} />
              <button className="btn-primary" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Alert me</button>
            </form>
          )}
          {msg && <p className="mt-2 text-sm text-danger" role="alert">{msg}</p>}
        </div>
      )}

      {products.length ? (
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
          {products.map((p) => {
            const img = [...p.product_media].sort((a, b) => a.sort_order - b.sort_order).find((m) => m.kind === "image");
            return (
              <div key={p.id} className="relative">
                <Link href={`/product/${p.slug}`} className="group block">
                  <ProductImage src={img?.url} alt={p.name} className="aspect-[4/5] rounded-2xl" />
                  <p className="mt-3 text-sm font-semibold group-hover:underline">{p.name}</p>
                  <p className="text-sm"><span className="font-semibold">{formatGHS(p.price_pesewas)}</span>
                    {p.compare_at_pesewas && p.compare_at_pesewas > p.price_pesewas && <span className="ml-2 text-muted line-through">{formatGHS(p.compare_at_pesewas)}</span>}</p>
                </Link>
                <WishlistHeart productId={p.id} name={p.name} className="absolute right-3 top-3" />
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card mt-8 p-12 text-center">
          <Heart className="mx-auto size-8 text-muted" aria-hidden />
          <p className="mt-3 font-semibold">Nothing saved yet</p>
          <Link href="/shop" className="btn-primary mt-6">Start browsing</Link>
        </div>
      )}
    </div>
  );
}
