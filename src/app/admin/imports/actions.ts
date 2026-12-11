"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/server";
import { fetchProductPage } from "@/lib/importer/fetch-page";
import { importFromCapture, type ImportResult } from "@/lib/importer/create";
import type { RawCapture } from "@/lib/importer/types";

const done = (r: ImportResult) => { revalidatePath("/admin/imports"); revalidatePath("/admin/products"); return r; };

/** Imports one product link (the page loops over several links one at a time). */
export async function importLink(url: string): Promise<ImportResult> {
  const { user } = await requireStaff({ perm: "catalog" });
  const clean = url.trim();
  if (!/^https?:\/\/\S+$/.test(clean)) return { ok: false, error: "That isn't a full web address (it should start with https://)." };
  try {
    const raw = await fetchProductPage(clean);
    return done(await importFromCapture(raw, "link", user.id));
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Couldn't open that page.";
    const sb = createAdminClient();
    const { data } = await sb.from("product_imports").insert({ source_url: clean.slice(0, 2000), method: "link", status: "failed", error: msg, created_by: user.id }).select("id").single();
    revalidatePath("/admin/imports");
    return { ok: false, importId: data?.id, error: msg };
  }
}

/** Imports data pasted from the browser button's clipboard fallback. */
export async function importPasted(text: string): Promise<ImportResult> {
  const { user } = await requireStaff({ perm: "catalog" });
  let raw: RawCapture;
  try { raw = JSON.parse(text.trim()); } catch { return { ok: false, error: "That isn't product data from the KOTARE button. Click the button on the product page again, then paste here." }; }
  if (typeof raw?.url !== "string") return { ok: false, error: "That isn't product data from the KOTARE button." };
  return done(await importFromCapture(raw, "paste", user.id));
}

/** Turns a capture sent by the browser button into a draft. */
export async function processCapture(id: string): Promise<ImportResult> {
  const { user } = await requireStaff({ perm: "catalog" });
  const sb = createAdminClient();
  const { data: c } = await sb.from("import_captures").select("payload, used_at").eq("id", id).maybeSingle();
  if (!c) return { ok: false, error: "This import has expired. Click the button on the product page again." };
  if (c.used_at) {
    const { data: prev } = await sb.from("product_imports").select("id, product_id, title, notes").eq("source_url", (c.payload as RawCapture).url).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (prev?.product_id) return { ok: true, importId: prev.id, productId: prev.product_id, title: prev.title ?? "", notes: prev.notes ?? [] };
  }
  await sb.from("import_captures").update({ used_at: new Date().toISOString() }).eq("id", id);
  return done(await importFromCapture(c.payload as RawCapture, "button", user.id));
}

/** Publishes an imported draft once it has what a live product needs. */
export async function publishImported(productId: string): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "catalog" });
  const { data: p } = await sb.from("products").select("id, name, slug, price_pesewas, category_id, status, published_at, product_media(id), product_variants(id)").eq("id", productId).maybeSingle();
  if (!p) return { error: "This product no longer exists." };
  const missing = [
    !(p.price_pesewas > 0) && "a selling price",
    !p.category_id && "a category",
    !(p.product_media as unknown[])?.length && "at least one photo",
    !(p.product_variants as unknown[])?.length && "a variant",
  ].filter(Boolean);
  if (missing.length) return { error: `Before publishing, add ${missing.join(", ")} in the editor.` };
  const { error } = await sb.from("products").update({ status: "active", published_at: p.published_at ?? new Date().toISOString() }).eq("id", productId);
  if (error) return { error: "Couldn't publish." };
  revalidatePath("/admin/imports"); revalidatePath("/shop"); revalidatePath(`/product/${p.slug}`); revalidatePath("/");
  return {};
}

/** Removes an import from the list; its draft product (and copied photos) go too, unless it's been published. */
export async function deleteImport(id: string): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "catalog" });
  const admin = createAdminClient();
  const { data: imp } = await sb.from("product_imports").select("product_id").eq("id", id).maybeSingle();
  if (imp?.product_id) {
    const { data: p } = await sb.from("products").select("status").eq("id", imp.product_id).maybeSingle();
    if (p?.status === "draft") {
      const { data: files } = await admin.storage.from("product-media").list(`imports/${imp.product_id}`);
      if (files?.length) await admin.storage.from("product-media").remove(files.map((f) => `imports/${imp.product_id}/${f.name}`));
      await sb.from("products").delete().eq("id", imp.product_id);
    }
  }
  await sb.from("product_imports").delete().eq("id", id);
  revalidatePath("/admin/imports"); revalidatePath("/admin/products");
  return {};
}

export async function saveImportSettings(f: { markup: number; shipping: number; roundTo: number; liveRates: boolean; rates: Record<string, number>; translate: boolean }): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "catalog" });
  if (!(f.markup >= 0 && f.markup <= 1000)) return { error: "Markup must be between 0% and 1000%." };
  if (!(f.shipping >= 0 && f.shipping <= 10000)) return { error: "Shipping per item must be between GH₵0 and GH₵10,000." };
  const rates: Record<string, number> = {};
  for (const [k, v] of Object.entries(f.rates)) if (/^[A-Z]{3}$/.test(k) && Number(v) > 0) rates[k] = Number(v);
  const { error } = await sb.from("import_settings").update({
    markup_percent: Math.round(f.markup), shipping_pesewas: Math.round(f.shipping * 100), round_to_pesewas: [100, 500, 1000].includes(f.roundTo) ? f.roundTo : 500,
    live_rates: f.liveRates, rates, translate: f.translate, ...(f.liveRates ? {} : { rates_updated_at: null }), updated_at: new Date().toISOString(),
  }).eq("id", true);
  if (error) return { error: "Couldn't save the settings." };
  revalidatePath("/admin/imports");
  return {};
}

/** Makes a new browser-button code (old buttons stop working). */
export async function regenerateButton(): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "catalog" });
  const { error } = await sb.from("import_settings").update({ button_token: randomUUID().replace(/-/g, "") }).eq("id", true);
  if (error) return { error: "Couldn't make a new button." };
  revalidatePath("/admin/imports");
  return {};
}
