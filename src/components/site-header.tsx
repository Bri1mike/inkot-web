"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, ChevronDown, Heart, Menu, Search, ShoppingBag, User, X } from "lucide-react";
import { WishlistCount } from "./wishlist";
import { Logo, type Brand } from "./logo";
import { DepartmentSwitch, useActiveDept } from "./department-switch";
import type { MegaMenu, MenuLink, NavLink, Theme } from "@/lib/site-types";
import { DEPTS, DEPT_LABEL, type Dept } from "@/lib/department";
import { useCart } from "./cart-provider";
import { cn } from "@/lib/utils";

type OpenKey = Dept | `nav-${number}` | null;

/** Closes open menus whenever the page or its query changes. */
function RouteWatcher({ onChange }: { onChange: () => void }) {
  const path = usePathname();
  const sp = useSearchParams();
  const key = `${path}?${sp.toString()}`;
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } onChange(); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function Badge({ text }: { text?: string }) {
  return text ? <span className="badge bg-spark/15 text-[10px] text-spark-ink">{text}</span> : null;
}

/** Full-width dropdown under the Women / Men tabs (desktop). */
function MegaPanel({ dept, menu, onClose }: { dept: Dept; menu: MegaMenu; onClose: () => void }) {
  const promo = menu.promo?.enabled && menu.promo.title ? menu.promo : null;
  return (
    <div className="container-x grid gap-10 py-8" style={{ gridTemplateColumns: `repeat(${Math.max(menu.columns.length, 1)}, minmax(0, 1fr))${promo ? " 280px" : ""}` }}>
      {menu.columns.map((col, i) => (
        <div key={i}>
          {col.href
            ? <Link href={col.href} onClick={onClose} className="mb-3 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-widest text-ink hover:text-flame">{col.title}<ArrowRight className="size-3" /></Link>
            : <p className="mb-3 text-xs font-bold uppercase tracking-widest text-ink">{col.title}</p>}
          <ul className="space-y-2.5">
            {col.links.map((l, j) => (
              <li key={j}><Link href={l.href} onClick={onClose} className="flex items-center gap-2 text-sm text-ink/75 transition hover:text-ink hover:underline">{l.label}<Badge text={l.badge} /></Link></li>
            ))}
          </ul>
        </div>
      ))}
      {promo && (
        <Link href={promo.href || `/${dept}`} onClick={onClose} className="group relative flex min-h-48 flex-col justify-end overflow-hidden rounded-2xl bg-ink p-5 text-white">
          {promo.imageUrl && <Image src={promo.imageUrl} alt="" fill sizes="280px" className="object-cover opacity-70 transition duration-500 group-hover:scale-105" />}
          <span className="relative font-display text-xl font-bold">{promo.title}</span>
          {promo.text && <span className="relative mt-1 text-sm text-white/80">{promo.text}</span>}
          <span className="relative mt-3 inline-flex items-center gap-1 text-sm font-semibold text-spark">Find out more <ArrowRight className="size-4" /></span>
        </Link>
      )}
    </div>
  );
}

