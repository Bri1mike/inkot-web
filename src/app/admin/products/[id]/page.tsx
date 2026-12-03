import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { ProductForm } from "../product-form";
import { MediaManager } from "./media-manager";
import { addVariants, updateVariant } from "../../actions";
import { formatGHS, toCedis } from "@/lib/money";
import type { Category, Collection, ProductMedia, ProductVariant, ProductWithRelations, VariantStock } from "@/lib/types";

export const metadata = { title: "Edit product" };

const MEASURE_KEYS = ["chest_cm", "length_cm", "shoulder_cm", "sleeve_cm", "waist_cm", "hip_cm", "inseam_cm"];

export default async function EditProduct({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const { sb, can } = await requireStaff({ perm: "catalog" });
  const fin = can("reports");
  const { id } = await params;
  const { created } = await searchParams;
  const [{ data }, { data: categories }, { data: collections }, { data: stock }] = await Promise.all([
    sb.from("products").select("*, product_media(*), product_variants(*), categories(slug)").eq("id", id).maybeSingle(),
    sb.from("categories").select("*").order("sort_order"),
    sb.from("collections").select("*").order("sort_order"),
    sb.from("variant_stock").select("*").eq("product_id", id),
  ]);
  if (!data) notFound();
  const product = data as ProductWithRelations;
  const variants = [...product.product_variants].sort((a, b) => a.sort_order - b.sort_order || a.sku.localeCompare(b.sku));
  const media = [...product.product_media].sort((a, b) => a.sort_order - b.sort_order) as ProductMedia[];
  const stockBy = new Map(((stock ?? []) as VariantStock[]).map((s) => [s.variant_id, s]));
  const catCode = (product.categories?.slug ?? "XX").replace(/[^a-z]/g, "").slice(0, 2).toUpperCase();
  const suggestedPrefix = variants[0]?.sku.split("-").slice(0, 3).join("-") ?? `INK-${catCode}-${String(Date.now()).slice(-3)}`;

  return (
    <div className="max-w-5xl">
      <PageHeader title={product.name}
        description={created ? "Product created. Now add variants, photos and videos below." : undefined}
        actions={<><StatusBadge status={product.status} />
          {product.status === "active" && <Link href={`/product/${product.slug}`} target="_blank" className="btn-outline btn-sm"><ExternalLink className="size-3.5" /> View in shop</Link>}</>} />

      <section className="mb-10">
        <h2 className="mb-3 font-display text-lg font-bold">Photos & videos</h2>
        <MediaManager productId={product.id} media={media} />
      </section>

      <section className="mb-10">
        <h2 className="mb-3 font-display text-lg font-bold">Variants & stock</h2>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-line text-left text-xs uppercase text-muted">
              <tr><th className="p-3">SKU</th><th className="p-3">Colour</th><th className="p-3">Size</th><th className="p-3">Price</th><th className="p-3">On hand</th><th className="p-3">Available</th>{fin && <th className="p-3">Avg cost</th>}<th className="p-3" /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {variants.map((v: ProductVariant) => {
                const s = stockBy.get(v.id);
                return (
                  <tr key={v.id} className={v.is_active ? "" : "opacity-50"}>
                    <td className="p-3 font-mono text-xs">{v.sku}</td>
                    <td className="p-3"><span className="flex items-center gap-2">{v.color_hex && <span className="size-3 rounded-full border" style={{ background: v.color_hex }} />}{v.color ?? "—"}</span></td>
                    <td className="p-3">{v.size ?? "—"}</td>
                    <td className="p-3">{formatGHS(v.price_pesewas ?? product.price_pesewas)}</td>
                    <td className="p-3">{s?.on_hand ?? 0}</td>
                    <td className="p-3"><span className={s?.is_low_stock ? "font-bold text-amber-600" : ""}>{s?.available ?? 0}</span></td>
                    {fin && <td className="p-3">{formatGHS(v.avg_cost_pesewas)}</td>}
                    <td className="p-3 text-right">
                      <details className="relative">
                        <summary className="cursor-pointer text-xs underline">Edit</summary>
                        <div className="absolute right-0 z-10 mt-2 w-[420px] rounded-xl border border-line bg-white p-4 text-left shadow-xl">
                          <ActionForm action={updateVariant} className="grid grid-cols-2 gap-3">
                            <input type="hidden" name="id" value={v.id} /><input type="hidden" name="product_id" value={product.id} />
                            <div><label className="label">SKU</label><input name="sku" defaultValue={v.sku} className="input py-2 font-mono" /></div>
                            <div><label className="label">Barcode</label><input name="barcode" defaultValue={v.barcode ?? ""} className="input py-2" /></div>
                            <div><label className="label">Colour</label><input name="color" defaultValue={v.color ?? ""} className="input py-2" /></div>
                            <div><label className="label">Colour hex</label><input name="color_hex" defaultValue={v.color_hex ?? ""} className="input py-2" /></div>
                            <div><label className="label">Size</label><input name="size" defaultValue={v.size ?? ""} className="input py-2" /></div>
                            <div><label className="label">Price override (GH₵)</label><input name="price" defaultValue={v.price_pesewas ? toCedis(v.price_pesewas) : ""} className="input py-2" /></div>
                            <div><label className="label">Reorder at</label><input name="reorder_point" type="number" defaultValue={v.reorder_point} className="input py-2" /></div>
                            <div><label className="label">Reorder qty</label><input name="reorder_qty" type="number" defaultValue={v.reorder_qty} className="input py-2" /></div>
                            <p className="col-span-2 text-xs font-semibold uppercase text-muted">Garment measurements (cm)</p>
                            {MEASURE_KEYS.map((k) => (
                              <div key={k}><label className="text-xs text-muted">{k.replace("_cm", "")}</label>
                                <input name={`m_${k}`} inputMode="decimal" defaultValue={v.measurements?.[k] ?? ""} className="input py-1.5" /></div>
                            ))}
                            <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={v.is_active} /> Active (sellable)</label>
                            <div className="col-span-2"><SubmitButton>Save variant</SubmitButton></div>
                          </ActionForm>
                        </div>
                      </details>
                    </td>
                  </tr>
                );
              })}
              {!variants.length && <tr><td colSpan={8} className="p-6 text-center text-muted">No variants yet — add colours and sizes below.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">To add stock, receive a purchase order (Purchasing) or record opening stock in Inventory.</p>

        <div className="card mt-4 p-5">
          <p className="mb-3 text-sm font-semibold">Add a colour with its sizes</p>
          <ActionForm action={addVariants} resetOnSuccess className="grid gap-3 sm:grid-cols-6">
            <input type="hidden" name="product_id" value={product.id} />
            <div className="sm:col-span-2"><label className="label">SKU prefix</label><input name="sku_prefix" defaultValue={suggestedPrefix} required className="input py-2 font-mono" /></div>
            <div><label className="label">Colour</label><input name="color" placeholder="Black" className="input py-2" /></div>
            <div><label className="label">Hex</label><input name="color_hex" placeholder="#0B0B0B" className="input py-2" /></div>
            <div className="sm:col-span-2"><label className="label">Sizes</label><input name="sizes" placeholder="S, M, L, XL, XXL" className="input py-2" /></div>
            <div><label className="label">Price override</label><input name="price" placeholder="optional" className="input py-2" /></div>
            <div><label className="label">Reorder at</label><input name="reorder_point" type="number" defaultValue={5} className="input py-2" /></div>
            <div><label className="label">Reorder qty</label><input name="reorder_qty" type="number" defaultValue={20} className="input py-2" /></div>
            <div className="flex items-end sm:col-span-3"><SubmitButton variant="accent">Add variants</SubmitButton></div>
            <p className="text-xs text-muted sm:col-span-6">SKUs are generated as PREFIX-COL-SIZE, e.g. <span className="font-mono">{suggestedPrefix}-BLK-L</span>.</p>
          </ActionForm>
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-display text-lg font-bold">Product details</h2>
        <ProductForm product={product} categories={(categories ?? []) as Category[]} collections={(collections ?? []) as Collection[]} />
      </section>
    </div>
  );
}
