import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Home, Megaphone, FileText, Users } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { NewPageButton, PageRowActions } from "./page-actions";

export const metadata: Metadata = { title: "Pages" };
export const dynamic = "force-dynamic";

const KIND = { home: { label: "Home page", icon: Home }, department: { label: "Department", icon: Users }, page: { label: "Page", icon: FileText }, landing: { label: "Landing page", icon: Megaphone } } as const;

export default async function DesignPagesList() {
  const { sb } = await requireStaff({ perm: "design" });
  const { data } = await sb.from("pages").select("id, slug, title, kind, status, updated_at, published_at, page_drafts(updated_at)").order("kind").order("title");
  const order = (k: string) => (k === "home" ? 0 : k === "department" ? 1 : 2);
  const pages = (data ?? []).sort((a, b) => order(a.kind) - order(b.kind));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Pages live at <span className="font-mono text-ink">/pages/address</span>. Add them to your menu under Theme → Header &amp; footer.</p>
        <NewPageButton />
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-paper/60 text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="px-4 py-3">Page</th><th className="hidden px-4 py-3 sm:table-cell">Type</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {pages.map((p) => {
              const k = KIND[p.kind as keyof typeof KIND] ?? KIND.page;
              const url = p.kind === "home" ? "/" : p.kind === "department" ? `/${p.slug}` : `/pages/${p.slug}`;
              const draft = Array.isArray(p.page_drafts) ? p.page_drafts.length > 0 : Boolean(p.page_drafts);
              return (
                <tr key={p.id} className="hover:bg-paper/40">
                  <td className="px-4 py-3">
                    <Link href={`/admin/design/pages/${p.id}`} className="font-semibold hover:underline">{p.title}</Link>
                    <a href={url} target="_blank" className="mt-0.5 flex items-center gap-1 font-mono text-xs text-muted hover:text-ink">{url}<ExternalLink className="size-3" /></a>
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell"><span className="inline-flex items-center gap-1.5 text-muted"><k.icon className="size-4" />{k.label}</span></td>
                  <td className="px-4 py-3">
                    <span className={`badge ${p.status === "published" ? "bg-olive/10 text-olive" : "bg-ink/5 text-muted"}`}>{p.status === "published" ? "Live" : "Draft"}</span>
                    {draft && <span className="badge ml-1 bg-flame/10 text-flame">Unpublished changes</span>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <PageRowActions id={p.id} isHome={p.kind === "home" || p.kind === "department"} title={p.title} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
