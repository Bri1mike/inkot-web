import Link from "next/link";
import { Boxes, ClipboardCheck, PackageCheck, Search, ShoppingBag, Truck, Undo2, PackageOpen, Home, Tag } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import type { Permission } from "@/lib/permissions";
import { ScanHeader } from "./scan-header";

export const dynamic = "force-dynamic";

const TOOLS: { href: string; label: string; text: string; icon: typeof Boxes; perms: Permission[]; accent?: boolean }[] = [
  { href: "/scan/sale", label: "New sale", text: "Shop, WhatsApp, phone or social sale", icon: ShoppingBag, perms: ["sales"], accent: true },
  { href: "/scan/pack", label: "Pack order", text: "Scan the order, then every item", icon: PackageCheck, perms: ["scanner", "orders"] },
  { href: "/scan/dispatch", label: "Dispatch", text: "Scan parcels as they leave", icon: Truck, perms: ["scanner", "orders"] },
  { href: "/scan/deliver", label: "Delivered / collected", text: "Confirm handover, collect cash", icon: ClipboardCheck, perms: ["scanner", "orders"] },
  { href: "/scan/returns", label: "Returns", text: "Take items back into stock", icon: Undo2, perms: ["scanner", "orders"] },
  { href: "/scan/receive", label: "Receive stock", text: "Scan a supplier delivery in", icon: PackageOpen, perms: ["purchasing"] },
  { href: "/scan/count", label: "Stock count", text: "Count shelves by scanning", icon: Boxes, perms: ["inventory"] },
  { href: "/scan/lookup", label: "Look up item", text: "Stock, price and shelf", icon: Search, perms: ["sales", "scanner", "orders", "inventory", "purchasing", "catalog"] },
];

export default async function ScanHome() {
  const { profile, can, perms } = await requireStaff();
  const tools = TOOLS.filter((t) => t.perms.some((p) => can(p)));
  return (
    <>
      <ScanHeader title="KOTARE Scanner" back={null}
        right={<Link href="/admin" className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-xs"><Home className="size-3.5" />Admin</Link>} />
      <div className="mx-auto max-w-md space-y-4 p-4">
        <p className="text-sm text-muted">Signed in as <span className="font-semibold text-ink">{profile.full_name || profile.email}</span></p>
        {tools.length === 0 ? (
          <div className="rounded-2xl border border-line bg-white p-6 text-sm text-muted">
            You don&apos;t have scanner access yet. Ask an admin to give you <b>Phone scanner</b> or <b>Offline sales</b> on the Team page.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {tools.map((t) => (
              <Link key={t.href} href={t.href}
                className={`flex min-h-32 flex-col justify-between rounded-2xl p-4 transition active:scale-[0.98] ${t.accent ? "col-span-2 bg-flame text-white" : "border border-line bg-white"}`}>
                <t.icon className={`size-6 ${t.accent ? "" : "text-flame"}`} />
                <span><span className="block font-bold">{t.label}</span><span className={`block text-xs ${t.accent ? "text-white/80" : "text-muted"}`}>{t.text}</span></span>
              </Link>
            ))}
          </div>
        )}
        {(can("catalog") || can("inventory")) && (
          <Link href="/admin/labels" className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4 text-sm">
            <Tag className="size-5 text-flame" /><span><b>Print product stickers</b><span className="block text-xs text-muted">Best on a computer with a label printer</span></span>
          </Link>
        )}
        <p className="text-center text-xs text-muted">Tip: add this page to your home screen for one-tap scanning. {perms.length === 0 && ""}</p>
      </div>
    </>
  );
}
