import Link from "next/link";
import { Plus , Download } from "lucide-react";
import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { ProductImage } from "@/components/product-image";
import { formatGHS } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata = { title: "Products" };

type SP = Promise<{ status?: string; q?: string }>;

export default async function ProductsPage({ searchParams }: { searchParams: SP }) {
  const { sb } = await requireStaff({ perm: "catalog" });
  const sp = await searchParams;
  let q = sb.from("products")
    .select("id, name, slug, status, stock_class, gender, price_pesewas, categories(name), product_media(url, kind, sort_order), product_variants(id)")
    .order("created_at", { ascending: false });
  if (sp.status && sp.status !== "all") q = q.eq("status", sp.status);
  if (sp.q) q = q.ilike("name", `%${sp.q.replace(/[%,]/g, "")}%`);
  const [{ data: products }, { data: stock }] = await Promise.all([
    q, sb.from("variant_stock").select("product_id, on_hand, available, is_low_stock"),
  ]);
  const totals = new Map<string, { on_hand: number; available: number; low: number }>();
  for (const s of stock ?? []) {
    const t = totals.get(s.product_id) ?? { on_hand: 0, available: 0, low: 0 };
    t.on_hand += s.on_hand; t.available += s.available; t.low += s.is_low_stock ? 1 : 0;
    totals.set(s.product_id, t);
  }

  return (
    <>
      <PageHeader title="Products" description="Your catalogue. Each product has variants (colour × size), each with its own SKU and stock."
        actions={<div className="flex gap-2"><Link href="/admin/imports" className="btn-outline btn-sm"><Download className="size-4" /> Import</Link><Link href="/admin/products/new" className="btn-accent btn-sm"><Plus className="size-4" /> New product</Link></div>} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1">
          {["all", "active", "draft", "archived"].map((s) => (
            <Link key={s} href={`/admin/products?status=${s}`} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold capitalize",
              (sp.status ?? "all") === s ? "bg-ink text-white" : "bg-white text-ink/70")}>{s}</Link>
          ))}
        </div>
        <form className="w-full sm:w-72"><input name="q" defaultValue={sp.q} placeholder="Search products…" className="input py-2" /></form>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="p-3">Product</th><th className="p-3">Status</th><th className="p-3">Variants</th><th className="p-3">Stock</th><th className="p-3 text-right">Price</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(products ?? []).map((p) => {
              const img = [...(p.product_media ?? [])].sort((a, b) => a.sort_order - b.sort_order).find((m) => m.kind === "image");
              const t = totals.get(p.id);
              const cat = p.categories as unknown as { name: string } | null;
              return (
                <tr key={p.id} className="hover:bg-paper">
                  <td className="p-3">
                    <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3">
                      <ProductImage src={img?.url} alt={p.name} className="h-14 w-11 shrink-0 rounded-md" sizes="44px" />
                      <span><span className="font-semibold hover:underline">{p.name}</span>
                        <span className="block text-xs text-muted">{p.gender === "women" ? "Women" : p.gender === "men" ? "Men" : "Women & Men"} · {cat?.name ?? "Uncategorised"}{p.stock_class === "blank" && " · Blank (for printing)"}</span></span>
                    </Link>
                  </td>
                  <td className="p-3"><StatusBadge status={p.status} /></td>
                  <td className="p-3">{p.product_variants?.length ?? 0}</td>
                  <td className="p-3">{t ? <><b>{t.available}</b> available{t.low > 0 && <span className="ml-2 badge bg-amber-100 text-amber-800">{t.low} low</span>}</> : <span className="text-muted">—</span>}</td>
                  <td className="p-3 text-right">{formatGHS(p.price_pesewas)}</td>
                </tr>
              );
            })}
            {!products?.length && <tr><td colSpan={5} className="p-10 text-center text-muted">No products yet. <Link href="/admin/products/new" className="underline">Create your first product</Link>.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
