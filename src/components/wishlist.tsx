"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import { addWishlistItem, removeWishlistItem } from "./wishlist-actions";

const KEY = "kotare.wishlist.v1";
const EMAIL_KEY = "kotare.wishlist.email";

interface Ctx { ids: string[]; has: (id: string) => boolean; toggle: (id: string) => void; email: string | null; setEmail: (e: string) => void; ready: boolean }
const WishlistContext = createContext<Ctx | null>(null);

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const [ids, setIds] = useState<string[]>([]);
  const [email, setEmailState] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      setIds(JSON.parse(localStorage.getItem(KEY) ?? "[]").filter((x: unknown) => typeof x === "string").slice(0, 100));
      setEmailState(localStorage.getItem(EMAIL_KEY));
    } catch { /* ignore */ }
    setReady(true);
  }, []);
  const toggle = useCallback((id: string) => {
    setIds((cur) => {
      const on = !cur.includes(id);
      const next = on ? [id, ...cur].slice(0, 100) : cur.filter((x) => x !== id);
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
      const e = localStorage.getItem(EMAIL_KEY);
      if (e) void (on ? addWishlistItem(e, id) : removeWishlistItem(e, id)).catch(() => {});
      return next;
    });
  }, []);
  const setEmail = (e: string) => { setEmailState(e); try { localStorage.setItem(EMAIL_KEY, e); } catch { /* ignore */ } };
  const value = useMemo(() => ({ ids, has: (id: string) => ids.includes(id), toggle, email, setEmail, ready }), [ids, toggle, email, ready]);
  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const c = useContext(WishlistContext);
  if (!c) throw new Error("useWishlist outside WishlistProvider");
  return c;
}

export function WishlistHeart({ productId, name, className, large }: { productId: string; name: string; className?: string; large?: boolean }) {
  const w = useContext(WishlistContext);
  if (!w) return null;
  const on = w.has(productId);
  return (
    <button type="button" aria-pressed={on} aria-label={on ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); w.toggle(productId); }}
      className={cn("grid place-items-center rounded-full bg-white/90 text-ink shadow-sm transition hover:scale-105", large ? "size-12 border border-line" : "size-9", className)}>
      <Heart className={cn(large ? "size-5" : "size-4", on && "fill-spark text-spark")} aria-hidden />
    </button>
  );
}

export function WishlistCount() {
  const w = useContext(WishlistContext);
  if (!w?.ready || !w.ids.length) return null;
  return <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-spark text-[10px] font-bold text-ink">{w.ids.length}</span>;
}
