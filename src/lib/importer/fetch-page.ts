import "server-only";
import type { RawCapture } from "./types";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

async function get(url: string, accept = "text/html,application/xhtml+xml"): Promise<Response> {
  return fetch(url, {
    headers: { "user-agent": UA, accept, "accept-language": "en-GB,en;q=0.9" },
    redirect: "follow", signal: AbortSignal.timeout(12000), cache: "no-store",
  });
}

/** Reads a balanced {...} or [...] starting at `start` (handles strings and escapes). */
function balanced(text: string, start: number): string | null {
  const open = text[start], close = open === "{" ? "}" : "]";
  let depth = 0, inStr: string | null = null;
  for (let i = start; i < text.length && i - start < 3_000_000; i++) {
    const ch = text[i];
    if (inStr) { if (ch === "\\") i++; else if (ch === inStr) inStr = null; continue; }
    if (ch === '"' || ch === "'") inStr = ch;
    else if (ch === open) depth++;
    else if (ch === close && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

/** Pulls `window.X = {...}` style page data out of the HTML. */
function embeddedData(html: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const re = /(?:window\.|var\s+|let\s+|const\s+)(runParams|_d_c_|__INIT_DATA|__INITIAL_STATE__|__GLOBAL_DATA|iDetailData|__PRELOADED_STATE__|context)\s*=\s*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    let i = m.index + m[0].length;
    while (html[i] === " ") i++;
    if (html[i] !== "{" && html[i] !== "[") continue;
    const chunk = balanced(html, i);
    if (!chunk) continue;
    try { out[m[1]] = JSON.parse(chunk); } catch { /* not plain JSON */ }
  }
  const next = html.match(/<script[^>]+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (next) { try { out.__NEXT_DATA__ = JSON.parse(next[1]); } catch { /* ignore */ } }
  // Inline JSON blobs that mention SKU data (newer AliExpress / 1688 pages)
  const scripts = html.match(/<script[^>]*>([\s\S]*?)<\/script>/g) ?? [];
  scripts.forEach((s, n) => {
    if (!/skuPriceList|skuInfoMap|productSKUPropertyList|skuProps/.test(s)) return;
    const body = s.replace(/^<script[^>]*>|<\/script>$/g, "");
    const at = body.search(/[{[]/);
    if (at < 0) return;
    const chunk = balanced(body, at);
    if (chunk) { try { out[`script${n}`] = JSON.parse(chunk); } catch { /* ignore */ } }
  });
  return out;
}

export class BlockedError extends Error {}

/** Fetches a product page and collects everything useful from it. */
export async function fetchProductPage(url: string): Promise<RawCapture> {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) throw new Error("Use a full web address starting with https://");
  const local = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(u.hostname) || u.hostname.endsWith(".internal");
  if (local && process.env.IMPORT_ALLOW_LOCAL !== "1") throw new Error("That address can't be imported.");

  const raw: RawCapture = { url, globals: {} };
  // Shopify stores expose clean product JSON at /products/<handle>.js
  if (/\/products\/[^/]+/.test(u.pathname)) {
    try {
      const path = u.pathname.replace(/\/$/, "").replace(/\.(js|json)$/, "");
      const r = await get(`${u.origin}${path}.js`, "application/json");
      if (r.ok && (r.headers.get("content-type") ?? "").includes("json")) raw.globals!.shopifyProduct = await r.json();
    } catch { /* not Shopify */ }
  }

  const res = await get(url);
  const html = res.ok ? (await res.text()).slice(0, 6_000_000) : "";
  if (!res.ok && !raw.globals!.shopifyProduct) throw new Error(`The website answered with an error (${res.status}).`);

  const meta: Record<string, string> = {};
  for (const m of html.matchAll(/<meta\s+[^>]*(?:property|name|itemprop)=["']([^"']+)["'][^>]*content=["']([^"']*)["'][^>]*>/gi)) meta[m[1].toLowerCase()] ??= m[2];
  for (const m of html.matchAll(/<meta\s+[^>]*content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']([^"']+)["'][^>]*>/gi)) meta[m[2].toLowerCase()] ??= m[1];
  raw.meta = meta;
  raw.title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim();
  raw.h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, "").trim();
  raw.jsonld = [];
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { raw.jsonld.push(JSON.parse(m[1].trim())); } catch { /* ignore broken JSON-LD */ }
  }
  Object.assign(raw.globals!, embeddedData(html));
  raw.images = [...html.matchAll(/<img[^>]+(?:data-src|data-original|src)=["']([^"']+\.(?:jpe?g|png|webp)[^"']*)["']/gi)].map((m) => m[1]).slice(0, 40);

  const looksBlocked = /captcha|punish|x5secdata|sec\.1688|login\.1688|slide to verify|Please slide/i.test(html) || res.url.includes("login");
  if (looksBlocked && !raw.jsonld.length && !raw.globals!.shopifyProduct && !Object.keys(raw.globals!).length) {
    throw new BlockedError("This website blocked the automatic reader (it asked for a captcha or a login). Open the product in your browser and use the “Send to KOTARE” button instead.");
  }
  return raw;
}
