import Link from "next/link";
import { Logo } from "./logo";
import { env } from "@/lib/env";

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-ink text-white">
      <div className="container-x grid gap-10 py-16 md:grid-cols-4">
        <div className="space-y-4">
          <Logo inverted />
          <p className="max-w-xs text-sm text-white/60">Style Within Reach. Affordable, contemporary fashion — seen on video, delivered across Ghana.</p>
        </div>
        <div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-white/40">Shop</p>
          <ul className="space-y-2 text-sm text-white/80">
            <li><Link href="/shop?sort=new">New arrivals</Link></li>
            <li><Link href="/shop">All products</Link></li>
            <li><Link href="/collections">Collections</Link></li>
            <li><Link href="/create">INKOT Create</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-white/40">Help</p>
          <ul className="space-y-2 text-sm text-white/80">
            <li><Link href="/track">Track your order</Link></li>
            <li><Link href="/help/size-guide">Size guide</Link></li>
            <li><Link href="/help/delivery">Delivery</Link></li>
            <li><Link href="/help/returns">Returns & refunds</Link></li>
            {env.whatsapp && <li><a href={`https://wa.me/${env.whatsapp}`} target="_blank" rel="noreferrer">WhatsApp us</a></li>}
          </ul>
        </div>
        <div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-white/40">Company</p>
          <ul className="space-y-2 text-sm text-white/80">
            <li><Link href="/help/about">About INKOT</Link></li>
            <li><Link href="/help/terms">Terms</Link></li>
            <li><Link href="/help/privacy">Privacy</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col justify-between gap-2 py-6 text-xs text-white/40 sm:flex-row">
          <p>© {new Date().getFullYear()} INKOT. All rights reserved.</p>
          <p>Secure payments by Paystack · Mobile Money · Visa · Mastercard</p>
        </div>
      </div>
    </footer>
  );
}
