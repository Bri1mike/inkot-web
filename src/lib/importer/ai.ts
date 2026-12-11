import "server-only";
import type { ImportedProduct } from "./types";

export interface Organized {
  name: string;
  description: string;
  colors: { original: string; name: string; hex: string }[];
  sizes: { original: string; name: string }[];
  fabric: string;
  care: string;
  fit_notes: string;
  category_slug: string | null;
  gender: "women" | "men" | "unisex";
  tags: string[];
}

const GATEWAY = "https://ai-gateway.vercel.sh/v1/chat/completions";
// Tried in order: if Vercel's free tier refuses a model, the next one is used.
const MODELS = process.env.IMPORT_AI_MODEL
  ? [process.env.IMPORT_AI_MODEL]
  : ["anthropic/claude-haiku-5.5", "anthropic/claude-haiku-4.5", "google/gemini-2.5-flash-lite", "google/gemini-3.1-flash-lite"];

async function gatewayToken(): Promise<string | null> {
  if (process.env.AI_GATEWAY_API_KEY) return process.env.AI_GATEWAY_API_KEY;
  try {
    const { getVercelOidcToken } = await import("@vercel/oidc");
    return await getVercelOidcToken();
  } catch { return null; }
}

export async function aiAvailable() { return !!(await gatewayToken()); }

const COLOR_HEX: Record<string, string> = {
  black: "#0B0B0B", white: "#FFFFFF", "off-white": "#F4F4F4", cream: "#F3EAD3", beige: "#D8C7A6", khaki: "#C3B091", brown: "#6B4A2F", coffee: "#6F4E37",
  grey: "#8A8A8A", gray: "#8A8A8A", "dark grey": "#4A4A4A", "light grey": "#C8C8C8", navy: "#1E3A8A", blue: "#2563EB", "light blue": "#93C5FD", "sky blue": "#7DD3FC",
  green: "#16A34A", olive: "#556B2F", "army green": "#4B5320", "dark green": "#14532D", red: "#DC2626", burgundy: "#7F1D1D", "wine red": "#722F37", pink: "#F472B6",
  purple: "#7C3AED", yellow: "#FACC15", orange: "#FF6A00", apricot: "#FBCEB1", gold: "#D4AF37", silver: "#C0C0C0",
};
const ZH_COLORS: Record<string, string> = { 黑色: "Black", 白色: "White", 灰色: "Grey", 红色: "Red", 蓝色: "Blue", 绿色: "Green", 黄色: "Yellow", 粉色: "Pink", 紫色: "Purple", 卡其色: "Khaki", 咖啡色: "Coffee", 米色: "Beige", 杏色: "Apricot", 藏青色: "Navy", 军绿色: "Army green", 橙色: "Orange", 棕色: "Brown" };
export const hexFor = (name: string) => COLOR_HEX[name.toLowerCase().trim()] ?? COLOR_HEX[name.toLowerCase().split(/\s+/).pop() ?? ""] ?? "#9CA3AF";

function guessCategory(text: string, slugs: string[]): string | null {
  const t = text.toLowerCase();
  const rules: [RegExp, string][] = [
    [/hoodie|sweatshirt|pullover|卫衣/, "hoodies"], [/jacket|blazer|coat|外套|夹克/, "jackets"], [/polo/, "polos"], [/t-?shirt|\btee\b|t恤/, "t-shirts"],
    [/singlet|vest|tank top|背心/, "singlets"], [/shirt|blouse|衬衫/, "shirts"], [/jogger|sweatpant|track ?pant/, "joggers"], [/jean|denim|牛仔/, "jeans"],
    [/short|短裤/, "shorts"], [/skirt|裙子|半身裙/, "skirts"], [/jumpsuit|playsuit|romper|连体/, "jumpsuits"], [/dress|连衣裙/, "dresses"],
    [/trouser|pant|cargo|chino|裤/, "trousers"], [/set|two[- ]piece|co-?ord|套装/, "sets"], [/crop top|\btop\b|camisole|bodysuit/, "tops"],
    [/cap|hat|bag|belt|scarf|sock|帽|包/, "accessories"],
  ];
  for (const [re, slug] of rules) if (re.test(t) && slugs.includes(slug)) return slug;
  return null;
}

/** Without AI: a tidy best effort so the draft is still usable. */
export function organizeBasic(p: ImportedProduct, slugs: string[]): Organized {
  const text = `${p.title} ${p.attributes.map((a) => `${a.name} ${a.value}`).join(" ")}`;
  const gender = /women|woman|ladies|lady|female|girl|女/i.test(text) ? "women" : /\bmen\b|\bman\b|male|boy|男/i.test(text) ? "men" : "unisex";
  const fabric = p.attributes.find((a) => /material|fabric|composition|面料|材质/i.test(a.name))?.value ?? "";
  return {
    name: p.title.replace(/\b(20\d\d|new|hot sale|free shipping|wholesale|dropshipping)\b/gi, "").replace(/\s+/g, " ").trim().slice(0, 80) || "Imported product",
    description: p.description.slice(0, 1500),
    colors: p.colors.map((c) => { const name = ZH_COLORS[c.name] ?? c.name; return { original: c.name, name, hex: hexFor(name) }; }),
    sizes: p.sizes.map((s) => ({ original: s, name: s === "均码" ? "One size" : s })),
    fabric, care: "", fit_notes: "",
    category_slug: guessCategory(text, slugs), gender, tags: [],
  };
}

