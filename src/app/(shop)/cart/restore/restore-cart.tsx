"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { PROMO_STORAGE_KEY } from "@/lib/discounts";

export interface RestoreLine { variantId: string; productId: string; slug: string; name: string; variantLabel: string; sku: string; image: string | null; unitPrice: number; quantity: number; maxQuantity: number }

const CART_KEY = "inkot.cart.v1";

export function RestoreCart({ lines, promo }: { lines: RestoreLine[]; promo: string | null }) {
  const [empty, setEmpty] = useState(false);
  useEffect(() => {
    if (!lines.length) { setEmpty(true); return; }
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(lines));
      if (promo) localStorage.setItem(PROMO_STORAGE_KEY, promo);
    } catch { /* ignore */ }
    window.location.replace("/checkout");
  }, [lines, promo]);
  return (
    <div className="container-x max-w-lg py-24 text-center">
      {empty ? (
        <>
          <h1 className="h-display text-3xl">Those pieces have sold out</h1>
          <p className="mt-3 text-muted">Sorry, the items from your bag aren&apos;t available any more. Take a look at what&apos;s new.</p>
          <Link href="/shop?sort=new" className="btn-primary mt-8">Shop new arrivals</Link>
        </>
      ) : (
        <p className="flex items-center justify-center gap-2 text-muted"><Loader2 className="size-5 animate-spin" />Getting your bag ready…</p>
      )}
    </div>
  );
}
