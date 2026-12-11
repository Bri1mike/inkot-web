import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { emailConfigured, sendEmail } from "@/lib/brevo";
import { env } from "@/lib/env";
import { formatGHS } from "@/lib/money";
import { sendWelcome, unsubscribeUrl } from "@/lib/welcome-email";
import { abs, button, codeBox, esc, h1, infoBox, itemsTable, p, shell, toText, totalsTable, type EmailItem } from "./layout";

type Row = { id: string; kind: string; to_email: string; payload: Record<string, unknown>; attempts: number };
type Rendered = { subject: string; html: string; tags: string[]; unsubscribe?: string } | null;

/** Promotional emails respect unsubscribes; order emails always go out. */
const MARKETING = new Set(["abandoned_bag", "wishlist_sale", "review_request", "referral_code"]);

const sb = () => createAdminClient();
const firstName = (n: string | null | undefined) => (n ?? "").trim().split(/\s+/)[0] || "there";

async function loadOrder(id: string) {
  const { data } = await sb().from("orders")
    .select("*, order_items(product_name, variant_label, quantity, unit_price_pesewas, image_url, variant_id), pickup_points(name, address, city, hours, phone), delivery_zones(name, eta_min_days, eta_max_days)")
    .eq("id", id).maybeSingle();
  return data as null | (Record<string, never> & {
    id: string; order_number: string; access_token: string; full_name: string; email: string; phone: string; status: string;
    delivery_method: string; payment_method: string; payment_status: string; subtotal_pesewas: number; delivery_pesewas: number;
    discount_pesewas: number; total_pesewas: number; address_line: string; landmark: string | null; city: string; region: string;
    courier: string | null; tracking_code: string | null;
    order_items: { product_name: string; variant_label: string | null; quantity: number; unit_price_pesewas: number; image_url: string | null; variant_id: string }[];
    pickup_points: { name: string; address: string; city: string; hours: string | null; phone: string | null } | null;
    delivery_zones: { name: string; eta_min_days: number; eta_max_days: number } | null;
  });
}

type Order = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

const items = (o: Order): EmailItem[] => o.order_items.map((i) => ({ name: i.product_name, variant: i.variant_label, qty: i.quantity, price: i.unit_price_pesewas, image: i.image_url }));
const orderLink = (o: Order) => `${env.siteUrl}/track/${o.order_number}?token=${o.access_token}`;
const totals = (o: Order) => totalsTable([
  ["Subtotal", formatGHS(o.subtotal_pesewas)],
  [o.delivery_method === "pickup" ? "Pickup" : "Delivery", o.delivery_pesewas ? formatGHS(o.delivery_pesewas) : "Free"],
  ...(o.discount_pesewas ? [["Discount", `−${formatGHS(o.discount_pesewas)}`] as [string, string]] : []),
  [o.payment_method === "cod" && o.payment_status !== "paid" ? "To pay on delivery" : "Total paid", formatGHS(o.total_pesewas), true],
]);
const where = (o: Order) => o.delivery_method === "pickup" && o.pickup_points
  ? infoBox("Collect from", [o.pickup_points.name, `${o.pickup_points.address}, ${o.pickup_points.city}`, o.pickup_points.hours ? `Open: ${o.pickup_points.hours}` : "", "Bring your order number."])
  : infoBox("Delivering to", [o.full_name, o.address_line, o.landmark ? `Near ${o.landmark}` : "", `${o.city}, ${o.region}`, o.phone]);

