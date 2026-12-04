import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/admin";
import { Logo } from "@/components/logo";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · KOTARE Admin" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile, perms, isAdmin } = await requireStaff();
  return (
    <div className="admin-shell min-h-screen bg-paper lg:grid lg:grid-cols-[240px_1fr] lg:bg-[linear-gradient(to_right,#0b0b0b_240px,#f4f4f4_240px)]">
      <aside className="border-b border-line bg-ink text-white lg:sticky lg:top-0 lg:h-screen lg:border-b-0">
        <div className="flex items-center justify-between p-5 lg:block">
          <Link href="/admin" className="flex items-baseline gap-2"><Logo inverted className="text-xl" /><span className="text-xs text-white/40">Admin</span></Link>
          <Link href="/" className="text-xs text-white/50 hover:text-white lg:mt-1 lg:block">View store ↗</Link>
        </div>
        <AdminNav perms={perms} />
        <div className="hidden p-5 text-xs text-white/40 lg:absolute lg:bottom-0 lg:block">
          {profile.full_name || profile.email}<br /><span>{isAdmin ? "Admin" : "Operator"}</span>
          <form action="/auth/signout" method="post"><button className="mt-2 underline">Sign out</button></form>
        </div>
      </aside>
      <main className="min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
