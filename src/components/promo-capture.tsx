"use client";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { PROMO_STORAGE_KEY } from "@/lib/discounts";

/** Remembers ?promo=CODE from email links so checkout can fill it in. */
export function PromoCapture() {
  const params = useSearchParams();
  useEffect(() => {
    const code = params.get("promo");
    if (code && /^[A-Za-z0-9][A-Za-z0-9-]{2,29}$/.test(code)) {
      try { localStorage.setItem(PROMO_STORAGE_KEY, code.toUpperCase()); } catch { /* ignore */ }
    }
  }, [params]);
  return null;
}
