"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Boxes, ClipboardList, History, Package, Settings, ShoppingCart, Truck } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin", label: "Dashboard", icon: BarChart3, exact: true },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCart },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/inventory", label: "Inventory", icon: Boxes, exact: true },
  { href: "/admin/inventory/movements", label: "Stock ledger", icon: History },
  { href: "/admin/purchasing", label: "Purchasing", icon: Truck },
  { href: "/admin/stock-take", label: "Stock take", icon: ClipboardList },
];

export function AdminNav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  const items = isAdmin ? [...ITEMS, { href: "/admin/settings", label: "Settings", icon: Settings }] : ITEMS;
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:pb-0">
      {items.map(({ href, label, icon: Icon, ...rest }) => {
        const active = "exact" in rest && rest.exact ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href}
            className={cn("flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition",
              active ? "bg-white/10 font-semibold text-white" : "text-white/60 hover:bg-white/5 hover:text-white")}>
            <Icon className={cn("size-4", active && "text-flame")} />{label}
          </Link>
        );
      })}
    </nav>
  );
}
