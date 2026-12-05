import "server-only";
import { env } from "@/lib/env";
import { formatGHS } from "@/lib/money";

export const esc = (s: string | null | undefined) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const NAVY = "#0B1F2A", BLUE = "#0A5C8A", ORANGE = "#FF6A00", SAND = "#F5F1EA", MUTED = "#64748B", BODY = "#334155";

export function button(label: string, href: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0"><tr><td style="border-radius:999px;background:${BLUE}">
<a href="${esc(href)}" style="display:inline-block;padding:14px 28px;color:#FFFFFF;font-weight:bold;font-size:16px;text-decoration:none;border-radius:999px">${esc(label)}</a></td></tr></table>`;
}

export function p(text: string) {
  return `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:${BODY}">${text}</p>`;
}

export function h1(text: string) {
  return `<h1 style="margin:0 0 14px;font-size:26px;line-height:1.25;color:${NAVY}">${text}</h1>`;
}

export function codeBox(code: string, line: string, small?: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${NAVY};border-radius:14px;margin:8px 0 6px"><tr><td align="center" style="padding:24px 16px">
<p style="margin:0;font-size:30px;font-weight:bold;letter-spacing:3px;color:#FFFFFF;font-family:'Courier New',monospace">${esc(code)}</p>
<p style="margin:10px 0 0;font-size:16px;color:#FF9A4D;font-weight:bold">${esc(line)}</p>
${small ? `<p style="margin:8px 0 0;font-size:13px;color:#9FC3D8">${esc(small)}</p>` : ""}</td></tr></table>`;
}

export interface EmailItem { name: string; variant?: string | null; qty: number; price: number; image?: string | null }

export function itemsTable(items: EmailItem[]) {
  const rows = items.map((i) => `<tr>
<td width="64" style="padding:10px 0;vertical-align:top">${i.image ? `<img src="${esc(abs(i.image))}" width="56" height="70" alt="" style="display:block;border-radius:8px;object-fit:cover;background:${SAND}">` : `<div style="width:56px;height:70px;border-radius:8px;background:${SAND}"></div>`}</td>
<td style="padding:10px 12px;vertical-align:top;font-size:15px;color:${NAVY}"><b>${esc(i.name)}</b>${i.variant ? `<br><span style="color:${MUTED};font-size:13px">${esc(i.variant)}</span>` : ""}<br><span style="color:${MUTED};font-size:13px">Qty ${i.qty}</span></td>
<td align="right" style="padding:10px 0;vertical-align:top;font-size:15px;color:${NAVY};white-space:nowrap">${formatGHS(i.price * i.qty)}</td></tr>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #E5E7EB;border-bottom:1px solid #E5E7EB;margin:10px 0 14px">${rows}</table>`;
}

export function totalsTable(rows: [string, string, boolean?][]) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;color:${BODY};margin-bottom:18px">${rows.map(([l, v, bold]) =>
    `<tr><td style="padding:3px 0;${bold ? `font-weight:bold;color:${NAVY};font-size:17px;padding-top:8px` : ""}">${esc(l)}</td><td align="right" style="padding:3px 0;${bold ? `font-weight:bold;color:${NAVY};font-size:17px;padding-top:8px` : ""}">${esc(v)}</td></tr>`).join("")}</table>`;
}

export function infoBox(title: string, lines: string[]) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${SAND};border-radius:12px;margin:0 0 16px"><tr><td style="padding:16px 18px;font-size:14px;line-height:1.6;color:${BODY}">
<b style="color:${NAVY}">${esc(title)}</b><br>${lines.filter(Boolean).map(esc).join("<br>")}</td></tr></table>`;
}

export function abs(url: string) {
  return /^https?:\/\//.test(url) ? url : `${env.siteUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}

/** Wraps content in the KOTARE email shell. */
export function shell(o: { title: string; preheader: string; body: string; unsubscribeUrl?: string; footerNote?: string }) {
  const site = env.siteUrl.replace(/^https?:\/\//, "");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.title)}</title></head>
<body style="margin:0;background:${SAND};font-family:Arial,Helvetica,sans-serif;color:${NAVY}">
<div style="display:none;max-height:0;overflow:hidden">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${SAND};padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:16px;overflow:hidden">
<tr><td style="padding:26px 32px 6px"><a href="${env.siteUrl}"><img src="${env.siteUrl}/brand/kotare-logo-email.png" width="150" height="34" alt="KOTARE" style="display:block;border:0"></a></td></tr>
<tr><td style="padding:16px 32px 8px">${o.body}</td></tr>
<tr><td style="padding:8px 32px 26px;font-size:12px;line-height:1.6;color:${MUTED};border-top:1px solid #F1F5F9">
${o.footerNote ? `${o.footerNote}<br><br>` : ""}Questions? Reply to this email or visit <a href="${env.siteUrl}/pages/contact" style="color:${MUTED}">${esc(site)}/pages/contact</a>.<br>
KOTARE · Style within reach${o.unsubscribeUrl ? ` · <a href="${esc(o.unsubscribeUrl)}" style="color:${MUTED}">Unsubscribe</a>` : ""}</td></tr>
</table></td></tr></table></body></html>`;
}

/** Plain-text version: strips tags from the body. */
export function toText(html: string) {
  return html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<br\s*\/?>/g, "\n").replace(/<\/(p|tr|h1|div)>/g, "\n")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, "$2 ($1)").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
