import "server-only";

/**
 * Brevo (email) connection. Needs these Vercel environment variables:
 *   BREVO_API_KEY      — from Brevo → SMTP & API → API keys
 *   BREVO_LIST_ID      — the list subscribers join (number shown in Brevo → Contacts → Lists)
 *   EMAIL_FROM         — e.g. hello@kotaregh.com (must be a verified sender in Brevo)
 *   EMAIL_FROM_NAME    — e.g. KOTARE
 * Without them, emails are skipped and listed as "not sent" in Admin → Subscribers.
 */
const API = "https://api.brevo.com/v3";

export function emailConfigured() {
  return Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);
}

async function call(path: string, init: { method: string; body?: unknown }) {
  const res = await fetch(API + path, {
    method: init.method,
    headers: { "api-key": process.env.BREVO_API_KEY ?? "", "content-type": "application/json", accept: "application/json" },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Brevo ${init.method} ${path} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return res.status === 204 ? null : res.json().catch(() => null);
}

export async function sendEmail(msg: { to: string; subject: string; html: string; text: string; tags?: string[]; unsubscribeUrl?: string }) {
  if (!emailConfigured()) return { skipped: true as const };
  await call("/smtp/email", {
    method: "POST",
    body: {
      sender: { email: process.env.EMAIL_FROM, name: process.env.EMAIL_FROM_NAME || "KOTARE" },
      to: [{ email: msg.to }],
      subject: msg.subject,
      htmlContent: msg.html,
      textContent: msg.text,
      tags: msg.tags,
      headers: msg.unsubscribeUrl ? { "List-Unsubscribe": `<${msg.unsubscribeUrl}>` } : undefined,
    },
  });
  return { skipped: false as const };
}

/** Adds (or updates) a contact and puts them on the subscribers list used for promotions. */
export async function addToMarketingList(email: string) {
  const listId = Number(process.env.BREVO_LIST_ID);
  if (!process.env.BREVO_API_KEY || !listId) return { skipped: true as const };
  await call("/contacts", { method: "POST", body: { email, listIds: [listId], updateEnabled: true } });
  return { skipped: false as const };
}

/** Stops all marketing email to this address in Brevo. */
export async function unsubscribeEverywhere(email: string) {
  if (!process.env.BREVO_API_KEY) return { skipped: true as const };
  await call(`/contacts/${encodeURIComponent(email)}?identifierType=email_id`, { method: "PUT", body: { emailBlacklisted: true } }).catch((e: Error) => {
    if (!/\(404\)/.test(e.message)) throw e; // not in Brevo yet: nothing to stop
  });
  return { skipped: false as const };
}
