/** What we know about a product page before it's turned into a product. */
export interface RawCapture {
  url: string;
  title?: string;
  h1?: string;
  jsonld?: unknown[];
  meta?: Record<string, string>;
  /** Page data objects (window.runParams, __INIT_DATA, Shopify product JSON...). */
  globals?: Record<string, unknown>;
  images?: string[];
  priceText?: string[];
  descriptionText?: string;
}

export interface ImportedOption { name: string; image?: string | null }
export interface ImportedVariant { color?: string | null; size?: string | null; price?: number | null; available?: boolean }

/** A product read from a page, before translation, pricing and saving. */
export interface ImportedProduct {
  sourceUrl: string;
  site: string;
  title: string;
  description: string;
  images: string[];
  price: number | null;
  currency: string | null;
  colors: ImportedOption[];
  sizes: string[];
  variants: ImportedVariant[];
  attributes: { name: string; value: string }[];
  brand?: string | null;
}

export const SITE_NAMES: Record<string, string> = {
  aliexpress: "AliExpress", "1688": "1688", taobao: "Taobao", shein: "SHEIN", jumia: "Jumia", amazon: "Amazon", shopify: "Shopify store", web: "Website",
};

export function siteOf(url: string): string {
  let host = "";
  try { host = new URL(url).hostname.toLowerCase(); } catch { return "web"; }
  if (host.includes("aliexpress")) return "aliexpress";
  if (host.endsWith("1688.com")) return "1688";
  if (host.includes("taobao") || host.includes("tmall")) return "taobao";
  if (host.includes("shein")) return "shein";
  if (host.includes("jumia")) return "jumia";
  if (host.includes("amazon.")) return "amazon";
  return "web";
}
