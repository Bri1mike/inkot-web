"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BarChart3, Boxes, ClipboardList, History, LayoutGrid, Package, Palette, ScanLine, Tag, Settings, ShoppingCart, Truck, Users, Inbox, BadgePercent, Star, GraduationCap, Camera, Download } from "lucide-react";
import type { Permission } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const ITEMS: { href: string; label: string; icon: typeof BarChart3; exact?: boolean; perm?: Permission; anyOf?: Permission[] }[] = [
  { href: "/admin", label: "Dashboard", icon: BarChart3, exact: true },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCart, perm: "orders" },
  { href: "/admin/messages", label: "Messages", icon: Inbox, perm: "orders" },
  { href: "/admin/reviews", label: "Reviews", icon: Star, perm: "catalog" },
  { href: "/scan", label: "Phone scanner", icon: ScanLine, anyOf: ["sales", "scanner", "orders", "inventory", "purchasing"] },
  { href: "/admin/products", label: "Products", icon: Package, perm: "catalog" },
  { href: "/admin/imports", label: "Import products", icon: Download, perm: "catalog" },
  { href: "/admin/collections", label: "Collections", icon: LayoutGrid, perm: "catalog" },
  { href: "/admin/inventory", label: "Inventory", icon: Boxes, exact: true, perm: "inventory" },
  { href: "/admin/inventory/movements", label: "Stock ledger", icon: History, perm: "inventory" },
  { href: "/admin/labels", label: "Product stickers", icon: Tag, anyOf: ["catalog", "inventory", "purchasing"] },
  { href: "/admin/stock-take", label: "Stock take", icon: ClipboardList, perm: "inventory" },
  { href: "/admin/purchasing", label: "Purchasing", icon: Truck, perm: "purchasing" },
  { href: "/admin/design", label: "Website design", icon: Palette, perm: "design" },
  { href: "/admin/team", label: "Team", icon: Users, perm: "team" },
  { href: "/admin/activity", label: "Activity log", icon: Activity, perm: "team" },
  { href: "/admin/discounts", label: "Discounts", icon: BadgePercent, perm: "settings" },
  { href: "/admin/students", label: "Students", icon: GraduationCap, perm: "settings" },
  { href: "/admin/models", label: "Model applications", icon: Camera, perm: "design" },
  { href: "/admin/settings", label: "Settings", icon: Settings, perm: "settings" },
];

export function AdminNav({ perms }: { perms: Permission[] }) {
  const path = usePathname();
  const items = ITEMS.filter((i) => (!i.perm || perms.includes(i.perm)) && (!i.anyOf || i.anyOf.some((p) => perms.includes(p))));
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:pb-0">
      {items.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? path === href : path.startsWith(href);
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
