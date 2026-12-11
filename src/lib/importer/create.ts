import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";
import { autoSku } from "@/app/admin/products/editor/types";
import { extractProduct } from "./extract";
import { organizeBasic, organizeProduct } from "./ai";
import { currentRates, priceFor, type ImportSettings } from "./pricing";
import type { RawCapture } from "./types";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/gif": "gif" };

async function copyImage(sb: ReturnType<typeof createAdminClient>, url: string, path: string): Promise<string | null> {
  try {
    const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0", referer: new URL(url).origin + "/" }, signal: AbortSignal.timeout(12000) });
    const type = (r.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!r.ok || !TYPES[type]) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 2000 || buf.length > 10 * 1024 * 1024) return null;
    const full = `${path}.${TYPES[type]}`;
    const { error } = await sb.storage.from("product-media").upload(full, buf, { contentType: type, upsert: true });
    if (error) return null;
    return sb.storage.from("product-media").getPublicUrl(full).data.publicUrl;
  } catch { return null; }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

export type ImportResult = { ok: true; importId: string; productId: string; title: string; notes: string[] } | { ok: false; importId?: string; error: string };

/** Turns captured page data into a draft product (never published automatically). */
export async function importFromCapture(raw: RawCapture, method: "link" | "button" | "paste", userId: string | null): Promise<ImportResult> {
  const sb = createAdminClient();
  const p = extractProduct(raw);
  const { data: imp } = await sb.from("product_imports").insert({
    source_url: raw.url.slice(0, 2000), site: p.site, method, status: "processing", title: p.title.slice(0, 300) || null, created_by: userId,
    supplier_price: p.price, supplier_currency: p.currency,
  }).select("id").single();
  const importId = imp?.id as string | undefined;
  const fail = async (error: string): Promise<ImportResult> => {
    if (importId) await sb.from("product_imports").update({ status: "failed", error, updated_at: new Date().toISOString() }).eq("id", importId);
    return { ok: false, importId, error };
  };

  if (!p.title && !p.images.length) return fail("Couldn't find a product on that page. Make sure the link opens a single product.");
  const notes: string[] = [];
  if (!p.images.length) notes.push("No product photos were found. Add photos before publishing.");
  if (p.price == null) notes.push("No supplier price was found, so the selling price needs to be set.");

  const [{ data: settings }, { data: cats }] = await Promise.all([
    sb.from("import_settings").select("*").eq("id", true).single(),
    sb.from("categories").select("id, slug, name").order("sort_order"),
  ]);
  const s = settings as ImportSettings;
  const categories = cats ?? [];

  // Translate and organise
  const org = s.translate ? await organizeProduct(p, categories) : { result: organizeBasic(p, categories.map((c) => c.slug)), translated: false };
  if ("note" in org && org.note) notes.push(org.note);
  const o = org.result;

  // Price
  const rates = await currentRates(sb, s);
  const { cost, price } = priceFor(p.price, p.currency, rates, s);

  // Product row
  const productId = randomUUID();
  let slug = slugify(o.name) || "imported-product";
  const { data: clash } = await sb.from("products").select("id").eq("slug", slug).maybeSingle();
  if (clash) slug = `${slug}-${productId.slice(0, 4)}`;
  const category = categories.find((c) => c.slug === o.category_slug);
  if (!category) notes.push("Choose a category before publishing.");
  const { error: pErr } = await sb.from("products").insert({
    id: productId, name: o.name, slug, description: o.description || null, status: "draft",
    category_id: category?.id ?? null, gender: o.gender, price_pesewas: price ?? 0,
    fabric: o.fabric || null, care: o.care || null, fit_notes: o.fit_notes || null,
    tags: [...new Set(["imported", ...o.tags])],
  });
  if (pErr) return fail(`Couldn't create the draft: ${pErr.message}`);

  // Images: main photos, then one photo per colour
  const colorName = new Map(o.colors.map((c) => [c.original, c.name]));
  const jobs: { url: string; color: string | null }[] = p.images.slice(0, 10).map((url) => ({ url, color: null }));
  for (const c of p.colors) if (c.image && !jobs.some((j) => j.url === c.image)) jobs.push({ url: c.image, color: colorName.get(c.name) ?? c.name });
  const copied = await mapLimit(jobs.slice(0, 20), 4, (j, i) => copyImage(sb, j.url, `imports/${productId}/${i}`));
  const media = jobs.slice(0, 20).map((j, i) => ({ url: copied[i], color: j.color })).filter((m) => m.url);
  if (jobs.length && !media.length) notes.push("The photos couldn't be copied from the supplier. Upload photos in the editor.");
  else if (media.length < Math.min(jobs.length, 20)) notes.push(`${Math.min(jobs.length, 20) - media.length} photo(s) couldn't be copied.`);
  if (media.length) {
    await sb.from("product_media").insert(media.map((m, i) => ({ product_id: productId, kind: "image", url: m.url, color: m.color, alt: o.name, sort_order: i })));
  }

  // Variants (stock starts at 0: add stock when it arrives)
  const prefix = `KOT-IM-${productId.replace(/-/g, "").slice(0, 4).toUpperCase()}`;
  const colors = o.colors.length ? o.colors : [null];
  const sizes = o.sizes.length ? o.sizes : [null];
  const rows: Record<string, unknown>[] = [];
  let sort = 0;
  for (const c of colors) for (const z of sizes) {
    const srcVariant = p.variants.find((v) => (!c || v.color === c.original) && (!z || v.size === z.original));
    const vp = srcVariant?.price != null ? priceFor(srcVariant.price, p.currency, rates, s).price : null;
    rows.push({
      product_id: productId, sku: autoSku(prefix, c?.name ?? null, z?.name ?? null), color: c?.name ?? null, color_hex: c?.hex ?? null, size: z?.name ?? null,
      price_pesewas: vp && price && vp !== price ? vp : null, sort_order: sort++, is_active: true, measurements: {},
    });
    if (rows.length >= 120) break;
  }
  // SKUs must be unique: add a counter if two colours shorten to the same code
  const seen = new Map<string, number>();
  for (const r of rows) { const k = r.sku as string; const n = seen.get(k) ?? 0; seen.set(k, n + 1); if (n) r.sku = `${k}-${n + 1}`; }
  const { error: vErr } = await sb.from("product_variants").insert(rows);
  if (vErr) notes.push(`Variants need checking: ${vErr.message}`);

  await sb.from("product_imports").update({
    status: "ready", product_id: productId, title: o.name, image_url: media[0]?.url ?? null, cost_pesewas: cost,
    translated: org.translated, notes, updated_at: new Date().toISOString(),
    data: { original_title: p.title, colors: p.colors.map((c) => c.name), sizes: p.sizes, attributes: p.attributes.slice(0, 20), currency: p.currency, rates_used: p.currency ? rates[p.currency] ?? null : null },
  }).eq("id", importId!);
  return { ok: true, importId: importId!, productId, title: o.name, notes };
}
