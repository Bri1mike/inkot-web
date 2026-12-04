import { requireStaff } from "@/lib/admin";
import { getTheme } from "@/lib/site";
import { ProductLabels, type LabelItem } from "./product-labels";

export const dynamic = "force-dynamic";

/** /print/products?items=<variantId>:<qty>,…&size=40x30&price=1 */
export default async function PrintProducts({ searchParams }: { searchParams: Promise<{ items?: string; size?: string; price?: string }> }) {
  const sp = await searchParams;
  const { sb } = await requireStaff();
  const pairs = (sp.items ?? "").split(",").map((p) => p.split(":")).filter(([id, q]) => /^[0-9a-f-]{36}$/.test(id) && Number(q) > 0)
    .slice(0, 300).map(([id, q]) => ({ id, qty: Math.min(Number(q), 500) }));
  const ids = pairs.map((p) => p.id);
  const [{ data }, theme] = await Promise.all([
    ids.length ? sb.from("product_variants").select("id, sku, barcode, color, size, price_pesewas, products(name, price_pesewas)").in("id", ids) : Promise.resolve({ data: [] as never[] }),
    getTheme(),
  ]);
  type V = { id: string; sku: string; barcode: string | null; color: string | null; size: string | null; price_pesewas: number | null; products: { name: string; price_pesewas: number } | null };
  const byId = new Map(((data ?? []) as unknown as V[]).map((v) => [v.id, v]));
  const items: LabelItem[] = pairs.flatMap((p) => {
    const v = byId.get(p.id);
    if (!v) return [];
    return [{ id: v.id, qty: p.qty, code: v.barcode || v.sku, sku: v.sku, name: v.products?.name ?? "", color: v.color, size: v.size,
      price: v.price_pesewas ?? v.products?.price_pesewas ?? 0 }];
  });
  return <ProductLabels items={items} brand={theme.brand.name} initialSize={sp.size ?? "40x30"} showPrice={sp.price !== "0"} />;
}
