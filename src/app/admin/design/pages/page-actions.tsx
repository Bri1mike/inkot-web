"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { PAGE_TEMPLATES } from "@/lib/site-sections";
import { createPage, deletePage } from "../actions";
import { field, Label } from "../ui";
import { cn } from "@/lib/utils";

const slugify = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

export function NewPageButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [template, setTemplate] = useState("campaign");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await createPage({ title, slug, template });
      if (res.error) setError(res.error);
      else router.push(`/admin/design/pages/${res.id}`);
    });
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-primary btn-sm"><Plus className="size-4" />New page</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" onClick={() => setOpen(false)}>
          <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">New page</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close"><X className="size-5" /></button>
            </div>
            <div><Label>Page name</Label>
              <input autoFocus required className={field} value={title} placeholder="e.g. Easter sale"
                onChange={(e) => { setTitle(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }} /></div>
            <div><Label help="Lowercase letters, numbers and dashes.">Web address</Label>
              <div className="flex items-center rounded-lg border border-line bg-paper pl-3 text-sm text-muted">/pages/
                <input required className="w-full rounded-r-lg border-0 bg-white px-2 py-2 text-ink focus:outline-none" value={slug}
                  onChange={(e) => { setSlugTouched(true); setSlug(slugify(e.target.value)); }} /></div></div>
            <div><Label>Start from</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {PAGE_TEMPLATES.map((t) => (
                  <button key={t.key} type="button" onClick={() => setTemplate(t.key)}
                    className={cn("rounded-lg border p-3 text-left text-sm hover:border-ink", template === t.key ? "border-ink bg-paper" : "border-line")}>
                    <span className="block font-semibold">{t.label}</span>
                    <span className="text-xs text-muted">{t.kind === "landing" ? "Landing page" : "Standard page"} · {t.sections.length} sections</span>
                  </button>
                ))}
              </div></div>
            {error && <p className="text-sm text-flame">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="btn-outline btn-sm">Cancel</button>
              <button disabled={pending} className="btn-primary btn-sm">{pending && <Loader2 className="size-3.5 animate-spin" />}Create page</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

export function PageRowActions({ id, isHome, title }: { id: string; isHome: boolean; title: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center justify-end gap-2">
      <Link href={`/admin/design/pages/${id}`} className="btn-outline btn-sm">Edit</Link>
      {!isHome && (
        <button disabled={pending} aria-label={`Delete ${title}`} title="Delete page"
          onClick={() => { if (confirm(`Delete “${title}”? This can't be undone.`)) start(async () => { const r = await deletePage(id); if (r.error) alert(r.error); router.refresh(); }); }}
          className="p-2 text-muted hover:text-flame">{pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}</button>
      )}
    </div>
  );
}
