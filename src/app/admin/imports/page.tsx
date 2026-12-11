import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { env } from "@/lib/env";
import { formatGHS } from "@/lib/money";
import { cn, formatDate } from "@/lib/utils";
import { bookmarkletSource } from "@/lib/importer/bookmarklet";
import { SITE_NAMES } from "@/lib/importer/types";
import { aiAvailable } from "@/lib/importer/ai";
import { ButtonCard, ImportRowActions, LinkImporter, PasteBox, SettingsForm } from "./importer-ui";

export const metadata: Metadata = { title: "Import products" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Row = {
  id: string; source_url: string; site: string; method: string; status: string; product_id: string | null; title: string | null; image_url: string | null;
  supplier_price: number | null; supplier_currency: string | null; cost_pesewas: number | null; translated: boolean; notes: string[]; error: string | null; created_at: string;
  product: { status: string; price_pesewas: number; slug: string } | null;
};

export default async function ImportsPage({ searchParams }: { searchParams: Promise<{ paste?: string }> }) {
  const { paste } = await searchParams;
  const { sb } = await requireStaff({ perm: "catalog" });
  const [{ data: s }, { data: rows }, ai] = await Promise.all([
    sb.from("import_settings").select("*").eq("id", true).single(),
    sb.from("product_imports").select("*, product:products(status, price_pesewas, slug)").order("created_at", { ascending: false }).limit(60),
    aiAvailable(),
  ]);
  const imports = (rows ?? []) as unknown as Row[];
  const button = s ? bookmarkletSource(env.siteUrl || "https://www.kotaregh.com", s.button_token) : "";
  const money = (n: number | null, cur: string | null) => n == null ? "—" : `${cur ?? ""} ${Number(n).toLocaleString("en-GB", { maximumFractionDigits: 2 })}`.trim();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Import products</h1>
        <p className="text-sm text-muted">Bring in products from AliExpress, 1688 and other shops. Each one arrives as a <b>draft</b> with its photos, colours, sizes and a suggested price. Check it in the editor, then publish. You can keep editing after it&apos;s live.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-white p-5">
          <h2 className="font-display text-lg font-bold">Paste product links</h2>
          <p className="mb-3 mt-1 text-sm text-muted">Works best with regular online shops (Shopify, WooCommerce, Jumia and similar). For AliExpress and 1688, use the browser button. Those sites usually block automatic readers.</p>
          <LinkImporter />
        </section>
        <section className="rounded-xl border border-line bg-white p-5">
          <h2 className="font-display text-lg font-bold">“Send to KOTARE” browser button</h2>
          <p className="mb-3 mt-1 text-sm text-muted">For AliExpress, 1688 and any site that blocks links. It reads the product page you&apos;re looking at, in your own browser.</p>
          <ButtonCard href={button} />
        </section>
      </div>

      <PasteBox open={paste === "1"} />

      <section>
        <h2 className="mb-3 font-display text-lg font-bold">Imported products</h2>
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="border-b border-line bg-paper/60 text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Supplier price</th><th className="px-4 py-3">Your price</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {imports.length === 0 && <tr><td colSpan={5} className="px-4 py-12 text-center text-muted">Nothing imported yet. Paste a link or use the browser button on a product page.</td></tr>}
              {imports.map((r) => {
                const live = r.product?.status === "active";
                return (
                  <tr key={r.id} className="align-top">
                    <td className="px-4 py-3">
                      <div className="flex gap-3">
                        {r.image_url
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={r.image_url} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
                          : <div className="size-14 shrink-0 rounded-lg bg-paper" />}
                        <div className="min-w-0">
                          <p className="font-semibold">{r.title || "Untitled"}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                            <span>{SITE_NAMES[r.site] ?? r.site}</span><span>·</span>
                            <span>{r.method === "link" ? "Link" : r.method === "button" ? "Browser button" : "Pasted"}</span><span>·</span>
                            <span>{formatDate(r.created_at, true)}</span>
                            {r.translated && <span className="badge bg-paper text-ink">Translated</span>}
                            <a href={r.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">Original<ExternalLink className="size-3" /></a>
                          </p>
                          {r.error && <p className="mt-1 text-xs text-red-700">{r.error}</p>}
                          {r.notes?.length > 0 && <ul className="mt-1 list-disc pl-4 text-xs text-muted">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {money(r.supplier_price, r.supplier_currency)}
                      {r.cost_pesewas != null && <p className="text-xs text-muted">≈ {formatGHS(r.cost_pesewas)} landed</p>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-semibold">{r.product ? (r.product.price_pesewas > 0 ? formatGHS(r.product.price_pesewas) : "Not set") : "—"}</td>
                    <td className="px-4 py-3">
                      <span className={cn("badge", r.status === "failed" ? "bg-red-50 text-red-700" : r.status === "processing" ? "bg-paper text-muted" : live ? "bg-green-50 text-green-700" : !r.product ? "bg-paper text-muted" : "bg-spark/15 text-spark-ink")}>
                        {r.status === "failed" ? "Failed" : r.status === "processing" ? "Importing…" : !r.product ? "Deleted" : live ? "Live" : r.product.status === "archived" ? "Archived" : "Draft"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        {r.product_id && r.product && <Link href={`/admin/products/${r.product_id}`} className="btn-outline btn-sm">{live ? "Edit" : "Review & edit"}</Link>}
                        {live && r.product && <Link href={`/product/${r.product.slug}`} target="_blank" className="btn-outline btn-sm">View</Link>}
                        <ImportRowActions id={r.id} productId={r.product?.status === "draft" ? r.product_id : null} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {s && (
        <section className="rounded-xl border border-line bg-white p-5">
          <h2 className="font-display text-lg font-bold">Pricing & translation</h2>
          <p className="mb-4 mt-1 text-sm text-muted">
            Suggested price = (supplier price in cedis + shipping per item) + your markup, rounded up. You can always change the price in the editor.
            {!ai && s.translate && " AI translation isn't connected yet, so imported text stays in its original language until it is."}
          </p>
          <SettingsForm initial={{ markup: s.markup_percent, shipping: s.shipping_pesewas / 100, roundTo: s.round_to_pesewas, liveRates: s.live_rates, rates: s.rates, translate: s.translate }}
            ratesUpdated={s.rates_updated_at} />
        </section>
      )}
    </div>
  );
}