/** Expandable section in the mobile menu. */
function MobileGroup({ title, href, children, large }: { title: string; href: string; children: React.ReactNode; large?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="flex items-center justify-between">
        <Link href={href} className={cn("font-display font-bold", large ? "text-2xl" : "text-xl")}>{title}</Link>
        <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} ${title} menu`} className="-mr-2 p-2">
          <ChevronDown className={cn("size-5 transition", open && "rotate-180")} />
        </button>
      </div>
      {open && <div className="mt-3 space-y-4 border-l-2 border-line pl-4">{children}</div>}
    </div>
  );
}

function MobileLinks({ links }: { links: MenuLink[] }) {
  return (
    <ul className="space-y-2.5">
      {links.map((l, i) => <li key={i}><Link href={l.href} className="flex items-center gap-2 text-sm text-ink/80">{l.label}<Badge text={l.badge} /></Link></li>)}
    </ul>
  );
}

export function SiteHeader({ nav, menus, brand, announcement }: {
  nav: NavLink[]; menus: Theme["menus"]; brand: Brand; announcement: { enabled: boolean; text: string; href: string };
}) {
  const { count, open, ready } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [openKey, setOpenKey] = useState<OpenKey>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeDept = useActiveDept();
  const router = useRouter();

  const hasMenu = (d: Dept) => (menus?.[d]?.columns?.length ?? 0) > 0;
  const show = (k: OpenKey, delay = 90) => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setOpenKey(k), delay); };
  const hide = () => show(null, 160);
  const closeAll = () => { if (timer.current) clearTimeout(timer.current); setOpenKey(null); setMenuOpen(false); setSearchOpen(false); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenKey(null); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); if (timer.current) clearTimeout(timer.current); };
  }, []);

  const openDept = openKey === "women" || openKey === "men" ? openKey : null;
  // The mobile menu is rendered at the end of <body>: the header's backdrop blur would otherwise trap a fixed panel inside it.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur" onMouseLeave={hide}>
      <Suspense fallback={null}><RouteWatcher onChange={closeAll} /></Suspense>
      {announcement.enabled && announcement.text && (
        <div className="bg-ink px-4 py-2 text-center text-xs font-medium text-white">
          {announcement.href ? <Link href={announcement.href} className="hover:underline">{announcement.text}</Link> : announcement.text}
        </div>
      )}
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <div className="flex h-full items-center gap-3">
          <button className="-ml-2 p-2 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <Link href="/" aria-label={`${brand.name} home`} onMouseEnter={hide}><Logo brand={brand} /></Link>
          <DepartmentSwitch className="ml-1 hidden sm:flex lg:hidden" />
          {/* Desktop: Women / Men tabs that open a dropdown on hover or focus. */}
          <nav aria-label="Department" className="ml-1 hidden h-full items-center lg:flex">
            <div className="flex items-center rounded-full bg-paper p-0.5">
              {DEPTS.map((d) => (
                <Link key={d} href={`/${d}`}
                  aria-current={activeDept === d ? "page" : undefined}
                  aria-expanded={hasMenu(d) ? openDept === d : undefined}
                  aria-haspopup={hasMenu(d) ? "true" : undefined}
                  onMouseEnter={() => (hasMenu(d) ? show(d) : hide())}
                  onFocus={() => hasMenu(d) && show(d, 0)}
                  className={cn("flex items-center gap-1 rounded-full px-4 py-1 text-sm font-semibold transition",
                    activeDept === d ? "bg-ink text-white" : openDept === d ? "bg-white text-ink shadow-sm" : "text-ink/70 hover:text-ink")}>
                  {DEPT_LABEL[d]}{hasMenu(d) && <ChevronDown className={cn("size-3.5 transition", openDept === d && "rotate-180")} />}
                </Link>
              ))}
            </div>
          </nav>
        </div>

        <nav className="hidden h-full items-center gap-8 lg:flex" aria-label="Main">
          {nav.map((item, i) => {
            const key = `nav-${i}` as const;
            const kids = item.children?.filter((c) => c.label) ?? [];
            return (
              <div key={item.href + i} className="relative flex h-full items-center" onMouseEnter={() => (kids.length ? show(key) : hide())}>
                <Link href={item.href} onFocus={() => kids.length && show(key, 0)}
                  aria-expanded={kids.length ? openKey === key : undefined} aria-haspopup={kids.length ? "true" : undefined}
                  className="flex items-center gap-1.5 text-sm font-medium text-ink/80 transition hover:text-ink">
                  {item.label}<Badge text={item.badge} />
                  {kids.length > 0 && <ChevronDown className={cn("size-3.5 transition", openKey === key && "rotate-180")} />}
                </Link>
                {kids.length > 0 && openKey === key && (
                  <div className="absolute left-1/2 top-full z-50 min-w-52 -translate-x-1/2 rounded-b-xl border border-t-0 border-line bg-white py-2 shadow-lg">
                    {kids.map((c, j) => (
                      <Link key={j} href={c.href} onClick={closeAll} className="flex items-center gap-2 px-4 py-2 text-sm text-ink/80 hover:bg-paper hover:text-ink">{c.label}<Badge text={c.badge} /></Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="flex items-center gap-1" onMouseEnter={hide}>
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

      {openDept && hasMenu(openDept) && (
        <div className="absolute inset-x-0 top-full hidden border-b border-line bg-white shadow-xl lg:block" onMouseEnter={() => show(openDept, 0)}
          role="region" aria-label={`${DEPT_LABEL[openDept]} menu`}>
          <MegaPanel dept={openDept} menu={menus[openDept]} onClose={closeAll} />
        </div>
      )}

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

      {mounted && createPortal(
      <div className={cn("fixed inset-0 z-50 lg:hidden", menuOpen ? "" : "pointer-events-none")}>
        <div className={cn("absolute inset-0 bg-ink/40 transition-opacity", menuOpen ? "opacity-100" : "opacity-0")} onClick={() => setMenuOpen(false)} />
        <div className={cn("absolute inset-y-0 left-0 flex w-80 max-w-[85%] flex-col bg-white transition-transform", menuOpen ? "translate-x-0" : "-translate-x-full")}>
          <div className="flex items-center justify-between p-6 pb-4">
            <Logo brand={brand} />
            <button onClick={() => setMenuOpen(false)} aria-label="Close menu"><X className="size-5" /></button>
          </div>
          <nav className="flex-1 space-y-5 overflow-y-auto px-6 pb-8">
            {DEPTS.map((d) => hasMenu(d) ? (
              <MobileGroup key={d} title={DEPT_LABEL[d]} href={`/${d}`} large>
                {menus[d].columns.map((col, i) => (
                  <div key={i}>
                    {col.href
                      ? <Link href={col.href} className="mb-2 block text-xs font-bold uppercase tracking-widest">{col.title}</Link>
                      : <p className="mb-2 text-xs font-bold uppercase tracking-widest">{col.title}</p>}
                    <MobileLinks links={col.links} />
                  </div>
                ))}
              </MobileGroup>
            ) : <Link key={d} href={`/${d}`} className="block font-display text-2xl font-bold">{DEPT_LABEL[d]}</Link>)}
            <hr className="border-line" />
            {nav.map((item, i) => (item.children?.length ? (
              <MobileGroup key={i} title={item.label} href={item.href}><MobileLinks links={item.children} /></MobileGroup>
            ) : (
              <Link key={i} href={item.href} className="flex items-center gap-2 font-display text-xl font-bold">{item.label}<Badge text={item.badge} /></Link>
            )))}
            <hr className="border-line" />
            <div className="flex flex-col gap-4">
              <Link href="/wishlist" className="text-sm">Wishlist</Link>
              <Link href="/account" className="text-sm">My account</Link>
              <Link href="/track" className="text-sm">Track an order</Link>
              <Link href="/help/size-guide" className="text-sm">Size guide</Link>
            </div>
          </nav>
        </div>
      </div>,
        document.body,
      )}
    </header>
  );
}
