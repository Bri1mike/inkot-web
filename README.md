# KOTARE — Style Within Reach

The online store and stock management system for KOTARE. It has two parts:

- **Storefront**: video-first product pages, cart, Mobile Money and card checkout through Paystack, nationwide delivery zones, order tracking and customer accounts.
- **Admin** (`/admin`): dashboard, orders and fulfilment, products and variants (SKUs), photo and video uploads, live inventory, an append-only stock ledger, stock takes, and purchase orders with landed-cost calculation.

**Stack:** Next.js 16 (App Router) · Supabase (Postgres, Auth, Storage) · Paystack · Tailwind CSS 4

---

## How the stock system works

| Concept | What it means |
|---|---|
| **Variant / SKU** | Every colour × size combination is a variant with its own SKU (e.g. `INK-TS-001-BLK-L`), price override, measurements and reorder point. |
| **Stock ledger** | Every change to stock is a row in `stock_movements`: receipt, sale, return, damage, count correction, adjustment or production use. Rows **can never be edited or deleted**. A correction is recorded as a new row. |
| **On hand / Reserved / Available** | When a customer starts checkout, items are **reserved** for 30 minutes so nobody else can buy them. When payment is confirmed, the reservation becomes a sale. If they don't pay, the hold is released automatically. |
| **Landed cost** | When you receive a purchase order, the system adds the supplier price × exchange rate to that line's share of shipping, duties and other costs. Each SKU keeps a **weighted average cost**, so the dashboard shows true gross profit. |
| **Blanks** | Products marked "Blank garment" are tracked separately and are ready for KOTARE Create printing. |

All money is stored in **pesewas** (GH₵1 = 100) to avoid rounding errors. Prices, totals, stock reservations and payment confirmation all run **inside the database** (`supabase/migrations/…_stock_and_order_functions.sql`), so a bug or tampered request in the website cannot oversell, change a price or skip payment.

---

## Setup (about 30 minutes)

