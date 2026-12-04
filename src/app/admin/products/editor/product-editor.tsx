"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, ExternalLink, Film, GripVertical, ImagePlus, Loader2, Plus, Search, Sparkles, Star, Trash2, Upload, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn, slugify } from "@/lib/utils";
import { formatGHS, parseGHS } from "@/lib/money";
import { saveProductEditor } from "./actions";
import {
  MEASURE_SETS, autoSku, variantKey,
  type ColorOption, type EditorMedia, type EditorState, type RelatedItem, type VariantEdit,
} from "./types";

interface Props {
  initial: EditorState;
  categories: { id: string; name: string }[];
  collections: { id: string; name: string }[];
  catalog: RelatedItem[];
  stock: Record<string, { available: number; on_hand: number }>;
  canInventory: boolean;
  siteUrl: string;
}

const STATUS_STYLE = { active: "bg-green-100 text-green-800", draft: "bg-zinc-100 text-zinc-700", archived: "bg-zinc-200 text-zinc-600" };
const SIZE_PRESETS = [
  { label: "S–XXL", sizes: ["S", "M", "L", "XL", "XXL"] },
  { label: "XS–XL", sizes: ["XS", "S", "M", "L", "XL"] },
  { label: "Waist 28–38", sizes: ["28", "30", "32", "34", "36", "38"] },
  { label: "One size", sizes: ["One size"] },
];
const COLOR_PRESETS: ColorOption[] = [
  { name: "Black", hex: "#0B0B0B" }, { name: "White", hex: "#FFFFFF" }, { name: "Off-white", hex: "#F4F4F4" },
  { name: "Navy", hex: "#1E3A8A" }, { name: "Olive", hex: "#556B2F" }, { name: "Grey", hex: "#8A8A8A" },
  { name: "Beige", hex: "#D8C7A6" }, { name: "Brown", hex: "#6B4A2F" }, { name: "Orange", hex: "#FF6A00" },
];

let keySeq = 0;
const newKey = () => `m${Date.now().toString(36)}${(keySeq++).toString(36)}`;

/** Downscale large photos in the browser before upload (faster pages, smaller storage). */
async function prepareImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const max = 2000;
    if (bitmap.width <= max && bitmap.height <= max && file.size < 1.5 * 1024 * 1024) return file;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", 0.86));
    return blob ?? file;
  } catch {
    return file;
  }
}

