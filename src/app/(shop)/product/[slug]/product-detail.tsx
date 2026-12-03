"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, MessageCircle, Play, Ruler, ShieldCheck, Truck } from "lucide-react";
import { useCart } from "@/components/cart-provider";
import { ProductImage } from "@/components/product-image";
import { formatGHS } from "@/lib/money";
import { cn, variantLabel } from "@/lib/utils";
import type { ProductWithRelations } from "@/lib/types";

const MEASUREMENT_LABELS: Record<string, string> = {
  chest_cm: "Chest (pit to pit)", length_cm: "Length", shoulder_cm: "Shoulder", sleeve_cm: "Sleeve",
  waist_cm: "Waist", hip_cm: "Hip", inseam_cm: "Inseam", thigh_cm: "Thigh", leg_opening_cm: "Leg opening",
};

export function ProductDetail({ product, availability }: { product: ProductWithRelations; availability: Record<string, number> }) {
  const { add } = useCart();
  const variants = product.product_variants;
  const media = product.product_media;
  const colors = useMemo(
    () => Array.from(new Map(variants.map((v) => [v.color ?? "", v.color_hex])).entries()),
    [variants],
  );
  const firstInStock = variants.find((v) => (availability[v.id] ?? 0) > 0) ?? variants[0];
  const [color, setColor] = useState<string>(firstInStock?.color ?? "");
  const [size, setSize] = useState<string | null>(variants.length === 1 ? variants[0].size : null);
  const [active, setActive] = useState(() => {
    const own = media.findIndex((m) => m.kind === "image" && m.color === (firstInStock?.color ?? null));
    return own >= 0 ? own : 0;
  });
  const pickColor = (name: string) => {
    setColor(name);
    setSize(null);
    const idx = media.findIndex((m) => m.color === name);
    if (idx >= 0) setActive(idx);
  };
  const [added, setAdded] = useState(false);
  const [sizeError, setSizeError] = useState(false);

  const sizesForColor = variants.filter((v) => (v.color ?? "") === color);
  const selected = sizesForColor.find((v) => v.size === size) ?? (sizesForColor.length === 1 ? sizesForColor[0] : undefined);
  const price = selected?.price_pesewas ?? product.price_pesewas;
  const stock = selected ? availability[selected.id] ?? 0 : undefined;
  const current = media[active];

  function handleAdd() {
    if (!selected) { setSizeError(true); return; }
    const image = media.find((m) => m.kind === "image" && m.color === selected.color)?.url ?? media.find((m) => m.kind === "image")?.url ?? null;
    add({
      variantId: selected.id, productId: product.id, slug: product.slug, name: product.name,
      variantLabel: variantLabel(selected.color, selected.size), sku: selected.sku, image,
      unitPrice: price, maxQuantity: Math.max(stock ?? 0, 0),
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  }

  const details: [string, string | null][] = [
    ["Fabric", product.fabric], ["Fit", product.fit_notes], ["Stretch", product.stretch],
    ["Thickness", product.thickness], ["Transparency", product.transparency], ["Care", product.care],
  ];

  return (
    <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
      {/* Media */}
      <div className="flex flex-col-reverse gap-4 sm:flex-row">
        {media.length > 1 && (
          <div className="flex gap-3 overflow-x-auto sm:w-20 sm:flex-col">
            {media.map((m, i) => (
              <button key={m.id} onClick={() => setActive(i)} aria-label={`Show ${m.view ?? m.kind} ${i + 1}`}
                className={cn("relative w-16 shrink-0 overflow-hidden rounded-lg border-2 sm:w-20", i === active ? "border-ink" : "border-transparent")}>
                <ProductImage src={m.kind === "video" ? m.poster_url : m.url} alt={m.alt ?? product.name} className="aspect-[4/5]" sizes="80px" />
                {m.kind === "video" && <span className="absolute inset-0 flex items-center justify-center bg-ink/30"><Play className="size-5 fill-white text-white" /></span>}
              </button>
            ))}
          </div>
        )}
        <div className="flex-1">
          {current?.kind === "video" ? (
            <video key={current.id} src={current.url} poster={current.poster_url ?? undefined} controls autoPlay muted loop playsInline
              className="aspect-[4/5] w-full rounded-2xl bg-ink object-cover" />
          ) : (
            <ProductImage src={current?.url} alt={current?.alt ?? product.name} priority
              swatch={colors.find(([c]) => c === color)?.[1]} className="aspect-[4/5] rounded-2xl" sizes="(min-width:1024px) 55vw, 100vw" />
          )}
          {media.some((m) => m.kind === "video") && (
            <p className="mt-3 flex items-center gap-2 text-xs text-muted">
              <Play className="size-3" /> Real video of the actual garment — not a supplier photo.
            </p>
          )}
        </div>
      </div>

      {/* Info */}
      <div className="lg:sticky lg:top-28 lg:self-start">
        {product.collections && <p className="eyebrow">{product.collections.name}</p>}
        <h1 className="h-display mt-2 text-3xl sm:text-4xl">{product.name}</h1>
        <div className="mt-3 flex items-center gap-3">
          <span className="text-2xl font-semibold">{formatGHS(price)}</span>
          {product.compare_at_pesewas && product.compare_at_pesewas > price && (
            <>
              <span className="text-muted line-through">{formatGHS(product.compare_at_pesewas)}</span>
              <span className="badge bg-flame/10 text-flame">Save {Math.round((1 - price / product.compare_at_pesewas) * 100)}%</span>
            </>
          )}
        </div>

        {colors.length > 0 && colors[0][0] && (
          <div className="mt-8">
            <p className="label">Colour: <span className="normal-case text-ink">{color}</span></p>
            <div className="flex flex-wrap gap-2">
              {colors.map(([name, hex]) => {
                const any = variants.some((v) => (v.color ?? "") === name && (availability[v.id] ?? 0) > 0);
                return (
                  <button key={name} onClick={() => pickColor(name)} title={name}
                    className={cn("relative size-10 rounded-full border-2 p-0.5", color === name ? "border-ink" : "border-transparent", !any && "opacity-40")}>
                    <span className="block size-full rounded-full border border-ink/10" style={{ background: hex ?? "#ddd" }} />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {sizesForColor.some((v) => v.size) && (
          <div className="mt-6">
            <div className="flex items-center justify-between">
              <p className="label">Size</p>
              <Link href="/help/size-guide" className="flex items-center gap-1 text-xs font-medium underline underline-offset-4"><Ruler className="size-3" /> Size guide</Link>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {sizesForColor.map((v) => {
                const qty = availability[v.id] ?? 0;
                return (
                  <button key={v.id} disabled={qty <= 0} onClick={() => { setSize(v.size); setSizeError(false); }}
                    className={cn("rounded-xl border py-3 text-sm font-semibold transition",
                      size === v.size ? "border-ink bg-ink text-white" : "border-line hover:border-ink",
                      qty <= 0 && "cursor-not-allowed text-muted line-through hover:border-line")}>
                    {v.size}
                  </button>
                );
              })}
            </div>
            {sizeError && <p className="mt-2 text-sm text-flame">Please choose a size.</p>}
          </div>
        )}

        <div className="mt-4 h-5 text-sm">
          {stock !== undefined && (stock <= 0
            ? <span className="text-muted">Out of stock in this size</span>
            : stock <= 3 ? <span className="font-medium text-flame">Only {stock} left</span>
            : <span className="text-olive">In stock — ready to ship</span>)}
        </div>

        <button onClick={handleAdd} disabled={stock !== undefined && stock <= 0} className="btn-accent mt-4 w-full py-4 text-base">
          {added ? <><Check className="size-5" /> Added to bag</> : "Add to bag"}
        </button>

        <ul className="mt-6 space-y-2 text-sm text-muted">
          <li className="flex gap-2"><Truck className="size-4 shrink-0" /> Delivery across Ghana, usually 1–5 days</li>
          <li className="flex gap-2"><ShieldCheck className="size-4 shrink-0" /> Secure payment with Mobile Money or card via Paystack</li>
          {process.env.NEXT_PUBLIC_WHATSAPP_NUMBER && (
            <li><a className="flex gap-2 underline underline-offset-4" target="_blank" rel="noreferrer"
              href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hi INKOT, I have a question about ${product.name}`)}`}>
              <MessageCircle className="size-4 shrink-0" /> Questions? Chat with us on WhatsApp</a></li>
          )}
        </ul>

        {product.description && <p className="mt-8 leading-relaxed text-ink/80">{product.description}</p>}

        <dl className="mt-8 divide-y divide-line border-y border-line text-sm">
          {details.filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="grid grid-cols-3 gap-4 py-3"><dt className="text-muted">{k}</dt><dd className="col-span-2">{v}</dd></div>
          ))}
          {product.model_info && <div className="grid grid-cols-3 gap-4 py-3"><dt className="text-muted">On the model</dt><dd className="col-span-2">{product.model_info}</dd></div>}
        </dl>

        {selected && Object.keys(selected.measurements ?? {}).length > 0 && (
          <div className="mt-8">
            <p className="label">Garment measurements — size {selected.size}</p>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-line">
                {Object.entries(selected.measurements).map(([k, v]) => (
                  <tr key={k}><td className="py-2 text-muted">{MEASUREMENT_LABELS[k] ?? k.replace(/_/g, " ")}</td><td className="py-2 text-right font-medium">{v} cm</td></tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">Measured flat on the actual garment. Allow ±1–2 cm.</p>
          </div>
        )}
      </div>
    </div>
  );
}
