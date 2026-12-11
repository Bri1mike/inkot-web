import { notFound } from "next/navigation";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { env } from "@/lib/env";
import { requireStaff } from "@/lib/admin";
import { formatGHS } from "@/lib/money";
import { SITE_NAMES } from "@/lib/importer/types";
import { loadEditor } from "../editor/load";
import { ProductEditor } from "../editor/product-editor";

export const metadata = { title: "Edit product" };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadEditor(id);
  if (!data) notFound();
  const { sb } = await requireStaff({ perm: "catalog" });
  const { data: imp } = await sb.from("product_imports").select("source_url, site, supplier_price, supplier_currency, cost_pesewas, translated, data")
    .eq("product_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const original = (imp?.data as { original_title?: string } | null)?.original_title;
  return (
    <>
      {imp && (
        <div className="mb-4 rounded-xl border border-flame/30 bg-flame/5 p-4 text-sm">
          <p>
            <b>Imported from {SITE_NAMES[imp.site] ?? imp.site}</b>
            {imp.supplier_price != null && <> · supplier price {imp.supplier_currency} {Number(imp.supplier_price).toLocaleString("en-GB")}</>}
            {imp.cost_pesewas != null && <> · landed cost ≈ {formatGHS(imp.cost_pesewas)}</>}
            {" · "}<a href={imp.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">Open original<ExternalLink className="size-3" /></a>
            {" · "}<Link href="/admin/imports" className="underline">All imports</Link>
          </p>
          {original && imp.translated && <p className="mt-1 text-xs text-muted">Original title: {original}</p>}
          {data.initial.status === "draft" && <p className="mt-1 text-xs text-muted">Check the name, photos, price, category and sizes, then set Status to <b>Active</b> and save to publish. Stock starts at 0: add stock when the items arrive.</p>}
        </div>
      )}
      <ProductEditor key={JSON.stringify(data.initial)} {...data} siteUrl={env.siteUrl} />
    </>
  );
}