function Card({ title, children, action, className }: { title?: string; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-line bg-white p-5 shadow-[0_1px_0_rgba(0,0,0,0.04)]", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-sm font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

const Label = ({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) => (
  <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium text-ink/80">{children}</label>
);
const field = "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm focus:border-ink focus:outline-none";

export function ProductEditor({ initial, categories, collections, catalog, stock, canInventory, siteUrl }: Props) {
  const router = useRouter();
  const [s, setS] = useState<EditorState>(initial);
  const [saved, setSaved] = useState<string>(() => JSON.stringify(initial));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string[]>([]);
  const [uploading, setUploading] = useState<{ key: string; name: string }[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = JSON.stringify(s) !== saved;

  const set = useCallback(<K extends keyof EditorState>(k: K, v: EditorState[K]) => setS((p) => ({ ...p, [k]: v })), []);

  // Show the result of the last save after the page reloads with fresh data.
  useEffect(() => {
    try {
      const flash = sessionStorage.getItem("inkot.editor.flash");
      if (flash) { setNotice(JSON.parse(flash)); sessionStorage.removeItem("inkot.editor.flash"); }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ---------------------------------------------------------------- variants
  const rows = useMemo(() => {
    const colors: (ColorOption | null)[] = s.colors.length ? s.colors : [null];
    const sizes: (string | null)[] = s.sizes.length ? s.sizes : [null];
    const out: { key: string; color: ColorOption | null; size: string | null; edit: VariantEdit }[] = [];
    for (const c of colors) for (const z of sizes) {
      const key = variantKey(c?.name ?? null, z);
      const edit = s.variants[key] ?? { sku: autoSku(s.skuPrefix, c?.name ?? null, z), price: "", barcode: "", initialStock: "" };
      out.push({ key, color: c, size: z, edit });
    }
    return out;
  }, [s.colors, s.sizes, s.variants, s.skuPrefix]);

  const editVariant = (key: string, patch: Partial<VariantEdit>) => {
    const row = rows.find((r) => r.key === key)!;
    setS((p) => ({ ...p, variants: { ...p.variants, [key]: { ...row.edit, ...patch } } }));
  };

  const regenerateSkus = () => {
    setS((p) => {
      const next = { ...p.variants };
      for (const r of rows) next[r.key] = { ...r.edit, sku: autoSku(p.skuPrefix, r.color?.name ?? null, r.size) };
      return { ...p, variants: next };
    });
  };

  const setAllPrices = () => {
    const v = window.prompt("Set a price for every variant (GH₵). Leave empty to use the product price.", "");
    if (v === null) return;
    setS((p) => {
      const next = { ...p.variants };
      for (const r of rows) next[r.key] = { ...r.edit, price: v.trim() };
      return { ...p, variants: next };
    });
  };

  const setAllStock = () => {
    const v = window.prompt("Opening stock for every new variant:", "10");
    if (v === null) return;
    setS((p) => {
      const next = { ...p.variants };
      for (const r of rows) if (!r.edit.id) next[r.key] = { ...r.edit, initialStock: v.trim() };
      return { ...p, variants: next };
    });
  };

  // ------------------------------------------------------------------- media
  async function upload(files: FileList | File[]) {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/"));
    if (!list.length) return;
    setError(null);
    const supabase = createClient();
    for (const file of list) {
      const key = newKey();
      setUploading((u) => [...u, { key, name: file.name }]);
      try {
        const isVideo = file.type.startsWith("video/");
        if (isVideo && file.size > 50 * 1024 * 1024) throw new Error(`${file.name} is over 50 MB. Export it at 1080p (H.264) and try again.`);
        const body = isVideo ? file : await prepareImage(file);
        const ext = isVideo ? (file.name.split(".").pop() ?? "mp4").toLowerCase() : body.type === "image/webp" ? "webp" : (file.name.split(".").pop() ?? "jpg").toLowerCase();
        const path = `${s.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage.from("product-media").upload(path, body, { cacheControl: "31536000", contentType: body.type || file.type });
        if (upErr) throw new Error(upErr.message.includes("row-level") ? "You don't have permission to upload media." : upErr.message);
        const url = supabase.storage.from("product-media").getPublicUrl(path).data.publicUrl;
        setS((p) => ({ ...p, media: [...p.media, { key, url, kind: isVideo ? "video" : "image", poster_url: null, color: null, alt: p.name || null }] }));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Upload failed");
      } finally {
        setUploading((u) => u.filter((x) => x.key !== key));
      }
    }
  }

  const moveMedia = (from: number, to: number) => {
    if (from === to) return;
    setS((p) => {
      const media = [...p.media];
      const [m] = media.splice(from, 1);
      media.splice(to, 0, m);
      return { ...p, media };
    });
  };
  const patchMedia = (key: string, patch: Partial<EditorMedia>) =>
    setS((p) => ({ ...p, media: p.media.map((m) => (m.key === key ? { ...m, ...patch } : m)) }));

  // -------------------------------------------------------------------- save
  async function save() {
    setSaving(true);
    setError(null);
    setNotice([]);
    const variantRows = rows.map((r, i) => ({
      id: r.edit.id, color: r.color?.name ?? null, color_hex: r.color?.hex ?? null, size: r.size,
      sku: r.edit.sku, price: r.edit.price, barcode: r.edit.barcode, initialStock: r.edit.initialStock, sort_order: i,
    }));
    const { variants: _omit, ...rest } = s;
    void _omit;
    try {
      const res = await saveProductEditor({ ...rest, variantRows });
      if (!res.ok) { setError(res.error); return; }
      const msgs = res.warnings.length ? ["Product saved", ...res.warnings] : ["Product saved"];
      setNotice(msgs);
      try { sessionStorage.setItem("inkot.editor.flash", JSON.stringify(msgs)); } catch { /* ignore */ }
      setSaved(JSON.stringify(s));
      if (s.isNew) router.replace(`/admin/products/${res.id}?created=1`);
      else router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  const discard = () => { if (confirm("Discard all unsaved changes?")) setS(JSON.parse(saved)); };

  // -------------------------------------------------------------- derived UI
  const priceP = parseGHS(s.price);
  const compareP = s.compare_at ? parseGHS(s.compare_at) : null;
  const discount = priceP && compareP && compareP > priceP ? Math.round((1 - priceP / compareP) * 100) : null;
  const slug = s.slug || slugify(s.name) || "product-url";
  const metaDescription = (s.description || "Add a description to show it here.").slice(0, 155);
  const totalAvailable = rows.reduce((n, r) => n + (r.edit.id ? stock[r.edit.id]?.available ?? 0 : 0), 0);
  const images = s.media.filter((m) => m.kind === "image");
  const hasVideo = s.media.some((m) => m.kind === "video");

  return (
    <div className="pb-28">
      {/* Contextual save bar */}
      <div className={cn("fixed inset-x-0 top-0 z-50 flex items-center justify-between gap-3 bg-ink px-4 py-3 text-white shadow-lg transition-transform lg:left-[240px]",
        dirty || s.isNew ? "translate-y-0" : "-translate-y-full")}>
        <p className="text-sm font-medium">{s.isNew ? "New product — not saved yet" : "Unsaved changes"}</p>
        <div className="flex gap-2">
          {!s.isNew && <button onClick={discard} className="rounded-lg border border-white/20 px-4 py-1.5 text-sm hover:border-white">Discard</button>}
          <button onClick={save} disabled={saving || uploading.length > 0}
            className="flex items-center gap-2 rounded-lg bg-flame px-5 py-1.5 text-sm font-semibold hover:bg-flame-dark disabled:opacity-60">
            {saving && <Loader2 className="size-4 animate-spin" />}{uploading.length ? "Uploading…" : "Save"}
          </button>
        </div>
      </div>

      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/admin/products" className="rounded-lg p-1.5 hover:bg-white" aria-label="Back to products"><ArrowLeft className="size-5" /></Link>
          <h1 className="font-display text-xl font-extrabold tracking-tight">{s.name || (s.isNew ? "Add product" : "Untitled product")}</h1>
          <span className={cn("badge capitalize", STATUS_STYLE[s.status])}>{s.status}</span>
        </div>
        {!s.isNew && s.status === "active" && (
          <a href={`/product/${slug}`} target="_blank" className="btn-outline btn-sm"><ExternalLink className="size-3.5" /> View in shop</a>
        )}
      </div>

      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      {notice.length > 0 && (
        <div className="mb-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          {notice.map((n) => <p key={n}>{n}</p>)}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          {/* Title & description */}
          <Card>
            <div className="space-y-4">
              <div>
                <Label htmlFor="title">Title</Label>
                <input id="title" value={s.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Essential Crew Tee" className={field} />
              </div>
              <div>
                <Label htmlFor="desc">Description</Label>
                <textarea id="desc" rows={6} value={s.description} onChange={(e) => set("description", e.target.value)}
                  placeholder="What makes this piece great? Fit, feel, how to wear it…" className={cn(field, "leading-relaxed")} />
              </div>
            </div>
          </Card>

          {/* Media */}
          <Card title="Photos & videos" action={<span className="text-xs text-muted">Drag to reorder · first photo is the main image</span>}>
            {!hasVideo && s.media.length > 0 && (
              <p className="mb-3 flex items-center gap-2 rounded-lg bg-flame/10 px-3 py-2 text-xs text-flame-dark">
                <Film className="size-3.5" /> Add a 15–45 second video of the real garment — it is KOTARE&apos;s main selling point.
              </p>
            )}
            <div
              onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragOver(true); } }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setDragOver(false); upload(e.dataTransfer.files); } }}
              className={cn("rounded-xl transition", dragOver && "bg-flame/5 ring-2 ring-flame ring-offset-2")}
            >
              {s.media.length === 0 && uploading.length === 0 ? (
                <button type="button" onClick={() => fileRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-line px-6 py-12 text-center hover:border-ink">
                  <span className="flex gap-2">
                    <span className="rounded-lg bg-ink px-3 py-1.5 text-sm font-semibold text-white">Upload new</span>
                  </span>
                  <span className="text-sm text-muted">or drag and drop photos and videos here</span>
                  <span className="text-xs text-muted">JPG, PNG, WebP · MP4 or MOV up to 50 MB</span>
                </button>
              ) : (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                  {s.media.map((m, i) => (
                    <div key={m.key}
                      draggable
                      onDragStart={() => setDragIndex(i)}
                      onDragOver={(e) => { e.preventDefault(); }}
                      onDrop={(e) => { e.preventDefault(); if (dragIndex !== null) moveMedia(dragIndex, i); setDragIndex(null); }}
                      onDragEnd={() => setDragIndex(null)}
                      className={cn("group relative", i === 0 && "col-span-2 row-span-2", dragIndex === i && "opacity-40")}>
                      <div className="relative aspect-[4/5] overflow-hidden rounded-lg border border-line bg-paper">
                        {m.kind === "video"
                          ? <video src={m.url} poster={m.poster_url ?? undefined} muted playsInline className="size-full object-cover" />
                          // eslint-disable-next-line @next/next/no-img-element
                          : <img src={m.url} alt={m.alt ?? ""} className="size-full object-cover" />}
                        <span className="absolute left-1.5 top-1.5 cursor-grab rounded bg-white/90 p-0.5 opacity-0 transition group-hover:opacity-100"><GripVertical className="size-3.5" /></span>
                        {m.kind === "video" && <span className="absolute bottom-1.5 left-1.5 badge bg-ink text-white"><Film className="mr-1 size-3" />Video</span>}
                        {i === 0 && <span className="absolute right-1.5 top-1.5 badge gap-1 bg-white text-ink"><Star className="size-3 fill-flame text-flame" />Main</span>}
                        <button type="button" onClick={() => setS((p) => ({ ...p, media: p.media.filter((x) => x.key !== m.key) }))}
                          className="absolute bottom-1.5 right-1.5 rounded-md bg-white/95 p-1 text-red-600 opacity-0 shadow transition group-hover:opacity-100" aria-label="Remove">
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                      <div className="mt-1 flex gap-1">
                        {s.colors.length > 0 && (
                          <select value={m.color ?? ""} onChange={(e) => patchMedia(m.key, { color: e.target.value || null })}
                            className="w-full rounded border border-line bg-white px-1 py-0.5 text-[11px]" title="Show when this colour is selected">
                            <option value="">All colours</option>
                            {s.colors.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                          </select>
                        )}
                        {m.kind === "video" && images.length > 0 && (
                          <select value={m.poster_url ?? ""} onChange={(e) => patchMedia(m.key, { poster_url: e.target.value || null })}
                            className="w-full rounded border border-line bg-white px-1 py-0.5 text-[11px]" title="Video thumbnail">
                            <option value="">Thumbnail…</option>
                            {images.map((im, n) => <option key={im.key} value={im.url}>Photo {n + 1}</option>)}
                          </select>
                        )}
                      </div>
                    </div>
                  ))}
                  {uploading.map((u) => (
                    <div key={u.key} className="flex aspect-[4/5] flex-col items-center justify-center gap-2 rounded-lg border border-line bg-paper p-2 text-center text-[11px] text-muted">
                      <Loader2 className="size-5 animate-spin" /><span className="line-clamp-2 break-all">{u.name}</span>
                    </div>
                  ))}
                  <button type="button" onClick={() => fileRef.current?.click()}
                    className="flex aspect-[4/5] flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-line text-xs text-muted hover:border-ink hover:text-ink">
                    <ImagePlus className="size-5" />Add
                  </button>
                </div>
              )}
            </div>
            <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,video/quicktime" className="hidden"
              onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ""; }} />
            <p className="mt-3 text-xs text-muted">Tip: shoot photos in portrait (4:5) — front, back, side and a fabric close-up. Large photos are resized automatically. Link a photo to a colour so it shows when shoppers pick that colour.</p>
          </Card>

          {/* Pricing */}
          <Card title="Pricing">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="price">Price</Label>
                <div className="relative"><span className="pointer-events-none absolute left-3 top-2 text-sm text-muted">GH₵</span>
                  <input id="price" inputMode="decimal" value={s.price} onChange={(e) => set("price", e.target.value)} placeholder="0.00" className={cn(field, "pl-11")} /></div>
              </div>
              <div>
                <Label htmlFor="compare">Compare-at price</Label>
                <div className="relative"><span className="pointer-events-none absolute left-3 top-2 text-sm text-muted">GH₵</span>
                  <input id="compare" inputMode="decimal" value={s.compare_at} onChange={(e) => set("compare_at", e.target.value)} placeholder="Optional" className={cn(field, "pl-11")} /></div>
                <p className="mt-1 text-xs text-muted">{discount ? `Shows as ${discount}% off with a Sale badge.` : "Higher than the price to show a sale."}</p>
              </div>
            </div>
          </Card>

          {/* Variants */}
          <Card title="Variants" action={<span className="text-xs text-muted">{rows.length} variant{rows.length === 1 ? "" : "s"}</span>}>
            <div className="space-y-5">
              <OptionColors colors={s.colors} onChange={(c) => set("colors", c)} />
              <OptionSizes sizes={s.sizes} onChange={(z) => set("sizes", z)} />

              <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
                <div>
                  <Label htmlFor="prefix">SKU prefix</Label>
                  <input id="prefix" value={s.skuPrefix} onChange={(e) => set("skuPrefix", e.target.value.toUpperCase())} className={cn(field, "w-44 font-mono")} />
                </div>
                <button type="button" onClick={regenerateSkus} className="btn-outline btn-sm">Regenerate SKUs</button>
                <button type="button" onClick={setAllPrices} className="btn-outline btn-sm">Set all prices</button>
                {canInventory && <button type="button" onClick={setAllStock} className="btn-outline btn-sm">Set opening stock</button>}
              </div>

              <div className="-mx-5 overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="border-y border-line bg-paper/60 text-left text-xs text-muted">
                    <tr><th className="px-5 py-2 font-medium">Variant</th><th className="px-2 py-2 font-medium">Price</th><th className="px-2 py-2 font-medium">SKU</th>
                      <th className="px-2 py-2 font-medium">{canInventory ? "Stock" : "Available"}</th><th className="px-2 py-2 pr-5 font-medium">Barcode</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((r) => {
                      const st = r.edit.id ? stock[r.edit.id] : undefined;
                      return (
                        <tr key={r.key}>
                          <td className="px-5 py-2">
                            <span className="flex items-center gap-2 font-medium">
                              {r.color && <span className="size-4 shrink-0 rounded-full border border-ink/15" style={{ background: r.color.hex }} />}
                              {[r.color?.name, r.size].filter(Boolean).join(" / ") || "Default"}
                              {!r.edit.id && !s.isNew && <span className="badge bg-blue-50 text-[10px] text-blue-700">New</span>}
                            </span>
                          </td>
                          <td className="px-2 py-2"><input value={r.edit.price} onChange={(e) => editVariant(r.key, { price: e.target.value })}
                            placeholder={priceP != null ? (priceP / 100).toFixed(2) : "—"} className={cn(field, "w-24 py-1.5")} /></td>
                          <td className="px-2 py-2"><input value={r.edit.sku} onChange={(e) => editVariant(r.key, { sku: e.target.value.toUpperCase() })} className={cn(field, "w-52 py-1.5 font-mono text-xs")} /></td>
                          <td className="px-2 py-2">
                            {r.edit.id
                              ? <Link href={`/admin/inventory?q=${encodeURIComponent(r.edit.sku)}`} className="text-sm underline-offset-2 hover:underline">{st?.available ?? 0} available</Link>
                              : canInventory
                                ? <input inputMode="numeric" value={r.edit.initialStock} onChange={(e) => editVariant(r.key, { initialStock: e.target.value.replace(/\D/g, "") })} placeholder="0" className={cn(field, "w-20 py-1.5")} />
                                : <span className="text-muted">—</span>}
                          </td>
                          <td className="px-2 py-2 pr-5"><input value={r.edit.barcode} onChange={(e) => editVariant(r.key, { barcode: e.target.value })} placeholder="Optional" className={cn(field, "w-28 py-1.5")} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {!s.isNew && <p className="text-xs text-muted">Stock for existing variants changes through Purchasing (receiving goods) or Inventory, so every unit is tracked in the stock ledger.</p>}
            </div>
          </Card>

          {/* Size chart */}
          {s.sizes.length > 0 && (
            <Card title="Size chart (garment measurements)" action={
              <div className="flex rounded-lg border border-line p-0.5 text-xs">
                {(["tops", "bottoms"] as const).map((t) => (
                  <button key={t} type="button" onClick={() => set("chartType", t)}
                    className={cn("rounded-md px-3 py-1 capitalize", s.chartType === t ? "bg-ink text-white" : "text-muted")}>{t}</button>
                ))}
              </div>
            }>
              <div className="-mx-5 overflow-x-auto">
                <table className="w-full min-w-[480px] text-sm">
                  <thead className="border-y border-line bg-paper/60 text-left text-xs text-muted">
                    <tr><th className="px-5 py-2 font-medium">Size</th>{MEASURE_SETS[s.chartType].map((m) => <th key={m.key} className="px-2 py-2 font-medium">{m.label} (cm)</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {s.sizes.map((z) => (
                      <tr key={z}>
                        <td className="px-5 py-2 font-medium">{z}</td>
                        {MEASURE_SETS[s.chartType].map((m) => (
                          <td key={m.key} className="px-2 py-2">
                            <input inputMode="decimal" value={s.sizeChart[z]?.[m.key] ?? ""}
                              onChange={(e) => setS((p) => ({ ...p, sizeChart: { ...p.sizeChart, [z]: { ...(p.sizeChart[z] ?? {}), [m.key]: e.target.value } } }))}
                              className={cn(field, "w-20 py-1.5")} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-muted">Measure the actual garment laid flat. Shown on the product page for the size the shopper picks.</p>
            </Card>
          )}

          {/* Details */}
          <Card title="Product details" action={<span className="text-xs text-muted">Shown to customers — builds trust</span>}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label>Fabric</Label><input value={s.fabric} onChange={(e) => set("fabric", e.target.value)} placeholder="100% cotton, 220gsm" className={field} /></div>
              <div><Label>Fit</Label><input value={s.fit_notes} onChange={(e) => set("fit_notes", e.target.value)} placeholder="Relaxed fit. Size down for regular." className={field} /></div>
              <div><Label>Stretch</Label><Segment value={s.stretch} options={["None", "Slight", "Medium", "High"]} onChange={(v) => set("stretch", v)} /></div>
              <div><Label>Thickness</Label><Segment value={s.thickness} options={["Light", "Medium", "Heavy"]} onChange={(v) => set("thickness", v)} /></div>
              <div><Label>Transparency</Label><Segment value={s.transparency} options={["Opaque", "Slightly sheer", "Sheer"]} onChange={(v) => set("transparency", v)} /></div>
              <div><Label>Care</Label><input value={s.care} onChange={(e) => set("care", e.target.value)} placeholder="Machine wash cold, inside out" className={field} /></div>
              <div className="sm:col-span-2"><Label>On the model</Label><input value={s.model_info} onChange={(e) => set("model_info", e.target.value)} placeholder="Model is 1.83m, 78kg and wears size L" className={field} /></div>
            </div>
          </Card>

          {/* Upsell */}
          <Card title="Complete the look" action={<span className="flex items-center gap-1 text-xs text-muted"><Sparkles className="size-3.5 text-flame" />Upsell</span>}>
            <RelatedPicker value={s.related} catalog={catalog.filter((c) => c.id !== s.id)} onChange={(r) => set("related", r)} />
            <p className="mt-3 text-xs text-muted">Shown on this product page and in the shopping bag. If you leave it empty, KOTARE suggests items from the same collection and items customers bought together.</p>
          </Card>

          {/* SEO */}
          <Card title="Search engine listing">
            <div className="rounded-lg bg-paper p-4">
              <p className="text-xs text-[#202124]">{siteUrl.replace(/^https?:\/\//, "")} › product › {slug}</p>
              <p className="mt-1 text-lg leading-snug text-[#1a0dab]">{s.name || "Product title"} · KOTARE</p>
              <p className="mt-1 text-sm text-[#4d5156]">{priceP != null && <>GH₵{(priceP / 100).toFixed(2)} · </>}{metaDescription}</p>
            </div>
            <div className="mt-4">
              <Label htmlFor="slug">URL handle</Label>
              <div className="flex items-center rounded-lg border border-line text-sm focus-within:border-ink">
                <span className="whitespace-nowrap pl-3 text-muted">/product/</span>
                <input id="slug" value={s.slug} onChange={(e) => set("slug", slugify(e.target.value))} placeholder={slugify(s.name)} className="w-full rounded-lg px-1 py-2 font-mono text-sm focus:outline-none" />
              </div>
            </div>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-5">
          <Card title="Status">
            <select value={s.status} onChange={(e) => set("status", e.target.value as EditorState["status"])} className={field}>
              <option value="active">Active — visible in the shop</option>
              <option value="draft">Draft — hidden</option>
              <option value="archived">Archived</option>
            </select>
            {s.status === "active" && s.media.length === 0 && <p className="mt-2 text-xs text-amber-700">Tip: add at least one photo before making it active.</p>}
          </Card>

          <Card title="Product organisation">
            <div className="space-y-4">
              <div><Label>Department</Label>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-paper p-0.5 text-sm">
                  {([["women", "Women"], ["men", "Men"], ["unisex", "Both"]] as const).map(([v, l]) => (
                    <button key={v} type="button" onClick={() => set("gender", v)}
                      className={cn("rounded-md py-1.5 font-medium", s.gender === v ? "bg-white shadow-sm" : "text-muted hover:text-ink")}>{l}</button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-muted">Shown in the {s.gender === "unisex" ? "Women and Men sections" : s.gender === "women" ? "Women section" : "Men section"}.</p></div>
              <div><Label>Category</Label>
                <select value={s.category_id} onChange={(e) => set("category_id", e.target.value)} className={field}>
                  <option value="">—</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select></div>
              <div><Label>Collection</Label>
                <select value={s.collection_id} onChange={(e) => set("collection_id", e.target.value)} className={field}>
                  <option value="">—</option>{collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select></div>
              <div><Label>Tags</Label><TagInput value={s.tags} onChange={(t) => set("tags", t)} /></div>
              <div><Label>Stock type</Label>
                <select value={s.stock_class} onChange={(e) => set("stock_class", e.target.value as EditorState["stock_class"])} className={field}>
                  <option value="ready_to_wear">Ready-to-wear (KOTARE Shop)</option>
                  <option value="blank">Blank garment (for printing)</option>
                </select></div>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>Feature on home page</span>
                <button type="button" role="switch" aria-checked={s.is_featured} onClick={() => set("is_featured", !s.is_featured)}
                  className={cn("relative h-6 w-11 rounded-full transition", s.is_featured ? "bg-flame" : "bg-line")}>
                  <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition", s.is_featured ? "left-[22px]" : "left-0.5")} />
                </button>
              </label>
            </div>
          </Card>

          {!s.isNew && (
            <Card title="Inventory">
              <p className="font-display text-3xl font-extrabold">{totalAvailable}</p>
              <p className="text-xs text-muted">available across {rows.filter((r) => r.edit.id).length} variants</p>
              <Link href={`/admin/inventory?q=${encodeURIComponent(s.skuPrefix)}`} className="mt-3 inline-block text-sm underline">Manage stock</Link>
            </Card>
          )}

          <Card title="Preview">
            <div className="overflow-hidden rounded-lg border border-line">
              <div className="aspect-[4/5] bg-paper">
                {images[0]
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={images[0].url} alt="" className="size-full object-cover" />
                  : <div className="flex size-full items-center justify-center text-xs text-muted">No photo yet</div>}
              </div>
              <div className="p-3">
                <p className="text-sm font-semibold">{s.name || "Product title"}</p>
                <p className="text-sm">{priceP != null ? formatGHS(priceP) : "—"} {compareP && compareP > (priceP ?? 0) && <span className="text-muted line-through">{formatGHS(compareP)}</span>}</p>
                {s.colors.length > 1 && <div className="mt-1 flex gap-1">{s.colors.map((c) => <span key={c.name} className="size-3 rounded-full border border-ink/15" style={{ background: c.hex }} />)}</div>}
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
function Segment({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o} type="button" onClick={() => onChange(value === o ? "" : o)}
          className={cn("rounded-full border px-3 py-1 text-xs", value === o ? "border-ink bg-ink text-white" : "border-line hover:border-ink")}>{o}</button>
      ))}
    </div>
  );
}

function OptionColors({ colors, onChange }: { colors: ColorOption[]; onChange: (c: ColorOption[]) => void }) {
  const [name, setName] = useState("");
  const [hex, setHex] = useState("#0B0B0B");
  const add = (c: ColorOption) => {
    if (!c.name.trim() || colors.some((x) => x.name.toLowerCase() === c.name.trim().toLowerCase())) return;
    onChange([...colors, { name: c.name.trim(), hex: c.hex.toUpperCase() }]);
  };
  return (
    <div>
      <p className="mb-2 text-[13px] font-medium text-ink/80">Colours</p>
      <div className="flex flex-wrap gap-2">
        {colors.map((c, i) => (
          <span key={c.name} className="flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-1 pr-2 text-sm">
            <input type="color" value={c.hex} onChange={(e) => onChange(colors.map((x, j) => (j === i ? { ...x, hex: e.target.value.toUpperCase() } : x)))}
              className="size-6 cursor-pointer rounded-full border-0 bg-transparent p-0" title="Change swatch colour" />
            {c.name}
            <button type="button" onClick={() => onChange(colors.filter((_, j) => j !== i))} aria-label={`Remove ${c.name}`}><X className="size-3.5 text-muted hover:text-ink" /></button>
          </span>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); add({ name, hex }); setName(""); }} className="flex items-center gap-1 rounded-full border border-dashed border-line py-1 pl-1 pr-1">
          <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} className="size-6 cursor-pointer rounded-full border-0 bg-transparent p-0" />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Add colour" className="w-24 bg-transparent text-sm focus:outline-none" />
          <button type="submit" className="rounded-full bg-ink p-1 text-white" aria-label="Add colour"><Plus className="size-3" /></button>
        </form>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {COLOR_PRESETS.filter((p) => !colors.some((c) => c.name === p.name)).map((p) => (
          <button key={p.name} type="button" onClick={() => add(p)} className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-muted hover:bg-paper hover:text-ink">
            <span className="size-2.5 rounded-full border border-ink/15" style={{ background: p.hex }} />{p.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function OptionSizes({ sizes, onChange }: { sizes: string[]; onChange: (z: string[]) => void }) {
  const [value, setValue] = useState("");
  const add = (raw: string) => {
    const next = [...sizes];
    raw.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).forEach((z) => { if (!next.some((n) => n.toLowerCase() === z.toLowerCase())) next.push(z); });
    onChange(next);
  };
  return (
    <div>
      <p className="mb-2 text-[13px] font-medium text-ink/80">Sizes</p>
      <div className="flex flex-wrap gap-2">
        {sizes.map((z, i) => (
          <span key={z} className="flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-sm">
            {z}<button type="button" onClick={() => onChange(sizes.filter((_, j) => j !== i))} aria-label={`Remove ${z}`}><X className="size-3.5 text-muted hover:text-ink" /></button>
          </span>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); add(value); setValue(""); }} className="flex items-center gap-1 rounded-full border border-dashed border-line py-1 pl-3 pr-1">
          <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Add size" className="w-20 bg-transparent text-sm focus:outline-none" />
          <button type="submit" className="rounded-full bg-ink p-1 text-white" aria-label="Add size"><Plus className="size-3" /></button>
        </form>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {SIZE_PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => add(p.sizes.join(","))} className="rounded-full px-2 py-0.5 text-[11px] text-muted hover:bg-paper hover:text-ink">+ {p.label}</button>
        ))}
      </div>
    </div>
  );
}

function TagInput({ value, onChange }: { value: string[]; onChange: (t: string[]) => void }) {
  const [text, setText] = useState("");
  const commit = () => {
    const t = text.trim().toLowerCase();
    if (t && !value.includes(t)) onChange([...value, t]);
    setText("");
  };
  return (
    <div className="flex flex-wrap gap-1.5 rounded-lg border border-line p-1.5 focus-within:border-ink">
      {value.map((t) => (
        <span key={t} className="flex items-center gap-1 rounded-md bg-paper px-2 py-0.5 text-xs">
          {t}<button type="button" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Remove ${t}`}><X className="size-3" /></button>
        </span>
      ))}
      <input value={text} onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); commit(); } }}
        placeholder={value.length ? "" : "e.g. summer, oversized"} className="min-w-20 flex-1 bg-transparent px-1 text-sm focus:outline-none" />
    </div>
  );
}

function RelatedPicker({ value, catalog, onChange }: { value: RelatedItem[]; catalog: RelatedItem[]; onChange: (r: RelatedItem[]) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const results = catalog.filter((c) => !value.some((v) => v.id === c.id) && c.name.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted" />
        <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Search products to pair with this one" className={cn(field, "pl-9")} />
        {open && results.length > 0 && (
          <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-line bg-white shadow-lg">
            {results.map((r) => (
              <li key={r.id}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange([...value, r]); setQ(""); }}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-paper">
                  <Thumb src={r.image} />{r.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {value.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
          {value.map((r, i) => (
            <li key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="w-4 text-xs text-muted">{i + 1}</span><Thumb src={r.image} /><span className="flex-1">{r.name}</span>
              <button type="button" disabled={i === 0} onClick={() => { const n = [...value]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; onChange(n); }} className="px-1 text-xs text-muted disabled:opacity-20">↑</button>
              <button type="button" onClick={() => onChange(value.filter((x) => x.id !== r.id))} aria-label="Remove"><X className="size-4 text-muted hover:text-ink" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Thumb({ src }: { src: string | null }) {
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" className="size-9 shrink-0 rounded-md object-cover" />
    : <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-paper"><Upload className="size-3.5 text-muted" /></span>;
}