/** Translates and organises the product with Claude via Vercel AI Gateway. Falls back to organizeBasic. */
export async function organizeProduct(p: ImportedProduct, categories: { slug: string; name: string }[]): Promise<{ result: Organized; translated: boolean; note?: string; model?: string }> {
  const slugs = categories.map((c) => c.slug);
  const basic = organizeBasic(p, slugs);
  const token = await gatewayToken();
  if (!token) return { result: basic, translated: false, note: "AI translation isn't connected yet, so the text was kept as imported." };

  const input = {
    title: p.title, brand: p.brand, description: p.description.slice(0, 2500),
    attributes: p.attributes.slice(0, 30), colors: p.colors.map((c) => c.name), sizes: p.sizes,
    categories: categories.map((c) => `${c.slug} (${c.name})`),
  };
  const system = `You prepare supplier products for KOTARE, a contemporary clothing brand in Ghana that sells online in English.
Return ONLY a JSON object with keys:
name (short, natural English product name, max 60 characters, no brand names of the supplier, no keywords spam, no years, e.g. "Relaxed Linen Shirt"),
description (2 short paragraphs in a warm, simple voice for Ghanaian shoppers, then up to 4 lines starting with "• " for key features; no prices, no shipping promises, no supplier or marketplace names),
colors (array of {original, name, hex}: one per input colour, same order, "name" a simple English colour like "Black" or "Olive", "hex" a 6-digit hex),
sizes (array of {original, name}: one per input size, same order; convert Chinese like 均码 to "One size"; keep S/M/L/XL style),
fabric (e.g. "100% cotton", or ""), care (short care line or ""), fit_notes (one short line about fit or ""),
category_slug (one slug from the categories list that fits best, or null),
gender ("women", "men" or "unisex"),
tags (3-6 lowercase style words, e.g. "streetwear", "linen", "summer").
Translate any Chinese or other language into natural English.`;
  try {
    let res: Response | null = null, model = "";
    for (const m of MODELS) {
      model = m;
      res = await fetch(GATEWAY, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ model: m, max_tokens: 1500, temperature: 0.3, messages: [{ role: "system", content: system }, { role: "user", content: JSON.stringify(input) }] }),
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok) break;
      const body = (await res.text()).slice(0, 300);
      console.error("import ai", m, res.status, body);
      // Model not allowed on this plan or not found: try the next one. Anything else: stop.
      if (!(res.status === 403 && /tier|access|credit/i.test(body)) && res.status !== 404 && res.status !== 400) break;
    }
    if (!res || !res.ok) {
      const status = res?.status ?? 0;
      return { result: basic, translated: false, note: status === 401 ? "AI translation isn't connected yet, so the text was kept as imported." : status === 403 || status === 402 ? "AI translation needs AI Gateway credit on Vercel, so the text was kept as imported." : "AI translation was unavailable, so the text was kept as imported." };
    }
    const data = await res.json() as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content ?? "";
    const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Partial<Organized>;
    const clean = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
    const colors = p.colors.map((c, i) => {
      const a = Array.isArray(json.colors) ? json.colors[i] : undefined;
      const name = clean(a?.name, 30) || basic.colors[i].name;
      return { original: c.name, name, hex: /^#[0-9a-f]{6}$/i.test(a?.hex ?? "") ? a!.hex : hexFor(name) };
    });
    const sizes = p.sizes.map((s, i) => ({ original: s, name: clean(Array.isArray(json.sizes) ? json.sizes[i]?.name : "", 20) || basic.sizes[i].name }));
    return {
      translated: true, model,
      result: {
        name: clean(json.name, 80) || basic.name,
        description: clean(json.description, 2500) || basic.description,
        colors, sizes,
        fabric: clean(json.fabric, 120) || basic.fabric,
        care: clean(json.care, 200), fit_notes: clean(json.fit_notes, 200),
        category_slug: json.category_slug && slugs.includes(json.category_slug) ? json.category_slug : basic.category_slug,
        gender: json.gender === "women" || json.gender === "men" ? json.gender : "unisex",
        tags: Array.isArray(json.tags) ? json.tags.map((t) => clean(t, 24).toLowerCase()).filter(Boolean).slice(0, 6) : [],
      },
    };
  } catch (e) {
    console.error("import ai", e instanceof Error ? e.message : e);
    return { result: basic, translated: false, note: "AI translation failed, so the text was kept as imported." };
  }
}
