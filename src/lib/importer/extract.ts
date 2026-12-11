import { siteOf, type ImportedOption, type ImportedProduct, type ImportedVariant, type RawCapture } from "./types";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const num = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") { const m = v.replace(/,/g, "").match(/\d+(\.\d+)?/); return m ? Number(m[0]) : null; }
  return null;
};

/** Depth-first search for the first value stored under any of the given keys. */
function find(root: unknown, keys: string[], maxDepth = 14): unknown {
  const want = new Set(keys);
  const seen = new Set<unknown>();
  const stack: { v: unknown; d: number }[] = [{ v: root, d: 0 }];
  while (stack.length) {
    const { v, d } = stack.pop()!;
    if (!v || typeof v !== "object" || seen.has(v) || d > maxDepth) continue;
    seen.add(v);
    if (Array.isArray(v)) { for (let i = v.length - 1; i >= 0; i--) stack.push({ v: v[i], d: d + 1 }); continue; }
    for (const [k, val] of Object.entries(v as Obj)) {
      if (want.has(k) && val != null && val !== "" && !(Array.isArray(val) && !val.length)) return val;
    }
    for (const val of Object.values(v as Obj)) if (val && typeof val === "object") stack.push({ v: val, d: d + 1 });
  }
  return undefined;
}

/** Turns thumbnails into full-size image links (AliExpress / 1688 / Shopify patterns). */
export function cleanImage(u: string, base?: string): string | null {
  let s = u.trim().replace(/&amp;/g, "&");
  if (!s || s.startsWith("data:")) return null;
  if (s.startsWith("//")) s = "https:" + s;
  if (!/^https?:\/\//.test(s)) { try { s = new URL(s, base).href; } catch { return null; } }
  // alicdn: foo.jpg_220x220q90.jpg_.webp -> foo.jpg
  s = s.replace(/(\.(?:jpe?g|png|webp))_[^/]*$/i, "$1");
  s = s.replace(/\.(\d+x\d+|summ|search|q\d+)\.(jpe?g|png|webp)$/i, ".$2");
  // Shopify sizes: _400x.jpg / _400x400.jpg
  s = s.replace(/_(\d+x\d*|\d*x\d+)(?=\.(jpe?g|png|webp)(\?|$))/i, "");
  return s;
}

const SIZE_WORDS = /^(xxs|xs|s|m|l|xl|xxl|xxxl|[2-6]xl|one size|free size|均码|\d{2}(\.\d)?|\d{1,2}y|\d{2,3}cm|eu\s?\d+|uk\s?\d+|us\s?\d+)$/i;
const isSizeName = (name: string) => /size|尺码|尺寸|码|大小|taille|talla|号/i.test(name);
const isColorName = (name: string) => /colou?r|颜色|色|style|款式|pattern/i.test(name);

function pushUnique<T>(arr: T[], v: T, key: (x: T) => string) { if (!arr.some((x) => key(x) === key(v))) arr.push(v); }

// --------------------------------------------------------------------------- AliExpress
function fromAliExpress(g: unknown): Partial<ImportedProduct> | null {
  const props = find(g, ["productSKUPropertyList", "skuPropertyList"]) as Obj[] | undefined;
  const title = str(find(g, ["subject"]));
  if (!props && !title) return null;
  const out: Partial<ImportedProduct> = { colors: [], sizes: [], variants: [], attributes: [] };
  out.title = title;
  const imgs = find(g, ["imagePathList"]);
  if (Array.isArray(imgs)) out.images = imgs.map(str).filter(Boolean);
  const idToValue = new Map<string, { kind: "color" | "size"; name: string }>();
  for (const p of Array.isArray(props) ? props : []) {
    const pname = str(p.skuPropertyName);
    const values = (p.skuPropertyValues ?? []) as Obj[];
    const sizeLike = isSizeName(pname) || (!isColorName(pname) && values.every((v) => SIZE_WORDS.test(str(v.propertyValueDisplayName || v.propertyValueName))));
    for (const v of values) {
      const name = str(v.propertyValueDisplayName) || str(v.propertyValueName);
      if (!name) continue;
      const id = `${str(p.skuPropertyId)}:${str(v.propertyValueId ?? v.propertyValueIdLong)}`;
      if (sizeLike) { pushUnique(out.sizes!, name, (x) => x); idToValue.set(id, { kind: "size", name }); }
      else { pushUnique(out.colors!, { name, image: str(v.skuPropertyImagePath) || null }, (x) => x.name); idToValue.set(id, { kind: "color", name }); }
    }
  }
  const priceList = find(g, ["skuPriceList"]) as Obj[] | undefined;
  for (const s of Array.isArray(priceList) ? priceList : []) {
    // skuAttr looks like "14:193#Black;5:100014064#M" and skuPropIds like "193,100014064".
    const attr = str(s.skuAttr).split(";").map((x) => x.split("#")[0]).filter(Boolean);
    const val = (s.skuVal ?? {}) as Obj;
    const price = num((val.skuActivityAmount as Obj)?.value) ?? num((val.skuAmount as Obj)?.value) ?? num(val.actSkuCalPrice) ?? num(val.skuCalPrice);
    const v: ImportedVariant = { price, available: (num(val.availQuantity) ?? 1) > 0 };
    if (attr.length) {
      for (const part of attr) { const info = idToValue.get(part); if (info) v[info.kind] = info.name; }
    } else {
      for (const id of str(s.skuPropIds).split(",")) for (const [k, info] of idToValue) if (k.endsWith(":" + id)) v[info.kind] = info.name;
    }
    out.variants!.push(v);
    if (!out.currency) out.currency = str((val.skuAmount as Obj)?.currency) || null;
  }
  const minPrice = num(find(g, ["minActivityAmount", "discountPrice", "minAmount", "formatedActivityPrice", "formatedPrice"]));
  const prices = out.variants!.map((v) => v.price).filter((x): x is number => x != null);
  out.price = prices.length ? Math.min(...prices) : (isObj(minPrice) ? num((minPrice as Obj).value) : minPrice);
  if (!out.currency) out.currency = str(find(g, ["currencyCode", "currency"])) || null;
  const specs = find(g, ["props"]) as Obj[] | undefined;
  for (const s of Array.isArray(specs) ? specs : []) {
    const n = str(s.attrName), val = str(s.attrValue);
    if (n && val) out.attributes!.push({ name: n, value: val });
  }
  return out;
}

// --------------------------------------------------------------------------- 1688 / Taobao
function from1688(g: unknown): Partial<ImportedProduct> | null {
  const skuProps = find(g, ["skuProps", "skuProperties"]) as Obj[] | undefined;
  const title = str(find(g, ["subject", "offerTitle", "title"]));
  if (!skuProps && !find(g, ["skuInfoMap", "offerImgList", "imageList"])) return null;
  const out: Partial<ImportedProduct> = { colors: [], sizes: [], variants: [], attributes: [], title, currency: "CNY" };
  for (const p of Array.isArray(skuProps) ? skuProps : []) {
    const pname = str(p.prop ?? p.name);
    const values = ((p.value ?? p.values) ?? []) as Obj[];
    const sizeLike = isSizeName(pname) || (!isColorName(pname) && values.every((v) => SIZE_WORDS.test(str(v.name))));
    for (const v of values) {
      const name = str(v.name);
      if (!name) continue;
      if (sizeLike) pushUnique(out.sizes!, name, (x) => x);
      else pushUnique(out.colors!, { name, image: str(v.imageUrl ?? v.image) || null }, (x) => x.name);
    }
  }
  const infoMap = find(g, ["skuInfoMap"]);
  if (isObj(infoMap)) {
    for (const [key, raw] of Object.entries(infoMap)) {
      const info = (raw ?? {}) as Obj;
      const parts = key.replace(/&gt;/g, ">").split(">").map((x) => x.trim());
      const v: ImportedVariant = { price: num(info.discountPrice) ?? num(info.price), available: (num(info.canBookCount) ?? 1) > 0 };
      for (const part of parts) {
        if (out.sizes!.includes(part)) v.size = part;
        else if (out.colors!.some((c) => c.name === part)) v.color = part;
      }
      out.variants!.push(v);
    }
  }
  const imgs = find(g, ["offerImgList", "imageList", "images"]);
  if (Array.isArray(imgs)) out.images = imgs.map((i) => (isObj(i) ? str(i.fullPathImageURI ?? i.originalImageURI ?? i.imageURI ?? i.url) : str(i))).filter(Boolean);
  const priceRanges = find(g, ["priceRanges", "priceRangeList"]);
  const prices = out.variants!.map((v) => v.price).filter((x): x is number => x != null);
  out.price = prices.length ? Math.min(...prices)
    : Array.isArray(priceRanges) ? Math.min(...priceRanges.map((r) => num(isObj(r) ? r.price : r) ?? Infinity))
    : num(find(g, ["priceDisplay", "price", "discountPrice"]));
  if (out.price === Infinity) out.price = null;
  const attrs = find(g, ["productFeatureList", "featureAttributes", "attributes"]);
  for (const a of Array.isArray(attrs) ? attrs : []) {
    if (!isObj(a)) continue;
    const n = str(a.name ?? a.attributeName), val = str(a.value ?? a.values ?? a.attributeValue);
    if (n && val) out.attributes!.push({ name: n, value: val });
  }
  return out;
}

// --------------------------------------------------------------------------- Shopify product JSON (/products/x.js)
function fromShopify(p: unknown): Partial<ImportedProduct> | null {
  if (!isObj(p) || !Array.isArray(p.variants) || !(p.title)) return null;
  const options = ((p.options ?? []) as unknown[]).map((o, i) => (isObj(o) ? { name: str(o.name), values: (o.values as unknown[] ?? []).map(str), pos: i + 1 } : { name: str(o), values: [] as string[], pos: i + 1 }));
  const colorOpt = options.find((o) => isColorName(o.name));
  const sizeOpt = options.find((o) => isSizeName(o.name));
  const variants: ImportedVariant[] = (p.variants as Obj[]).map((v) => ({
    color: colorOpt ? str(v[`option${colorOpt.pos}`]) || null : null,
    size: sizeOpt ? str(v[`option${sizeOpt.pos}`]) || null : null,
    price: num(v.price) != null ? (String(v.price).includes(".") ? num(v.price) : num(v.price)! / 100) : null,
    available: v.available !== false,
  }));
  const images = ((p.images ?? []) as unknown[]).map((i) => (isObj(i) ? str(i.src) : str(i))).filter(Boolean);
  const colorImages = new Map<string, string>();
  for (const v of p.variants as Obj[]) {
    const img = isObj(v.featured_image) ? str(v.featured_image.src) : "";
    if (colorOpt && img) colorImages.set(str(v[`option${colorOpt.pos}`]), img);
  }
  return {
    title: str(p.title),
    description: htmlToText(str(p.description ?? p.body_html)),
    images,
    colors: (colorOpt?.values ?? [...new Set(variants.map((v) => v.color).filter(Boolean) as string[])]).map((n) => ({ name: n, image: colorImages.get(n) ?? null })),
    sizes: sizeOpt?.values ?? [...new Set(variants.map((v) => v.size).filter(Boolean) as string[])],
    variants,
    price: Math.min(...variants.map((v) => v.price ?? Infinity)),
    brand: str(p.vendor) || null,
  };
}

// --------------------------------------------------------------------------- JSON-LD (most shops, Jumia, WooCommerce)
function fromJsonLd(items: unknown[]): Partial<ImportedProduct> | null {
  const flat: Obj[] = [];
  const walk = (x: unknown) => { if (Array.isArray(x)) x.forEach(walk); else if (isObj(x)) { flat.push(x); if (x["@graph"]) walk(x["@graph"]); } };
  walk(items);
  const product = flat.find((x) => /Product(Group)?$/.test(str(x["@type"]) || (Array.isArray(x["@type"]) ? (x["@type"] as string[]).join(",") : "")));
  if (!product) return null;
  const imgs = ([] as unknown[]).concat(product.image ?? []).map((i) => (isObj(i) ? str(i.url ?? i.contentUrl) : str(i))).filter(Boolean);
  const offers = ([] as unknown[]).concat(product.offers ?? []).filter(isObj);
  const offer = offers[0] as Obj | undefined;
  const price = num(offer?.price) ?? num(offer?.lowPrice) ?? num((offer?.priceSpecification as Obj)?.price);
  const out: Partial<ImportedProduct> = {
    title: str(product.name), description: htmlToText(str(product.description)), images: imgs, price,
    currency: str(offer?.priceCurrency) || null, brand: isObj(product.brand) ? str(product.brand.name) : str(product.brand) || null,
    colors: [], sizes: [], variants: [], attributes: [],
  };
  for (const v of ([] as unknown[]).concat(product.hasVariant ?? []).filter(isObj)) {
    const color = str(v.color), size = str(v.size);
    const o = ([] as unknown[]).concat(v.offers ?? []).filter(isObj)[0] as Obj | undefined;
    if (color) pushUnique(out.colors!, { name: color, image: str(([] as unknown[]).concat(v.image ?? [])[0]) || null }, (x) => x.name);
    if (size) pushUnique(out.sizes!, size, (x) => x);
    out.variants!.push({ color: color || null, size: size || null, price: num(o?.price), available: !/OutOfStock/.test(str(o?.availability)) });
  }
  if (str(product.color)) pushUnique(out.colors!, { name: str(product.color) }, (x) => x.name);
  if (str(product.material)) out.attributes!.push({ name: "Material", value: str(product.material) });
  return out;
}

export function htmlToText(html: string): string {
  return html.replace(/<(br|\/p|\/li|\/h\d)[^>]*>/gi, "\n").replace(/<li[^>]*>/gi, "• ").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim().slice(0, 4000);
}

/** Combines every source of data on the page into one product. Page data beats meta tags. */
export function extractProduct(raw: RawCapture): ImportedProduct {
  const site = siteOf(raw.url);
  const g = raw.globals ?? {};
  const parts: Partial<ImportedProduct>[] = [];
  const shop = fromShopify((g as Obj).shopifyProduct ?? find(g, ["product"], 2));
  if (shop) parts.push(shop);
  if (site === "aliexpress" || find(g, ["productSKUPropertyList", "skuPriceList"])) { const a = fromAliExpress(g); if (a) parts.push(a); }
  if (site === "1688" || site === "taobao" || find(g, ["skuInfoMap"])) { const b = from1688(g); if (b) parts.push(b); }
  const ld = fromJsonLd(raw.jsonld ?? []);
  if (ld) parts.push(ld);
  const meta = raw.meta ?? {};
  parts.push({
    title: meta["og:title"] || raw.h1 || raw.title || "",
    description: meta["og:description"] || meta.description || raw.descriptionText || "",
    images: [meta["og:image"], ...(raw.images ?? [])].filter(Boolean) as string[],
    price: num(meta["product:price:amount"] ?? meta["og:price:amount"]) ?? (raw.priceText ?? []).map(num).find((x) => x != null) ?? null,
    currency: meta["product:price:currency"] || meta["og:price:currency"] || null,
  });

  const pick = <K extends keyof ImportedProduct>(k: K): ImportedProduct[K] | undefined => {
    for (const p of parts) { const v = p[k]; if (v != null && v !== "" && !(Array.isArray(v) && !v.length) && v !== Infinity) return v as ImportedProduct[K]; }
    return undefined;
  };
  const images: string[] = [];
  for (const p of parts) for (const i of p.images ?? []) { const c = cleanImage(i, raw.url); if (c && !images.includes(c)) images.push(c); }
  const colors = (pick("colors") ?? []) as ImportedOption[];
  for (const c of colors) if (c.image) c.image = cleanImage(c.image, raw.url);

  let title = (pick("title") ?? "").replace(/\s+/g, " ").trim();
  title = title.replace(/\s*[-|–]\s*(AliExpress|1688|Jumia|Amazon).*$/i, "").slice(0, 300);
  const currencyGuess = site === "1688" || site === "taobao" ? "CNY" : site === "jumia" ? "GHS" : null;
  return {
    sourceUrl: raw.url, site,
    title,
    description: (pick("description") ?? raw.descriptionText ?? "").slice(0, 4000),
    images: images.slice(0, 15),
    price: (pick("price") as number | null | undefined) ?? null,
    currency: ((pick("currency") as string | null | undefined) ?? currencyGuess)?.toUpperCase() ?? null,
    colors: colors.slice(0, 20),
    sizes: ((pick("sizes") ?? []) as string[]).slice(0, 20),
    variants: ((pick("variants") ?? []) as ImportedVariant[]).slice(0, 200),
    attributes: parts.flatMap((p) => p.attributes ?? []).slice(0, 40),
    brand: (pick("brand") as string | null | undefined) ?? null,
  };
}
