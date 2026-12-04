"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

export function DesignTabs() {
  const path = usePathname();
  if (/^\/admin\/design\/pages\/[^/]+/.test(path)) return null; // the page builder has its own toolbar
  const tabs = [{ href: "/admin/design", label: "Theme" }, { href: "/admin/design/pages", label: "Pages" }, { href: "/admin/design/subscribers", label: "Subscribers" }];
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight">Website design</h1>
        <p className="mt-1 text-sm text-muted">Change your logo, colours, fonts and text, and build pages from ready-made sections.</p>
      </div>
      <div className="flex items-center gap-3">
        <div className="inline-flex rounded-lg border border-line bg-white p-0.5">
          {tabs.map((t) => (
            <Link key={t.href} href={t.href}
              className={cn("rounded-md px-4 py-1.5 text-sm font-medium", (t.href === "/admin/design" ? path === t.href : path.startsWith(t.href)) ? "bg-ink text-white" : "text-muted hover:text-ink")}>
              {t.label}
            </Link>
          ))}
        </div>
        <a href="/" target="_blank" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">View store<ExternalLink className="size-3.5" /></a>
      </div>
    </div>
  );
}
