import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { addToMarketingList, sendEmail } from "@/lib/brevo";
import { env } from "@/lib/env";
import { formatGHS } from "@/lib/money";

// ----------------------------------------------------------------------------- unsubscribe links
function secret() {
  return process.env.UNSUBSCRIBE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-only-secret";
}
export function unsubscribeToken(email: string) {
  return createHmac("sha256", secret()).update("unsubscribe:" + email.toLowerCase()).digest("base64url").slice(0, 32);
}
export function verifyUnsubscribeToken(email: string, token: string) {
  const a = Buffer.from(unsubscribeToken(email)), b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function unsubscribeUrl(email: string) {
  return `${env.siteUrl}/unsubscribe?e=${encodeURIComponent(email)}&t=${unsubscribeToken(email)}`;
}

// ----------------------------------------------------------------------------- template
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function welcomeEmail(o: { email: string; code: string; percent: number; minSubtotal: number; endsAt: string | null }) {
  const shop = `${env.siteUrl}/?promo=${encodeURIComponent(o.code)}&utm_source=email&utm_medium=welcome`;
  const until = o.endsAt ? new Date(o.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Accra" }) : null;
  const terms = [
    `${o.percent}% off your first order`,
    o.minSubtotal > 0 ? `over ${formatGHS(o.minSubtotal)}` : null,
  ].filter(Boolean).join(" ");
  const small = [`One use only.`, until ? `Valid until ${until}.` : null, `Not valid with other codes.`].filter(Boolean).join(" ");
  const unsub = unsubscribeUrl(o.email);
  const subject = `Welcome to KOTARE: here's ${o.percent}% off your first order`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#F5F1EA;font-family:Arial,Helvetica,sans-serif;color:#0B1F2A">
<div style="display:none;max-height:0;overflow:hidden">Your code ${esc(o.code)} is inside: ${esc(terms)}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F1EA;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:16px;overflow:hidden">
  <tr><td style="padding:28px 32px 8px"><a href="${env.siteUrl}"><img src="${env.siteUrl}/brand/kotare-logo-email.png" width="170" height="39" alt="KOTARE" style="display:block;border:0"></a></td></tr>
  <tr><td style="padding:16px 32px 0">
    <h1 style="margin:0;font-size:28px;line-height:1.2;color:#0B1F2A">Welcome to KOTARE.</h1>
    <p style="margin:14px 0 0;font-size:16px;line-height:1.6;color:#334155">Thanks for joining us. Like the kingfisher our name comes from, we pick every piece with a sharp eye, show it to you on video, and list real measurements so it fits the way you expect.</p>
    <p style="margin:14px 0 0;font-size:16px;line-height:1.6;color:#334155">Here's a little something to start with:</p>
  </td></tr>
  <tr><td style="padding:22px 32px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0B1F2A;border-radius:14px"><tr><td align="center" style="padding:26px 16px">
      <p style="margin:0;font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#9FC3D8">Your welcome code</p>
      <p style="margin:10px 0 0;font-size:30px;font-weight:bold;letter-spacing:3px;color:#FFFFFF;font-family:'Courier New',monospace">${esc(o.code)}</p>
      <p style="margin:10px 0 0;font-size:16px;color:#FF9A4D;font-weight:bold">${esc(terms)}</p>
    </td></tr></table>
  </td></tr>
  <tr><td align="center" style="padding:0 32px">
    <a href="${shop}" style="display:inline-block;background:#0A5C8A;color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 28px;border-radius:999px">Start shopping</a>
    <p style="margin:12px 0 0;font-size:13px;color:#64748B">Tap the button and your code is added at checkout, or type it in yourself.</p>
  </td></tr>
  <tr><td style="padding:24px 32px 8px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#334155"><tr>
      <td width="33%" style="padding:8px;text-align:center"><b style="color:#0B1F2A">See it on video</b><br>Every piece filmed</td>
      <td width="33%" style="padding:8px;text-align:center"><b style="color:#0B1F2A">Real measurements</b><br>No guessing your size</td>
      <td width="33%" style="padding:8px;text-align:center"><b style="color:#0B1F2A">Nationwide</b><br>MoMo, card or on delivery</td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:8px 32px 28px;font-size:12px;line-height:1.6;color:#64748B">${esc(small)} You'll also get early access to new drops and offers. <br><br>
    You're receiving this because you subscribed at ${esc(env.siteUrl.replace(/^https?:\/\//, ""))}. <a href="${unsub}" style="color:#64748B">Unsubscribe</a> · <a href="${env.siteUrl}/pages/privacy-policy" style="color:#64748B">Privacy policy</a></td></tr>
</table>
</td></tr></table></body></html>`;
  const text = `Welcome to KOTARE.

Thanks for joining us. Here's your welcome code:

${o.code}
${terms}
${small}

Shop now (code added at checkout): ${shop}

Unsubscribe: ${unsub}`;
  return { subject, html, text, unsub };
}

// ----------------------------------------------------------------------------- sending
/** Issues (once) and emails the welcome code, and adds the subscriber to the promotions list. */
export async function sendWelcome(subscriberId: string): Promise<"sent" | "skipped" | "no_offer" | "failed"> {
  const sb = createAdminClient();
  const { data: sub } = await sb.from("newsletter_subscribers").select("id, email, unsubscribed_at").eq("id", subscriberId).maybeSingle();
  if (!sub?.email || sub.unsubscribed_at) return "no_offer";
  // 1. The code is created first, so a Brevo problem never loses it.
  const { data: code, error } = await sb.rpc("issue_welcome_code", { p_subscriber_id: sub.id });
  if (error) { console.error("welcome code", error.message); return "failed"; }
  // 2. Joining the promotions list is best-effort and retried later.
  try {
    const marketing = await addToMarketingList(sub.email);
    if (!marketing.skipped) await sb.from("newsletter_subscribers").update({ email_synced_at: new Date().toISOString() }).eq("id", sub.id);
  } catch (e) { console.error("brevo list", e instanceof Error ? e.message : e); }
  if (!code) return "no_offer";
  const c = code as { code: string; percent: number; min_subtotal_pesewas: number; ends_at: string | null; used: boolean };
  if (c.used) return "no_offer";
  // 3. The email itself.
  try {
    const mail = welcomeEmail({ email: sub.email, code: c.code, percent: c.percent, minSubtotal: c.min_subtotal_pesewas, endsAt: c.ends_at });
    const r = await sendEmail({ to: sub.email, subject: mail.subject, html: mail.html, text: mail.text, tags: ["welcome"], unsubscribeUrl: mail.unsub });
    if (r.skipped) return "skipped";
    await sb.from("newsletter_subscribers").update({ welcome_sent_at: new Date().toISOString() }).eq("id", sub.id);
    return "sent";
  } catch (e) {
    console.error("welcome email", e instanceof Error ? e.message : e);
    return "failed";
  }
}
