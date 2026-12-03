# INKOT — Style Within Reach

The online store and stock management system for INKOT. It has two parts:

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
| **Blanks** | Products marked "Blank garment" are tracked separately and are ready for INKOT Create printing. |

All money is stored in **pesewas** (GH₵1 = 100) to avoid rounding errors. Prices, totals, stock reservations and payment confirmation all run **inside the database** (`supabase/migrations/…_stock_and_order_functions.sql`), so a bug or tampered request in the website cannot oversell, change a price or skip payment.

---

## Setup (about 30 minutes)

### 1. Create the Supabase project
1. Create a project at [supabase.com](https://supabase.com). Pick a region close to Ghana, such as `eu-west` (London/Frankfurt).
2. Open **SQL Editor** and run each file in `supabase/migrations/` **in order** (`…0001`, then `…0002`, then `…0003`).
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
3. Open `/admin`. From **Settings → Team access** you can then give staff access to anyone who has signed in.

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
- The service role key is used only on the server for checkout, payment verification and guest order lookup.

## Next steps (roadmap)
- **INKOT Create**: AI design studio, print queue, generation credits. The schema already separates blank garments, and `production_use` movements are ready.
- SMS/WhatsApp order notifications (e.g. via Hubtel or Arkesel)
- Discount codes, reviews, loyalty and referral programme
- Handova integration for delivery booking and tracking
