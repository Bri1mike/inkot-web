import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/server";
import { cn, formatDate } from "@/lib/utils";
import { ApplicationControls } from "./application-controls";
import type { ModelStatus } from "./actions";

export const metadata: Metadata = { title: "Model applications" };
export const dynamic = "force-dynamic";

type App = {
  id: string; full_name: string; email: string; phone: string; date_of_birth: string; city: string; model_for: string; height_cm: number | null;
  top_size: string | null; bottom_size: string | null; instagram: string | null; tiktok: string | null; experience: string; availability: string | null;
  about: string | null; photos: string[]; status: ModelStatus; notes: string | null; created_at: string;
};

const TABS: [string, string][] = [["new", "New"], ["contacted", "Contacted"], ["shortlisted", "Shortlisted"], ["booked", "Booked"], ["declined", "Not this time"], ["all", "All"]];
const FOR: Record<string, string> = { women: "Womenswear", men: "Menswear", both: "Both" };
const EXP: Record<string, string> = { none: "No experience", some: "Some experience", professional: "Professional" };
const age = (dob: string) => Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 86400_000));
const wa = (p: string) => { const d = p.replace(/\D/g, ""); return `https://wa.me/${d.startsWith("0") ? "233" + d.slice(1) : d}`; };

export default async function ModelsPage({ searchParams }: { searchParams: Promise<{ show?: string; for?: string }> }) {
  const { show, for: forFilter } = await searchParams;
  const filter = TABS.some(([k]) => k === show) ? show! : "new";
  const { sb } = await requireStaff({ perm: "design" });
  let q = sb.from("model_applications").select("*").order("created_at", { ascending: false }).limit(60);
  if (filter !== "all") q = q.eq("status", filter);
  if (forFilter === "women" || forFilter === "men") q = q.in("model_for", [forFilter, "both"]);
  const [{ data }, { data: counts }] = await Promise.all([q, sb.from("model_applications").select("status")]);
  const apps = (data ?? []) as App[];
  const tally = (counts ?? []).reduce<Record<string, number>>((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {});

  // Photos are private: sign short-lived links for this page view only.
  const paths = apps.flatMap((a) => a.photos);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data: urls } = await createAdminClient().storage.from("model-applications").createSignedUrls(paths, 3600);
    (urls ?? []).forEach((u) => { if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl); });
  }
  const href = (k: string, f = forFilter) => `/admin/models?${new URLSearchParams({ ...(k !== "new" && { show: k }), ...(f && { for: f }) })}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Model applications</h1>
        <p className="text-sm text-muted">People who applied on <Link className="underline" href="/model" target="_blank">/model</Link> to appear in KOTARE street shoots. Contact them by WhatsApp or email, then update their status. Applications not taken forward are deleted automatically after 12 months.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map(([k, l]) => (
          <Link key={k} href={href(k)} className={cn("rounded-full border px-4 py-1.5 text-sm font-semibold", filter === k ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink")}>
            {l}{k !== "all" && tally[k] ? ` (${tally[k]})` : ""}
          </Link>
        ))}
        <span className="mx-1 w-px bg-line" />
        {[["", "Everyone"], ["women", "Womenswear"], ["men", "Menswear"]].map(([k, l]) => (
          <Link key={k} href={href(filter, k || undefined)} className={cn("rounded-full border px-4 py-1.5 text-sm", (forFilter ?? "") === k ? "border-flame text-flame" : "border-line bg-white hover:border-ink")}>{l}</Link>
        ))}
      </div>

      {apps.length === 0 && <div className="rounded-xl border border-line bg-white p-10 text-center text-muted">{filter === "new" ? "No new applications. Share kotaregh.com/model on your socials to find faces for your next shoot." : "Nothing here yet."}</div>}

      <div className="space-y-4">
        {apps.map((a) => (
          <article key={a.id} className={cn("rounded-xl border bg-white p-5", a.status === "new" ? "border-flame/40" : "border-line")}>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
                {a.photos.map((p, i) => signed.get(p) ? (
                  <a key={p} href={signed.get(p)} target="_blank" rel="noreferrer" className="block aspect-[3/4] overflow-hidden rounded-lg bg-paper">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={signed.get(p)} alt={`${a.full_name} photo ${i + 1}`} className="size-full object-cover transition hover:scale-105" loading="lazy" />
                  </a>
                ) : <div key={p} className="aspect-[3/4] rounded-lg bg-paper" />)}
              </div>
              <div className="space-y-4">
                <div>
                  <p className="text-lg font-semibold">{a.full_name}</p>
                  <p className="text-sm text-muted">{age(a.date_of_birth)} years · {a.city} · applied {formatDate(a.created_at)}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {[FOR[a.model_for], EXP[a.experience], a.height_cm && `${a.height_cm} cm`, a.top_size && `Top ${a.top_size}`, a.bottom_size && `Bottom ${a.bottom_size}`]
                    .filter(Boolean).map((t) => <span key={String(t)} className="badge bg-paper text-ink">{t}</span>)}
                </div>
                {a.availability && <p className="text-sm"><span className="font-semibold">Free:</span> {a.availability}</p>}
                {a.about && <p className="whitespace-pre-line text-sm leading-relaxed text-muted">{a.about}</p>}
                <div className="flex flex-wrap gap-2 text-sm">
                  <a className="btn-outline btn-sm" href={wa(a.phone)} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />WhatsApp</a>
                  <a className="btn-outline btn-sm" href={`mailto:${a.email}?subject=${encodeURIComponent("Your KOTARE model application")}`}><Mail className="size-4" />{a.email}</a>
                  <a className="btn-outline btn-sm" href={`tel:${a.phone}`}><Phone className="size-4" />{a.phone}</a>
                  {a.instagram && <a className="btn-outline btn-sm" href={`https://instagram.com/${a.instagram}`} target="_blank" rel="noreferrer">Instagram @{a.instagram}</a>}
                  {a.tiktok && <a className="btn-outline btn-sm" href={`https://tiktok.com/@${a.tiktok}`} target="_blank" rel="noreferrer">TikTok @{a.tiktok}</a>}
                </div>
                <ApplicationControls id={a.id} status={a.status} notes={a.notes} />
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