### 1. Create the Supabase project
1. Create a project at [supabase.com](https://supabase.com). Pick a region close to Ghana, such as `eu-west` (London/Frankfurt).
2. Open **SQL Editor** and run each file in `supabase/migrations/` **in order** (`…0001` → `…0016`), then `seed.sql` and `seed_demo_media.sql` for demo data.
3. *(Optional)* Run `supabase/seed.sql` to load 5 demo products with stock. You can archive them later.
4. Go to **Authentication → URL Configuration**:
   - Site URL: your domain (e.g. `https://inkot.com.gh`)
   - Redirect URLs: add `https://YOUR-DOMAIN/auth/callback` and `http://localhost:3000/auth/callback`
5. *(Recommended)* Schedule automatic release of expired holds in **Database → Extensions** by enabling `pg_cron`, then run:
   ```sql
   select cron.schedule('release-expired-orders', '*/5 * * * *', $$select public.release_expired_orders()$$);
   ```
   Holds are also released whenever someone checks out or opens the dashboard, so this step is a safety net.

### 2. Environment variables
Copy `.env.example` to `.env.local` and fill in:

| Variable | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Same page. **Secret**: never share it or commit it. |
| `PAYSTACK_SECRET_KEY` | Paystack → Settings → API Keys. Use `sk_test_…` first, then `sk_live_…`. |
| `NEXT_PUBLIC_SITE_URL` | Your live domain, with no trailing slash |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Optional, e.g. `233241234567` |

### 3. Run locally
```bash
npm install
npm run dev        # http://localhost:3000
npm run db:check   # runs the migrations + 24 business-logic checks in an in-memory Postgres
```

### 4. Make yourself admin
1. Sign in on the website once at `/login`.
2. In the Supabase SQL Editor, run:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
3. Open `/admin` → **Team** to invite operators.

### 4b. Email (required before inviting operators)
Supabase's built-in email is rate-limited and meant only for testing. Before launch, go to **Authentication → Emails → SMTP Settings** and connect a real email provider (e.g. Resend, Brevo, Postmark, or Google Workspace SMTP) using an address like `no-reply@your-domain`. Invites, sign-in links and password resets all use it.

### 5. Paystack
- In **Paystack → Settings → API Keys & Webhooks**, set the webhook URL to
  `https://YOUR-DOMAIN/api/paystack/webhook`.
  This confirms orders even if the customer closes their browser before coming back to the site.
- Checkout offers Mobile Money and card. Make sure GHS and Mobile Money are enabled on your Paystack account.
- **Refunds:** issue the refund in the Paystack dashboard, then open the order in `/admin` and choose **Cancel or refund → Refunded**. The items go back into stock.

### 6. Deploy
**Vercel** (recommended for Next.js) or **Netlify** both work:
1. Import the GitHub repo.
2. Add the same environment variables.
3. Deploy, then point your domain at it and update `NEXT_PUBLIC_SITE_URL`, the Supabase redirect URLs and the Paystack webhook to the live domain.

---

## Team: admins and operators

| Role | What they can do |
|---|---|
| **Admin** (owner) | Everything, including creating other admins. |
| **Operator** | Only the areas ticked for them. They only see those sections in the menu, and the database blocks everything else even if someone tries to bypass the website. |

Operator permissions: **Orders**, **Products**, **Inventory**, **Purchasing**, **Financial reports** (revenue, profit, cost prices), **Delivery settings**, **Team** (invite and manage other operators, but not admins).
Presets make onboarding one click: *Product lister*, *Fulfilment / dispatch*, *Customer service*, *Warehouse & purchasing*, *Store manager*.

- **Invite:** Admin → Team → enter name and email, tick areas → *Send invite*. They get an email, set a password, and land on a welcome page listing their access.
- **Change access** at any time; it applies on their next click.
- **Suspend** blocks sign-in on every device immediately (and can be reversed). **Remove access** turns them back into a normal customer account.
- **Activity log** (Admin → Activity log) shows every product edit, price change, stock movement, purchase order, order update and access change, with who did it and when. Entries can never be edited or deleted.

## Daily workflow

1. **New stock from China:** Admin → Purchasing → New PO → add SKUs and unit costs (CNY) → set status *Ordered* or *In transit*. When the goods land, enter shipping, duties and clearing costs, then **Receive** each line. Stock and average cost update immediately.
2. **New product:** Products → New → fill in the transparency details → add colours and sizes (SKUs are generated for you) → upload photos and a 15–45 s video → set *Active*.
3. **Orders:** Orders → *To fulfil* → open an order → print the packing slip → *Packed* → *Shipped* (add the courier and tracking code) → *Delivered*. The customer sees every update on their tracking page.
4. **Stock take:** Admin → Stock take on a phone. Filter by shelf, count, save. Any difference is recorded in the ledger.
5. **Damaged items:** Inventory → Adjust → *Damaged / defective*, with a reason.

---

## Project structure
```
src/
  app/(shop)/          storefront pages
  app/admin/           admin pages + server actions (actions.ts)
  app/api/checkout     creates the order (DB-priced) and starts Paystack payment
  app/api/paystack/    signed webhook
  lib/                 Supabase clients, Paystack, catalog queries, money helpers
  proxy.ts             session refresh + route protection
supabase/
  migrations/          schema, business logic, security (RLS)
  seed.sql             demo catalogue
scripts/check-migrations.mjs   automated database checks
```

## Security notes
- Row Level Security is on for every table. The public can only read active products. Customers see only their own orders. Staff manage everything.
- Stock quantities and order status/payment fields **cannot be changed directly**. They only change through the database functions, which check the staff role.
- Payments are always re-verified with Paystack's API before an order is marked paid. The webhook signature (HMAC-SHA512) is checked, and confirmation is idempotent.
- The service role key is used only on the server for checkout, payment verification, guest order lookup and sending team invites.
- Operator permissions are enforced in the database (`has_permission()`), not just hidden in the menu.

## Mobile app readiness
`POST /api/checkout` accepts `Authorization: Bearer <Supabase access token>` from a mobile app and an optional `returnUrl` deep link (allowed only if it starts with `APP_RETURN_URL_PREFIX`, e.g. `inkot://`). It returns the Paystack `accessCode` for the native Paystack SDK. The mobile app can read the catalogue directly from Supabase with the same public key and security rules as the website.

## Next steps (roadmap)
- **KOTARE Create**: AI design studio, print queue, generation credits. The schema already separates blank garments, and `production_use` movements are ready.
- SMS/WhatsApp order notifications (e.g. via Hubtel or Arkesel)
- Discount codes, reviews, loyalty and referral programme
- Handova integration for delivery booking and tracking

## Website designer

Admin → **Website design** (needs the `design` permission; the "Designer" preset gives design + catalogue).

- **Theme**: logo and favicon, colour palettes, heading/body fonts (13 self-hosted fonts), base text size, heading size/weight/case/spacing, button shape and style, corner style, announcement bar, menu links, footer columns, social links, store text labels (Add to bag, stock messages…), SEO. A live mini-preview updates as you edit; nothing changes for customers until **Save & publish**.
- **Pages**: the home page plus any number of pages and landing pages at `/pages/<address>`. Build them from sections (hero, feature icons, product grid, collection tiles, image with text, promo banner, text block, video, testimonials, FAQ, spacer): add, drag to reorder, hide, duplicate, delete. Edits autosave to a private draft (`page_drafts`) shown in the live preview (desktop/mobile); **Publish** makes them live. Landing pages can hide the header and footer.
- **Media**: images and videos upload to the `product-media` bucket under `site/`. Each upload field shows the recommended size and warns if a file is too small, the wrong shape, too long or too heavy. Hero: desktop 2400 × 1200 (2:1), mobile 1080 × 1350 (4:5), video MP4 1920 × 1080, 10–30 s, ideally under 15 MB.

## Phone scanner, offline sales and stickers

Open **/scan** on any phone (Admin → Phone scanner, or scan the QR on the dashboard). It uses the phone camera (Chrome on Android uses the built-in detector; iPhone Safari uses ZXing). USB/Bluetooth scanners and typed codes work in the same box. Add it to the home screen for one-tap access.

Who can do what (Admin → Team):
- **Offline sales** (`sales`): New sale — scan items, choose channel (in store, WhatsApp, phone, Instagram, TikTok), hand over now / delivery / pickup, cash · MoMo · card · bank · pay on delivery, discount. Stock comes off the same pool as the website and never takes units held by online shoppers.
- **Phone scanner** (`scanner`): Pack (scan the order QR, then every item — wrong items are rejected and the parcel can't be sealed until all are scanned), Dispatch (scan parcels as they leave, with the courier), Delivered/collected (with cash/MoMo collection for pay-on-delivery), Returns (scan items back; restock or write off as damaged), Look up.
- Receive stock (needs `purchasing`) and Stock count (needs `inventory`) are also on the scanner.
- Presets: *Shop assistant* (sales + scanner), *Packer / rider* (scanner).

Stickers:
- **Product stickers** (Admin → Product stickers): one code per size/colour — the SKU, or a supplier barcode linked from the scanner. Thermal 40×30 / 50×30 / 50×25 mm or A4 sheets (24 or 40 per page). "Print stickers for received items" on a purchase order fills quantities automatically.
- **Parcel sticker** (4×6 in, A6 or A4): order number as QR + barcode, customer and address or pickup point, amount to collect, item checklist with SKUs. Print one from an order, or all parcels to fulfil from the Orders page. In-store sales print an 80 mm till receipt.

Every scan that changes stock or an order is recorded with the staff member and time (stock ledger, order timeline, activity log).

## Drag-and-drop builder & order tracking

- **Builder** (Website design → Pages → Edit): full-screen, Elementor-style. Drag widgets from the panel onto the page (a line shows where they will land), drag sections on the page or in the Navigator to reorder, click any section to edit it (Content / Style / Advanced), undo/redo (Ctrl+Z / Ctrl+Shift+Z), preview at desktop, tablet and phone widths. 20 widgets including product carousel, collection showcase tabs, featured product, gallery, columns, countdown, newsletter signup, logo strip and order tracking. Style options per section: colours, spacing, entrance animation, hide on phone/desktop, anchor links.
- **Subscribers** (Website design → Subscribers): sign-ups from newsletter sections, with CSV download.
- **Order tracking**: `/track` (order number, optional phone/email) and `/track/INK-…`. Shows a timeline (placed → confirmed → preparing → packed → on the way → delivered, or ready for collection → collected), delivery estimate from the zone, courier, amount due on delivery and auto-refreshes. Personal details and items only after the customer confirms their phone or email (remembered for 60 days on that device). The QR on parcel stickers opens this page; staff scanning it in the scanner still opens the order.

## Women / Men departments

- The home page opens with a **Women | Men chooser** (a page-builder section, editable like any other). Choosing one opens **/women** or **/men** — department landing pages built in Website design → Pages.
- From then on the shop, collections, search, product suggestions and every product section show only that department plus unisex pieces. The header shows **Women | Men** tabs to switch; going back to the home page clears the choice. The choice is kept in a browser cookie (`inkot_dept`, 30 days).
- Set each product's department in the product editor (Women, Men or Both) and each collection's (Women & Men, Women only, Men only) on the Collections page.

## Email (Brevo)

Welcome codes and promotional emails go through [Brevo](https://www.brevo.com). Add these in Vercel → Settings → Environment Variables:

| Variable | What it is |
|---|---|
| `BREVO_API_KEY` | Brevo → SMTP & API → API keys (secret) |
| `BREVO_LIST_ID` | Number of the Brevo list new subscribers join |
| `EMAIL_FROM` | Verified sender, e.g. `hello@kotaregh.com` |
| `EMAIL_FROM_NAME` | Sender name, e.g. `KOTARE` |
| `UNSUBSCRIBE_SECRET` | Optional: random string used to sign unsubscribe links |

Without them, sign-ups and welcome codes are still saved; send the waiting emails from Admin → Subscribers once connected. Promotions are sent from Brevo → Campaigns to the subscribers list; promo codes are managed in Admin → Discounts.

## Scheduled emails

Order emails, bag reminders, back-in-stock and wishlist alerts, review requests and referral rewards are queued in `email_outbox` and sent by `/api/cron/emails`, called every 5 minutes by Supabase `pg_cron` + `pg_net` (and once a day by Vercel Cron as a backup). The endpoint needs `CRON_SECRET` in Vercel; the same secret is used in the Supabase cron job.
