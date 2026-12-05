"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Heart, Menu, Search, ShoppingBag, User, X } from "lucide-react";
import { WishlistCount } from "./wishlist";
import { Logo, type Brand } from "./logo";
import { DepartmentSwitch } from "./department-switch";
import type { NavLink } from "@/lib/site-types";
import { useCart } from "./cart-provider";
import { cn } from "@/lib/utils";



export function SiteHeader({ nav, brand, announcement }: {
  nav: NavLink[]; brand: Brand; announcement: { enabled: boolean; text: string; href: string };
}) {
  const NAV = nav;
  const { count, open, ready } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => { setMenuOpen(false); setSearchOpen(false); }, [pathname]);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur">
      {announcement.enabled && announcement.text && (
        <div className="bg-ink px-4 py-2 text-center text-xs font-medium text-white">
          {announcement.href ? <Link href={announcement.href} className="hover:underline">{announcement.text}</Link> : announcement.text}
        </div>
      )}
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button className="-ml-2 p-2 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <Link href="/" aria-label={`${brand.name} home`}><Logo brand={brand} /></Link>
          <DepartmentSwitch className="ml-1 hidden sm:flex" />
        </div>

        <nav className="hidden items-center gap-8 lg:flex" aria-label="Main">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href}
              className="flex items-center gap-1.5 text-sm font-medium text-ink/80 transition hover:text-ink">
              {item.label}
              {item.badge && <span className="badge bg-spark/15 text-[10px] text-spark-ink">{item.badge}</span>}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <button className="p-2" onClick={() => setSearchOpen((s) => !s)} aria-label="Search"><Search className="size-5" /></button>
          <Link href="/wishlist" className="relative hidden p-2 sm:block" aria-label="Wishlist"><Heart className="size-5" /><WishlistCount /></Link>
          <Link href="/account" className="p-2" aria-label="Account"><User className="size-5" /></Link>
          <button className="relative p-2" onClick={open} aria-label={`Cart, ${count} items`}>
            <ShoppingBag className="size-5" />
            {ready && count > 0 && (
              <span className="absolute right-0.5 top-0.5 flex size-4 items-center justify-center rounded-full bg-spark text-[10px] font-bold text-ink">
                {count}
              </span>
            )}
          </button>
        </div>
      </div>
      <div className="flex justify-center border-t border-line py-2 sm:hidden"><DepartmentSwitch /></div>

      {searchOpen && (
        <div className="border-t border-line bg-white">
          <form className="container-x py-3" onSubmit={(e) => {
            e.preventDefault();
            const q = new FormData(e.currentTarget).get("q");
            router.push(`/shop?q=${encodeURIComponent(String(q ?? ""))}`);
          }}>
            <input name="q" autoFocus className="input" placeholder="Search tees, polos, cargos…" aria-label="Search products" />
          </form>
        </div>
      )}

      <div className={cn("fixed inset-0 z-50 lg:hidden", menuOpen ? "" : "pointer-events-none")}>
        <div className={cn("absolute inset-0 bg-ink/40 transition-opacity", menuOpen ? "opacity-100" : "opacity-0")} onClick={() => setMenuOpen(false)} />
        <div className={cn("absolute inset-y-0 left-0 w-80 max-w-[85%] bg-white p-6 transition-transform", menuOpen ? "translate-x-0" : "-translate-x-full")}>
          <div className="mb-8 flex items-center justify-between">
            <Logo brand={brand} />
            <button onClick={() => setMenuOpen(false)} aria-label="Close menu"><X className="size-5" /></button>
          </div>
          <DepartmentSwitch large className="mb-6 w-fit" />
          <nav className="flex flex-col gap-5">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="font-display text-2xl font-bold">{item.label}</Link>
            ))}
            <hr className="border-line" />
            <Link href="/wishlist" className="text-sm">Wishlist</Link>
            <Link href="/account" className="text-sm">My account</Link>
            <Link href="/track" className="text-sm">Track an order</Link>
            <Link href="/help/size-guide" className="text-sm">Size guide</Link>
          </nav>
        </div>
      </div>
    </header>
  );
}