async function render(row: Row): Promise<Rendered> {
  const pl = row.payload as Record<string, string | number | null>;
  switch (row.kind) {
    case "order_confirmed":
    case "order_ready_pickup":
    case "order_shipped":
    case "order_delivered":
    case "order_cancelled":
    case "order_refunded": {
      const o = await loadOrder(String(pl.order_id));
      if (!o) return null;
      const n = esc(o.order_number);
      const eta = o.delivery_zones ? `${o.delivery_zones.eta_min_days}–${o.delivery_zones.eta_max_days} working days` : null;
      const cod = o.payment_method === "cod" && o.payment_status !== "paid";
      const parts: Record<string, () => { subject: string; pre: string; top: string; showItems: boolean }> = {
        order_confirmed: () => ({
          subject: `Order ${o.order_number} confirmed`, pre: "Thank you! We're getting your order ready.",
          top: h1(`Thank you, ${esc(firstName(o.full_name))}!`) + p(`We've received your order <b>${n}</b> and we're getting it ready.${o.delivery_method === "pickup" ? " We'll email you as soon as it's ready to collect." : eta ? ` Delivery usually takes ${eta} once it's on its way.` : ""}`)
            + (cod ? p(`You chose <b>pay on delivery</b>: please have <b>${formatGHS(o.total_pesewas)}</b> ready in cash or Mobile Money.`) : ""),
          showItems: true,
        }),
        order_ready_pickup: () => ({
          subject: `Your order ${o.order_number} is ready to collect`, pre: "Come and pick it up whenever suits you.",
          top: h1("Ready to collect") + p(`Good news, ${esc(firstName(o.full_name))}: order <b>${n}</b> is packed and waiting for you.${cod ? ` Please bring <b>${formatGHS(o.total_pesewas)}</b>.` : ""}`),
          showItems: false,
        }),
        order_shipped: () => ({
          subject: `Your order ${o.order_number} is on its way`, pre: "Your KOTARE pieces have left us.",
          top: h1("It's on its way!") + p(`Order <b>${n}</b> has left us${o.courier ? ` with <b>${esc(o.courier)}</b>` : ""}.${eta ? ` Expect it within ${eta}.` : ""} Our rider will call you before delivery, so keep your phone close.`)
            + (o.tracking_code ? p(`Tracking number: <b>${esc(o.tracking_code)}</b>`) : "") + (cod ? p(`Amount to pay on delivery: <b>${formatGHS(o.total_pesewas)}</b>.`) : ""),
          showItems: false,
        }),
        order_delivered: () => ({
          subject: `Delivered: order ${o.order_number}`, pre: "We hope you love your new pieces.",
          top: h1("Delivered. Enjoy!") + p(`Order <b>${n}</b> has been ${o.delivery_method === "pickup" ? "collected" : "delivered"}. We hope you love it. If anything isn't right, you have 3 days to <a href="${env.siteUrl}/pages/return-policy" style="color:#0A5C8A">request a return or exchange</a>.`),
          showItems: false,
        }),
        order_cancelled: () => ({
          subject: `Order ${o.order_number} cancelled`, pre: "Your order has been cancelled.",
          top: h1("Order cancelled") + p(`Order <b>${n}</b> has been cancelled.${o.payment_status === "paid" ? " Your refund is being processed and we'll email you when it's sent." : ""} If you didn't expect this, please reply to this email.`),
          showItems: true,
        }),
        order_refunded: () => ({
          subject: `Refund sent for order ${o.order_number}`, pre: "Your refund is on its way.",
          top: h1("Your refund is on its way") + p(`We've refunded order <b>${n}</b> to your original payment method. Your bank or mobile network may take a few working days to show it.`),
          showItems: false,
        }),
      };
      const c = parts[row.kind]();
      const body = c.top + (c.showItems ? itemsTable(items(o)) + totals(o) : "") + (row.kind !== "order_refunded" && row.kind !== "order_cancelled" ? where(o) : "")
        + button(row.kind === "order_delivered" ? "Shop new arrivals" : "Track your order", row.kind === "order_delivered" ? `${env.siteUrl}/shop?sort=new` : orderLink(o));
      return { subject: c.subject, html: shell({ title: c.subject, preheader: c.pre, body }), tags: ["order", row.kind] };
    }

    case "abandoned_bag": {
      const o = await loadOrder(String(pl.order_id));
      if (!o) return null;
      const code = pl.code ? String(pl.code) : null;
      const link = `${env.siteUrl}/cart/restore?o=${o.order_number}&t=${o.access_token}${code ? `&promo=${code}` : ""}`;
      const subject = code ? `Your pieces are waiting, with ${pl.percent}% off` : "Your pieces are waiting";
      const unsub = unsubscribeUrl(row.to_email);
      const body = h1("Still thinking it over?") + p(`Hi ${esc(firstName(o.full_name))}, you left these in your bag. We've saved them for you, but stock is limited.`)
        + itemsTable(items(o))
        + (code ? codeBox(code, `${pl.percent}% off when you finish your order`, "Valid for 3 days, one use") : "")
        + button("Complete my order", link)
        + p(`Questions about size or delivery? <a href="${env.siteUrl}/pages/contact" style="color:#0A5C8A">Message us</a> and we'll help.`);
      return { subject, html: shell({ title: subject, preheader: "You left something in your bag.", body, unsubscribeUrl: unsub }), tags: ["abandoned"], unsubscribe: unsub };
    }

    case "back_in_stock": {
      const { data: v } = await sb().from("product_variants").select("size, color, products(name, slug, product_media(url, kind, sort_order))").eq("id", String(pl.variant_id)).maybeSingle();
      const prod = (v as unknown as { size: string | null; color: string | null; products: { name: string; slug: string; product_media: { url: string; kind: string; sort_order: number }[] } } | null);
      if (!prod) return null;
      const img = prod.products.product_media.filter((m) => m.kind === "image").sort((a, b) => a.sort_order - b.sort_order)[0]?.url;
      const label = [prod.color, prod.size].filter(Boolean).join(" / ");
      const subject = `Back in stock: ${prod.products.name}${prod.size ? ` (${prod.size})` : ""}`;
      const body = h1("It's back!") + p(`<b>${esc(prod.products.name)}</b>${label ? ` in <b>${esc(label)}</b>` : ""} is back in stock. Popular sizes go quickly, so grab yours now.`)
        + (img ? `<a href="${env.siteUrl}/product/${prod.products.slug}"><img src="${esc(abs(img))}" width="240" alt="" style="display:block;border-radius:12px;margin:8px 0"></a>` : "")
        + button("Shop it now", `${env.siteUrl}/product/${prod.products.slug}`);
      return { subject, html: shell({ title: subject, preheader: "The size you wanted is available again.", body, footerNote: "You asked us to tell you when this was back. We won't email you about it again." }), tags: ["back_in_stock"] };
    }

    case "wishlist_sale": {
      const { data: prod } = await sb().from("products").select("name, slug, product_media(url, kind, sort_order)").eq("id", String(pl.product_id)).maybeSingle();
      if (!prod) return null;
      const img = (prod.product_media as { url: string; kind: string; sort_order: number }[]).filter((m) => m.kind === "image").sort((a, b) => a.sort_order - b.sort_order)[0]?.url;
      const oldP = Number(pl.old_price), newP = Number(pl.new_price);
      const subject = `Price drop: ${prod.name} is now ${formatGHS(newP)}`;
      const unsub = unsubscribeUrl(row.to_email);
      const body = h1("Something on your wishlist is on sale") + p(`<b>${esc(prod.name)}</b> is now <b style="color:#FF6A00">${formatGHS(newP)}</b> <span style="text-decoration:line-through;color:#64748B">${formatGHS(oldP)}</span>. Save ${Math.round((1 - newP / oldP) * 100)}% while stock lasts.`)
        + (img ? `<a href="${env.siteUrl}/product/${prod.slug}"><img src="${esc(abs(img))}" width="240" alt="" style="display:block;border-radius:12px;margin:8px 0"></a>` : "")
        + button("Get it now", `${env.siteUrl}/product/${prod.slug}`);
      return { subject, html: shell({ title: subject, preheader: "A piece you saved just got cheaper.", body, unsubscribeUrl: unsub }), tags: ["wishlist"], unsubscribe: unsub };
    }

    case "review_request": {
      const o = await loadOrder(String(pl.order_id));
      if (!o) return null;
      const subject = "How do you like your KOTARE pieces?";
      const unsub = unsubscribeUrl(row.to_email);
      const body = h1(`How was it, ${esc(firstName(o.full_name))}?`) + p("Your review helps other shoppers choose the right size and helps us get better. It takes less than a minute, and you can add a photo.")
        + itemsTable(items(o)) + button("Write a review", `${env.siteUrl}/review/${o.order_number}?token=${o.access_token}`);
      return { subject, html: shell({ title: subject, preheader: "Tell us how it fits.", body, unsubscribeUrl: unsub }), tags: ["review_request"], unsubscribe: unsub };
    }

    case "referral_code": {
      const subject = `Give ${formatGHS(Number(pl.friend))}, get ${formatGHS(Number(pl.reward))}`;
      const unsub = unsubscribeUrl(row.to_email);
      const body = h1("Share KOTARE with your friends") + p(`Thanks for shopping with us! Here's your personal share code. Friends get <b>${formatGHS(Number(pl.friend))} off</b> their first order${Number(pl.min) ? ` over ${formatGHS(Number(pl.min))}` : ""}, and when they pay, we'll email you <b>${formatGHS(Number(pl.reward))} off</b> your next order.`)
        + codeBox(String(pl.code), `${formatGHS(Number(pl.friend))} off for your friends`, "Share it on WhatsApp, Instagram or anywhere")
        + button("Share on WhatsApp", `https://wa.me/?text=${encodeURIComponent(`I shop at KOTARE. Use my code ${pl.code} for ${formatGHS(Number(pl.friend))} off your first order: ${env.siteUrl}/?promo=${pl.code}`)}`)
        + p(`Or send this link: <a href="${env.siteUrl}/?promo=${esc(String(pl.code))}" style="color:#0A5C8A">${esc(env.siteUrl.replace(/^https?:\/\//, ""))}/?promo=${esc(String(pl.code))}</a>`);
      return { subject, html: shell({ title: subject, preheader: "Your personal share code is inside.", body, unsubscribeUrl: unsub }), tags: ["referral"], unsubscribe: unsub };
    }

    case "referral_reward": {
      const until = pl.ends_at ? new Date(String(pl.ends_at)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null;
      const subject = `You earned ${formatGHS(Number(pl.amount))} off`;
      const body = h1("Thank you for sharing KOTARE!") + p(`Your friend ${esc(String(pl.friend || ""))} just placed their first order with your code. Here's your reward:`)
        + codeBox(String(pl.code), `${formatGHS(Number(pl.amount))} off your next order`, until ? `Valid until ${until}, one use` : "One use")
        + button("Treat yourself", `${env.siteUrl}/?promo=${pl.code}`);
      return { subject, html: shell({ title: subject, preheader: "Your referral reward is inside.", body }), tags: ["referral_reward"] };
    }

    case "model_application":
    case "model_application_team": {
      const { data: a } = await sb().from("model_applications").select("*").eq("id", String(pl.application_id)).maybeSingle();
      if (!a) return null;
      if (row.kind === "model_application") {
        const subject = "We've got your KOTARE model application";
        const body = h1(`Thanks for applying, ${esc(firstName(a.full_name))}!`)
          + p("We've received your application to model for KOTARE. Our team looks at every application and will get in touch by email or WhatsApp when there's a shoot that fits you.")
          + infoBox("What happens next", [
            "We review your photos and details.",
            "If you're a fit, we contact you with the date, place and outfits.",
            "You agree to the details, including how photos will be used, before any shoot.",
          ])
          + p(`<b>Stay safe:</b> KOTARE will only contact you from this email address or our official WhatsApp, and we will <b>never</b> ask you to pay to model. If anyone asks you for money in our name, please tell us.`)
          + button("Follow our latest drops", `${env.siteUrl}/shop?sort=new`);
        return { subject, html: shell({ title: subject, preheader: "Our team will be in touch when there's a shoot that fits.", body }), tags: ["model_application"] };
      }
      const age = Math.floor((Date.now() - new Date(a.date_of_birth).getTime()) / (365.25 * 86400_000));
      const subject = `New model application: ${a.full_name}`;
      const body = h1("New model application")
        + infoBox(a.full_name, [
          `${age} years old · ${a.city}`,
          `Models: ${({ women: "Womenswear", men: "Menswear", both: "Womenswear and menswear" } as Record<string, string>)[a.model_for] ?? a.model_for}`,
          [a.height_cm && `${a.height_cm} cm`, a.top_size && `Top ${a.top_size}`, a.bottom_size && `Bottom ${a.bottom_size}`].filter(Boolean).join(" · "),
          `Experience: ${({ none: "None yet", some: "A little", professional: "Professional" } as Record<string, string>)[a.experience] ?? a.experience}`,
          a.instagram ? `Instagram: @${a.instagram}` : "", a.tiktok ? `TikTok: @${a.tiktok}` : "",
          `${a.phone} · ${a.email}`,
        ])
        + (a.about ? p(esc(a.about)) : "")
        + button("See photos and reply", `${env.siteUrl}/admin/models`);
      return { subject, html: shell({ title: subject, preheader: `${a.full_name}, ${a.city}`, body }), tags: ["model_application_team"] };
    }
  }
  return null;
}

/** Sends due emails from the outbox. Safe to run often and in parallel. */
export async function processEmailQueue(limit = 40): Promise<{ sent: number; failed: number; skipped: number; scheduled?: unknown }> {
  const admin = sb();
  const { data: scheduled } = await admin.rpc("run_email_scheduler");
  if (!emailConfigured()) return { sent: 0, failed: 0, skipped: 0, scheduled };
  const { data: rows, error } = await admin.rpc("claim_email_batch", { p_limit: limit });
  if (error) { console.error("claim_email_batch", error.message); return { sent: 0, failed: 0, skipped: 0, scheduled }; }
  let sent = 0, failed = 0, skipped = 0;
  const optouts = new Set<string>();
  const marketing = (rows as Row[] ?? []).filter((r) => MARKETING.has(r.kind)).map((r) => r.to_email);
  if (marketing.length) {
    const { data } = await admin.from("email_optouts").select("email").in("email", marketing);
    (data ?? []).forEach((d) => optouts.add(d.email));
  }
  for (const row of (rows as Row[]) ?? []) {
    const done = (status: "sent" | "failed" | "skipped" | "pending", err?: string) =>
      admin.from("email_outbox").update({
        status, last_error: err?.slice(0, 500) ?? null, sent_at: status === "sent" ? new Date().toISOString() : null,
        send_after: status === "pending" ? new Date(Date.now() + 5 * 60_000 * row.attempts).toISOString() : undefined,
      }).eq("id", row.id);
    try {
      if (MARKETING.has(row.kind) && optouts.has(row.to_email)) { await done("skipped", "unsubscribed"); skipped++; continue; }
      if (row.kind === "welcome") {
        const r = await sendWelcome(String(row.payload.subscriber_id));
        if (r === "failed") throw new Error("welcome failed");
        await done(r === "sent" ? "sent" : "skipped"); r === "sent" ? sent++ : skipped++;
        continue;
      }
      const mail = await render(row);
      if (!mail) { await done("skipped", "nothing to send"); skipped++; continue; }
      await sendEmail({ to: row.to_email, subject: mail.subject, html: mail.html, text: toText(mail.html), tags: mail.tags, unsubscribeUrl: mail.unsubscribe });
      await done("sent"); sent++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("email", row.kind, msg);
      await done(row.attempts >= 5 ? "failed" : "pending", msg); failed++;
    }
  }
  return { sent, failed, skipped, scheduled };
}
