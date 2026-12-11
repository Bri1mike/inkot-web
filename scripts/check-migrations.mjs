// Runs every migration + the seed against an in-memory Postgres (PGlite) with
// small stand-ins for Supabase's auth/storage schemas, then exercises the
// order and stock flows. Usage: npm run db:check
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const db = new PGlite();

const supabaseStubs = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
`;

let failures = 0;
const ok = (msg) => console.log("  ✓ " + msg);
const fail = (msg) => { failures++; console.log("  ✗ " + msg); };
async function expectError(sql, params, contains, label) {
  try { await db.query(sql, params); fail(`${label} (expected error "${contains}")`); }
  catch (e) { e.message.includes(contains) ? ok(label) : fail(`${label}: got "${e.message}"`); }
}
const one = async (sql, params) => (await db.query(sql, params)).rows[0];

await db.exec(supabaseStubs);
const migDir = join(root, "supabase/migrations");
async function apply(label, sql) {
  try { await db.exec(sql); console.log("applied " + label); }
  catch (e) { console.error(`\n✗ ${label}: ${e.message}${e.where ? "\n  where: " + e.where : ""}`); process.exit(1); }
}
for (const f of readdirSync(migDir).sort()) await apply(f, readFileSync(join(migDir, f), "utf8"));
await apply("seed.sql", readFileSync(join(root, "supabase/seed.sql"), "utf8"));
await apply("seed_demo_media.sql", readFileSync(join(root, "supabase/seed_demo_media.sql"), "utf8"));
console.log("");

console.log("Catalogue & stock");
const counts = await one(`select (select count(*) from products)::int p, (select count(*) from product_variants)::int v,
  (select sum(on_hand) from stock_levels)::int units`);
counts.p === 5 ? ok(`5 demo products, ${counts.v} variants, ${counts.units} units`) : fail(JSON.stringify(counts));

const v = await one(`select id, sku from product_variants where sku = 'INK-TS-001-BLK-L'`);
const zone = await one(`select id, fee_pesewas from delivery_zones order by sort_order limit 1`);
const customer = { email: "Ama@Example.com", phone: "0241234567", full_name: "Ama Mensah", region: "Greater Accra",
  city: "Accra", address_line: "12 Oxford St, Osu", gps_address: "ga-123-4567" };

console.log("Checkout");
const order = await one(`select * from place_order($1::jsonb, $2::jsonb, $3)`,
  [JSON.stringify([{ variant_id: v.id, quantity: 2 }, { variant_id: v.id, quantity: 1 }]), JSON.stringify(customer), zone.id]);
order.subtotal_pesewas === 3 * 8500 ? ok("price comes from the database and duplicate lines merge") : fail("subtotal " + order.subtotal_pesewas);
order.total_pesewas === 3 * 8500 + zone.fee_pesewas ? ok("delivery fee added from zone") : fail("total");
order.email === "ama@example.com" && order.gps_address === "GA-123-4567" ? ok("contact details normalised") : fail("normalise");
let lvl = await one(`select on_hand, reserved from stock_levels where variant_id = $1`, [v.id]);
lvl.reserved === 3 && lvl.on_hand === 12 ? ok("3 units reserved, on-hand untouched until payment") : fail(JSON.stringify(lvl));

await expectError(`select place_order($1::jsonb, $2::jsonb, $3)`,
  [JSON.stringify([{ variant_id: v.id, quantity: 10 }]), JSON.stringify(customer), zone.id], "OUT_OF_STOCK", "overselling is blocked");
await expectError(`select place_order('[]'::jsonb, $1::jsonb, $2)`, [JSON.stringify(customer), zone.id], "CART_EMPTY", "empty cart rejected");

console.log("Payment");
await db.query(`update orders set paystack_reference = 'ref_1' where id = $1`, [order.id]);
const paid = await one(`select * from confirm_order_payment('ref_1', $1, 'mobile_money', '{}'::jsonb)`, [order.total_pesewas]);
paid.status === "paid" ? ok("order marked paid") : fail(paid.status);
lvl = await one(`select on_hand, reserved from stock_levels where variant_id = $1`, [v.id]);
lvl.on_hand === 9 && lvl.reserved === 0 ? ok("reservation converted to sale (12 → 9)") : fail(JSON.stringify(lvl));
await one(`select * from confirm_order_payment('ref_1', $1, 'mobile_money', '{}'::jsonb)`, [order.total_pesewas]);
const sales = await one(`select count(*)::int n from stock_movements where reference_id = $1 and movement_type = 'sale'`, [order.id]);
sales.n === 1 ? ok("webhook + callback double-confirm is idempotent") : fail("sales rows " + sales.n);

console.log("Underpayment & expiry");
const o2 = await one(`select * from place_order($1::jsonb, $2::jsonb, $3)`,
  [JSON.stringify([{ variant_id: v.id, quantity: 1 }]), JSON.stringify(customer), zone.id]);
await db.query(`update orders set paystack_reference = 'ref_2' where id = $1`, [o2.id]);
const under = await one(`select * from confirm_order_payment('ref_2', 100, 'card')`);
under.status === "pending_payment" && under.needs_attention ? ok("underpayment flagged, not fulfilled") : fail(under.status);
await db.query(`update orders set reserved_until = now() - interval '1 minute' where id = $1`, [o2.id]);
const released = await one(`select release_expired_orders() n`);
lvl = await one(`select reserved from stock_levels where variant_id = $1`, [v.id]);
released.n === 1 && lvl.reserved === 0 ? ok("expired hold released back to stock") : fail(JSON.stringify({ released, lvl }));
const late = await one(`select * from confirm_order_payment('ref_2', $1, 'card')`, [o2.total_pesewas]);
const lateSale = await one(`select count(*)::int n from stock_movements where reference_id = $1 and movement_type = 'sale'`, [o2.id]);
late.status === "paid" && lateSale.n === 1 ? ok("late payment accepted and stock taken when still free") : fail(late.status);

console.log("Staff controls");
const staff = await one(`insert into auth.users (email) values ('staff@inkot.test') returning id`);
await db.query(`update profiles set role = 'staff', permissions = '{inventory,orders,purchasing,reports}' where id = $1`, [staff.id]);
await expectError(`select adjust_stock($1, 5, 'adjustment', 'test')`, [v.id], "FORBIDDEN", "anonymous cannot adjust stock");
await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [staff.id]);
await expectError(`select adjust_stock($1, -1, 'adjustment', '')`, [v.id], "reason is required", "adjustments need a reason");
const dmg = await one(`select * from adjust_stock($1, 2, 'damage', 'Torn seam')`, [v.id]);
dmg.quantity === -2 && dmg.balance_after === 6 ? ok("damage write-off recorded with running balance") : fail(JSON.stringify(dmg));
const diff = await one(`select record_stock_count($1, 10, 'Monthly count') d`, [v.id]);
diff.d === 4 ? ok("stock-take records the difference (+4)") : fail("diff " + diff.d);
await expectError(`update stock_movements set quantity = 99 where id = 1`, [], "append-only", "ledger cannot be edited");
await expectError(`delete from stock_movements where id = 1`, [], "append-only", "ledger cannot be deleted");

console.log("Purchase order & landed cost");
const sup = await one(`select id from suppliers limit 1`);
const po = await one(`insert into purchase_orders (supplier_id, status, currency, exchange_rate, shipping_pesewas, duties_pesewas)
  values ($1, 'in_transit', 'CNY', 2.10, 20000, 10000) returning *`, [sup.id]);
const v2 = await one(`select id, avg_cost_pesewas from product_variants where sku = 'INK-TS-001-OLV-M'`);
const item = await one(`insert into purchase_order_items (purchase_order_id, variant_id, qty_ordered, unit_cost_foreign)
  values ($1, $2, 100, 20) returning id`, [po.id, v2.id]);
const landed = await one(`select receive_purchase_order_item($1, 60) c`, [item.id]);
// 20 CNY × 2.10 = GH₵42.00 + (GH₵300 extras / 100 units = GH₵3.00) = 4500 pesewas
landed.c === 4500 ? ok("landed cost = supplier price × rate + share of shipping & duties (GH₵45.00)") : fail("landed " + landed.c);
const poState = await one(`select status from purchase_orders where id = $1`, [po.id]);
poState.status === "partially_received" ? ok("partial receipt tracked") : fail(poState.status);
await expectError(`select receive_purchase_order_item($1, 41)`, [item.id], "exceed", "cannot receive more than ordered");
const avg = await one(`select avg_cost_pesewas a from product_variants where id = $1`, [v2.id]);
avg.a === Math.round((12 * 4200 + 60 * 4500) / 72) ? ok(`weighted average cost updated (GH₵${(avg.a / 100).toFixed(2)})`) : fail("avg " + avg.a);

console.log("Fulfilment");
const shipped = await one(`select * from update_order_status($1, 'shipped', null, 'Handova', 'HV-001')`, [order.id]);
shipped.status === "shipped" && shipped.tracking_code === "HV-001" ? ok("order shipped with courier & tracking") : fail(shipped.status);
const before = await one(`select on_hand from stock_levels where variant_id = $1`, [v.id]);
await db.query(`select update_order_status($1, 'refunded', 'Customer returned item')`, [order.id]);
const after = await one(`select on_hand from stock_levels where variant_id = $1`, [v.id]);
after.on_hand === before.on_hand + 3 ? ok("refund restocks items via a 'return' movement") : fail(`${before.on_hand} → ${after.on_hand}`);
const stats = await one(`select admin_dashboard_stats(30) s`);
typeof stats.s.stock_value_pesewas !== "undefined" ? ok("dashboard stats compute") : fail("stats");

console.log("Pickup, cash on delivery, free delivery, upsells");
const pickup = await one(`select id from pickup_points limit 1`);
const vP = await one(`select id from product_variants where sku = 'INK-PL-003-NAV-M'`);
const beforeP = await one(`select on_hand, reserved from stock_levels where variant_id = $1`, [vP.id]);
const pk = await one(`select * from place_order($1::jsonb, $2::jsonb, null, null, 30, 'pickup', $3, 'paystack')`,
  [JSON.stringify([{ variant_id: vP.id, quantity: 1 }]), JSON.stringify({ email: "k@x.com", phone: "0241112223", full_name: "Kofi" }), pickup.id]);
pk.delivery_pesewas === 0 && pk.address_line === null && pk.status === "pending_payment" ? ok("pickup order: no delivery fee, no address needed") : fail(JSON.stringify(pk).slice(0, 120));
await expectError(`select place_order($1::jsonb, $2::jsonb, null, null, 30, 'delivery', null, 'paystack')`,
  [JSON.stringify([{ variant_id: vP.id, quantity: 1 }]), JSON.stringify({ email: "k@x.com", phone: "0241112223", full_name: "Kofi" })], "INVALID_DELIVERY_ZONE", "home delivery still requires a zone");
const cod = await one(`select * from place_order($1::jsonb, $2::jsonb, $3, null, 30, 'delivery', null, 'cod')`,
  [JSON.stringify([{ variant_id: vP.id, quantity: 2 }]), JSON.stringify(customer), zone.id]);
const afterCod = await one(`select on_hand, reserved from stock_levels where variant_id = $1`, [vP.id]);
cod.status === "confirmed" && cod.payment_status === "unpaid" && cod.reserved_until === null ? ok("COD order is confirmed straight away and never expires") : fail(cod.status);
afterCod.on_hand === beforeP.on_hand - 2 && afterCod.reserved === beforeP.reserved + 1 ? ok("COD stock committed immediately (pickup hold still reserved)") : fail(JSON.stringify({ beforeP, afterCod }));
await db.query(`update orders set reserved_until = now() - interval '1 minute' where id = $1`, [pk.id]);
await db.query(`select release_expired_orders()`);
const codStill = await one(`select status from orders where id = $1`, [cod.id]);
codStill.status === "confirmed" ? ok("expiry job leaves COD orders alone") : fail(codStill.status);
const shippedCod = await one(`select * from update_order_status($1, 'shipped', null, 'Rider', 'R-1')`, [cod.id]);
shippedCod.status === "shipped" ? ok("COD order can be packed and shipped before payment") : fail(shippedCod.status);
await expectError(`select update_order_status($1, 'refunded')`, [cod.id], "Nothing to refund", "unpaid COD order cannot be marked refunded");
const collected = await one(`select * from record_cod_payment($1, 'mobile_money', 'Paid rider by MoMo')`, [cod.id]);
const codPay = await one(`select count(*)::int n from payments where order_id = $1 and provider = 'cod'`, [cod.id]);
collected.payment_status === "paid" && collected.payment_channel === "mobile_money" && codPay.n === 1 ? ok("cash/MoMo collected on delivery is recorded as a payment") : fail(collected.payment_status);
await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
await db.query(`update store_settings set cod_max_pesewas = 5000`);
await expectError(`select place_order($1::jsonb, $2::jsonb, $3, null, 30, 'delivery', null, 'cod')`,
  [JSON.stringify([{ variant_id: vP.id, quantity: 1 }]), JSON.stringify(customer), zone.id], "COD_LIMIT", "COD blocked above the maximum order value");
await db.query(`update store_settings set cod_max_pesewas = 100000, free_delivery_threshold_pesewas = 20000`);
const free = await one(`select * from place_order($1::jsonb, $2::jsonb, $3)`,
  [JSON.stringify([{ variant_id: vP.id, quantity: 2 }]), JSON.stringify(customer), zone.id]);
free.delivery_pesewas === 0 && free.total_pesewas === free.subtotal_pesewas ? ok("free delivery applied once the basket reaches GH₵200") : fail(JSON.stringify(free).slice(0, 100));
await db.query(`update store_settings set free_delivery_threshold_pesewas = null`);
await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [staff.id]);
const tee = await one(`select id from products where slug = 'essential-crew-tee'`);
const cargo = await one(`select id from products where slug = 'urban-cargo-trousers'`);
await db.query(`insert into product_relations (product_id, related_id) values ($1, $2) on conflict do nothing`, [tee.id, cargo.id]);
const rec = (await db.query(`select product_id from recommend_products(array[$1]::uuid[], 4)`, [tee.id])).rows;
rec[0]?.product_id === cargo.id && !rec.some((r) => r.product_id === tee.id) ? ok("recommendations put hand-picked 'complete the look' items first") : fail(JSON.stringify(rec));

console.log("Operators & permissions");
await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
const admin = await one(`insert into auth.users (email) values ('owner@inkot.test') returning id`);
const op = await one(`insert into auth.users (email) values ('lister@inkot.test') returning id`);
await db.query(`update profiles set role = 'admin' where id = $1`, [admin.id]);
await db.query(`update profiles set role = 'staff', permissions = '{catalog}' where id = $1`, [op.id]);
const asUser = (id) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [id]);
await asUser(op.id);
const perms = await one(`select has_permission('catalog') c, has_permission('inventory') i, has_permission('orders') o`);
perms.c && !perms.i && !perms.o ? ok("operator has only the permissions granted") : fail(JSON.stringify(perms));
await expectError(`select adjust_stock($1, 1, 'adjustment', 'x')`, [v.id], "inventory", "catalog-only operator cannot adjust stock");
await expectError(`select update_order_status($1, 'delivered')`, [order.id], "orders", "catalog-only operator cannot change orders");
await expectError(`select receive_purchase_order_item($1, 1)`, [item.id], "purchasing", "catalog-only operator cannot receive goods");
const dash = await one(`select admin_dashboard_stats(30) s`);
dash.s.revenue_pesewas === null && dash.s.can_see_financials === false ? ok("operator without 'reports' cannot see revenue or profit") : fail(JSON.stringify(dash.s).slice(0, 80));
await expectError(`update profiles set permissions = '{catalog,inventory,orders}' where id = $1`, [op.id], "", "operator cannot give themselves more access");
await asUser(admin.id);
await db.query(`update profiles set permissions = '{catalog,inventory}' where id = $1`, [op.id]);
ok("admin can change an operator's permissions");
await asUser(op.id);
const okAdj = await one(`select quantity from adjust_stock($1, 1, 'adjustment', 'Found one extra')`, [v.id]);
okAdj.quantity === 1 ? ok("operator can adjust stock after being granted 'inventory'") : fail("adj");
await asUser(admin.id);
await db.query(`update profiles set is_active = false where id = $1`, [op.id]);
await asUser(op.id);
const susp = await one(`select is_staff() s, has_permission('catalog') c`);
!susp.s && !susp.c ? ok("suspended operator loses all access immediately") : fail(JSON.stringify(susp));
await asUser(admin.id);
await expectError(`update profiles set role = 'customer' where id = $1`, [admin.id], "own admin", "admin cannot lock themselves out");
const log = await one(`select count(*)::int n, count(*) filter (where table_name = 'profiles')::int p, count(*) filter (where table_name = 'stock_movements' and actor_name = 'lister@inkot.test')::int s from audit_log`);
log.p >= 2 && log.s >= 1 ? ok(`activity log records who did what (${log.n} entries)`) : fail(JSON.stringify(log));
await expectError(`delete from audit_log`, [], "append-only", "activity log cannot be erased");

console.log("Website designer");
await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
const home = await one(`select kind, status, jsonb_array_length(sections) n from pages where slug = 'home'`);
home.kind === "home" && home.status === "published" && home.n === 7 ? ok("home page seeded with 7 sections (chooser + 5 + Join KOTARE)") : fail(JSON.stringify(home));
const designer = await one(`insert into auth.users (email) values ('designer@inkot.test') returning id`);
await db.query(`update profiles set role = 'staff', permissions = '{design}' where id = $1`, [designer.id]);
await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [designer.id]);
const dperm = await one(`select has_permission('design') d, has_permission('catalog') c`);
dperm.d && !dperm.c ? ok("'design' permission can be granted on its own") : fail(JSON.stringify(dperm));
await db.query(`insert into pages (slug, title, kind) values ('summer-drop', 'Summer drop', 'landing')`);
await expectError(`insert into pages (slug, title) values ('Bad Slug!', 'x')`, [], "pages_slug_check", "page addresses must be clean (lowercase-with-dashes)");
await expectError(`insert into pages (slug, title, kind) values ('home-2', 'x', 'home')`, [], "pages_one_home", "only one home page is allowed");
await db.query(`insert into page_drafts (page_id, sections) select id, '[{"id":"x","type":"spacer","enabled":true,"settings":{}}]' from pages where slug = 'summer-drop'`);
const dr = await one(`select d.updated_by = $1 mine from page_drafts d join pages p on p.id = d.page_id where p.slug = 'summer-drop'`, [designer.id]);
dr?.mine ? ok("drafts are saved separately and stamped with the designer") : fail(JSON.stringify(dr));
await expectError(`delete from pages where slug = 'home'`, [], "cannot be deleted", "home page cannot be deleted");
await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
const pub = await one(`select count(*)::int n from pages where status = 'published' and kind <> 'department' and slug not in ('contact','faqs','shipping-policy','return-policy','privacy-policy','terms-and-conditions','about')`);
pub.n === 1 ? ok("new pages start as drafts") : fail("published " + pub.n);


{
console.log("Offline sales & scanning");
const avail = async (id) => (await one(`select available, on_hand from variant_stock where variant_id = $1`, [id]));
const cashier = await one(`insert into auth.users (email) values ('cashier@inkot.test') returning id`);
const packer = await one(`insert into auth.users (email) values ('packer@inkot.test') returning id`);
await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
await db.query(`update profiles set role = 'staff', permissions = '{sales}' where id = $1`, [cashier.id]);
await db.query(`update profiles set role = 'staff', permissions = '{scanner}' where id = $1`, [packer.id]);
const sv = await one(`select v.id, v.sku from product_variants v join variant_stock s on s.variant_id = v.id where s.available >= 5 order by v.sku limit 1`);
const sv2 = await one(`select v.id, v.sku from product_variants v join variant_stock s on s.variant_id = v.id where s.available >= 5 and v.id <> $1 order by v.sku limit 1`, [sv.id]);
await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [packer.id]);
await expectError(`select create_offline_order($1::jsonb)`, [JSON.stringify([{ variant_id: sv.id, quantity: 1 }])], "sales", "only staff with 'sales' can record offline sales");
await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [cashier.id]);
const sBefore = await avail(sv.id);
const shopO = await one(`select * from create_offline_order($1::jsonb, '{}'::jsonb, 'in_store', 'in_store', 'cash', null, null, null, 500)`,
  [JSON.stringify([{ variant_id: sv.id, quantity: 2 }])]);
const sAfter = await avail(sv.id);
shopO.status === "delivered" && shopO.payment_status === "paid" && shopO.channel === "in_store" && shopO.created_by === cashier.id
  ? ok(`in-store sale ${shopO.order_number}: paid, handed over, recorded by the cashier`) : fail(JSON.stringify(shop));
sAfter.on_hand === sBefore.on_hand - 2 ? ok("in-store sale takes stock from the same pool as the website") : fail(JSON.stringify([sBefore, sAfter]));
shopO.total_pesewas === shopO.subtotal_pesewas - 500 ? ok("discount applied") : fail("discount");
const payO = await one(`select count(*)::int n from payments where order_id = $1 and provider = 'offline'`, [shopO.id]);
payO.n === 1 ? ok("payment recorded for the till") : fail("payment");
await expectError(`select create_offline_order($1::jsonb, '{}'::jsonb, 'in_store', 'in_store', 'cod')`, [JSON.stringify([{ variant_id: sv.id, quantity: 1 }])], "paid at the counter", "in-store handovers must be paid");
await expectError(`select create_offline_order($1::jsonb)`, [JSON.stringify([{ variant_id: sv.id, quantity: 400 }])], "OUT_OF_STOCK", "cannot sell more than is available");
const waO = await one(`select * from create_offline_order($1::jsonb, $2::jsonb, 'whatsapp', 'delivery', 'cod', $3, null, null, 0, 'Call before delivery')`,
  [JSON.stringify([{ variant_id: sv.id, quantity: 1 }, { variant_id: sv2.id, quantity: 1 }]), JSON.stringify({ full_name: "Kojo", phone: "0201112222", city: "Kumasi", address_line: "Adum" }), zone.id]);
waO.status === "confirmed" && waO.payment_status === "unpaid" && waO.delivery_pesewas === zone.fee_pesewas ? ok("WhatsApp order on cash-on-delivery waits for packing") : fail(JSON.stringify(wa));

await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [packer.id]);
const fo = await one(`select find_by_code($1) r`, [waO.order_number.toLowerCase()]);
fo.r.type === "order" && fo.r.order_id === waO.id ? ok("scanning a parcel QR finds the order") : fail(JSON.stringify(fo.r));
const fv = await one(`select find_by_code($1) r`, [sv.sku.toLowerCase()]);
fv.r.type === "variant" && fv.r.variant_id === sv.id ? ok("scanning a product sticker finds the item and its stock") : fail(JSON.stringify(fv.r));
waO.order_number.startsWith("KOT-") ? ok(`new orders are numbered ${waO.order_number}`) : fail(`order number ${waO.order_number}`);
const fl = await one(`select find_by_code($1) r`, [`https://www.kotaregh.com/track/${waO.order_number}`]);
fl.r.type === "order" && fl.r.order_id === waO.id ? ok("scanning a tracking-link QR finds the order") : fail(JSON.stringify(fl.r));
await db.query(`update orders set order_number = 'INK-' || substring(order_number from 5) where id = $1`, [waO.id]);
const fOld = await one(`select find_by_code($1) r`, [`https://www.inkotgh.com/track/${waO.order_number.replace("KOT-", "INK-")}`]);
fOld.r.type === "order" && fOld.r.order_id === waO.id ? ok("old INK- stickers still scan") : fail(JSON.stringify(fOld.r));
await db.query(`update orders set order_number = 'KOT-' || substring(order_number from 5) where id = $1`, [waO.id]);
const brandLeft = await one(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosrc like '%INKOT%'`);
const siteLeft = await one(`select (select count(*) from site_settings where theme::text like '%INKOT%') + (select count(*) from pages where sections::text like '%INKOT%') + (select count(*) from collections where name like '%INKOT%') n`);
brandLeft.n === 0 && Number(siteLeft.n) === 0 ? ok("no INKOT left in functions, theme, pages or collections") : fail(JSON.stringify([brandLeft, siteLeft]));
// Store pages and contact form
const pg = await one(`select count(*)::int n from pages where status = 'published' and slug in ('contact','faqs','shipping-policy','return-policy','privacy-policy','terms-and-conditions','about')`);
pg.n === 7 ? ok("contact, FAQs, shipping, returns, privacy, terms and about pages are published") : fail(`pages ${pg.n}`);
const cm = await one(`select submit_contact_message('Ama', 'Ama@Example.com', '0241234567', 'KOT-100001', 'Return or exchange', 'Hello there', 'test') id`);
const cmRow = await one(`select email, status from contact_messages where id = $1`, [cm.id]);
cmRow.email === "ama@example.com" && cmRow.status === "new" ? ok("contact form messages are saved") : fail(JSON.stringify(cmRow));
for (let k = 0; k < 4; k++) await db.query(`select submit_contact_message('Ama', 'ama@example.com', null, null, 'Payment', 'Again', null)`);
let limited = false;
try { await db.query(`select submit_contact_message('Ama', 'ama@example.com', null, null, 'Payment', 'Sixth', null)`); } catch (e) { limited = /TOO_MANY/.test(e.message); }
limited ? ok("contact form is limited to 5 messages per email per hour") : fail("no contact rate limit");
const thm = await one(`select theme->'contact'->>'email' e, jsonb_array_length(theme->'footer'->'columns'->1->'links') n from site_settings`);
thm.e && thm.n === 6 ? ok("contact details and Help footer links saved in the theme") : fail(JSON.stringify(thm));
const otherV = await one(`select sku from product_variants where id not in ($1, $2) limit 1`, [sv.id, sv2.id]);
const wrongO = await one(`select pack_scan($1, $2) r`, [waO.id, otherV.sku]);
wrongO.r.ok === false && wrongO.r.reason === "not_in_order" ? ok("wrong item is rejected while packing") : fail(JSON.stringify(wrongO.r));
await one(`select pack_scan($1, $2) r`, [waO.id, sv.sku]);
const dupO = await one(`select pack_scan($1, $2) r`, [waO.id, sv.sku]);
dupO.r.reason === "already_packed" ? ok("scanning the same item twice is caught") : fail(JSON.stringify(dupO.r));
await expectError(`select scanner_set_status($1, 'packed')`, [waO.id], "still to scan", "parcel cannot be sealed until every item is scanned");
const lastScan = await one(`select pack_scan($1, $2) r`, [waO.id, sv2.sku]);
lastScan.r.complete === true ? ok("all items scanned") : fail(JSON.stringify(lastScan.r));
const packedO = await one(`select * from scanner_set_status($1, 'packed')`, [waO.id]);
packedO.status === "packed" && packedO.packed_by === packer.id ? ok("packed and verified by scan") : fail(JSON.stringify(packedO));
await one(`select * from scanner_set_status($1, 'shipped', 'Handova', 'HV-1')`, [waO.id]);
await one(`select * from scanner_set_status($1, 'delivered')`, [waO.id]);
const codPaid = await one(`select * from record_cod_payment($1, 'mobile_money')`, [waO.id]);
codPaid.payment_status === "paid" && codPaid.status === "delivered" ? ok("dispatch, delivery and cash collection by scan") : fail(JSON.stringify(codPaid));

const b2 = await avail(sv.id);
await one(`select return_order_items($1, $2::jsonb, 'Wrong size')`, [waO.id, JSON.stringify([{ variant_id: sv.id, quantity: 1, restock: true }])]);
const a2 = await avail(sv.id);
a2.on_hand === b2.on_hand + 1 ? ok("returned item goes back into stock") : fail(JSON.stringify([b2, a2]));
await expectError(`select return_order_items($1, $2::jsonb)`, [waO.id, JSON.stringify([{ variant_id: sv.id, quantity: 1 }])], "can still be returned", "cannot return more than was sold");
const b3 = await avail(sv2.id);
await one(`select return_order_items($1, $2::jsonb, 'Torn')`, [waO.id, JSON.stringify([{ variant_id: sv2.id, quantity: 1, restock: false }])]);
const a3 = await avail(sv2.id);
const dmg = await one(`select count(*)::int n from stock_movements where reference_id = $1 and movement_type = 'damage'`, [waO.id]);
a3.on_hand === b3.on_hand && dmg.n === 1 ? ok("damaged returns are logged and written off") : fail(JSON.stringify([b3, a3, dmg]));
await db.query(`select set_config('request.jwt.claim.sub', '', false)`);

}
{
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [admin.id]);
  const wa = await one(`select o.id, oi.variant_id from orders o join order_items oi on oi.order_id = o.id where o.channel = 'whatsapp' and oi.returned_qty > 0 limit 1`);
  const lvl0 = await one(`select on_hand from stock_levels where variant_id = $1`, [wa.variant_id]);
  await one(`select * from update_order_status($1, 'refunded')`, [wa.id]);
  const lvl1 = await one(`select on_hand from stock_levels where variant_id = $1`, [wa.variant_id]);
  lvl1.on_hand === lvl0.on_hand ? ok("refund after a scanned return doesn't restock twice") : fail(JSON.stringify([lvl0, lvl1]));
  await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
}
{
  console.log("Newsletter");
  await db.query(`insert into newsletter_subscribers (email, source) values ('ama@example.com', 'test')`);
  await db.query(`insert into newsletter_subscribers (phone, source) values ('0241234567', 'test')`);
  await expectError(`insert into newsletter_subscribers (email) values ('ama@example.com')`, [], "duplicate", "same email can't sign up twice");
  await expectError(`insert into newsletter_subscribers (source) values ('x')`, [], "newsletter_contact", "a sign-up needs an email or phone");
  await expectError(`insert into newsletter_subscribers (phone) values ('12345')`, [], "check", "phone must be a Ghana number");
}
{
  console.log("Departments");
  const pg = await one(`select count(*)::int n from pages where kind = 'department' and status = 'published' and slug in ('women','men')`);
  pg.n === 2 ? ok("Women and Men landing pages exist") : fail(`department pages: ${pg.n}`);
  const home = await one(`select sections->0->>'type' t from pages where kind = 'home'`);
  home.t === "departments" ? ok("home page opens with the Women | Men chooser") : fail(`home first section: ${home.t}`);
  await expectError(`delete from pages where slug = 'women'`, [], "cannot be deleted", "department pages can't be deleted");
  await expectError(`update pages set slug = 'ladies' where slug = 'women'`, [], "keep their address", "department pages keep their address");
  await expectError(`update products set gender = 'kids' where slug = 'essential-crew-tee'`, [], "check", "product department must be women, men or unisex");
  const men = await one(`select count(*)::int n from products where gender in ('men','unisex') and status = 'active'`);
  const women = await one(`select count(*)::int n from products where gender in ('women','unisex') and status = 'active'`);
  men.n > women.n ? ok(`demo range: ${men.n} for men, ${women.n} for women (unisex in both)`) : fail(JSON.stringify([men, women]));
}

console.log("\nDiscount codes & welcome offer");
{
  const kofi = { email: "kofi@example.com", phone: "0207654321", full_name: "Kofi Boateng", region: "Greater Accra", city: "Accra", address_line: "5 Ring Rd" };
  const yaw = { ...kofi, email: "yaw@example.com", phone: "0261112222", full_name: "Yaw Asante" };
  const sub = await one(`insert into newsletter_subscribers (email, source) values ('kofi@example.com', 'test') returning id`);
  const w1 = (await one(`select issue_welcome_code($1) j`, [sub.id])).j;
  const w2 = (await one(`select issue_welcome_code($1) j`, [sub.id])).j;
  /^WELCOME-[A-Z0-9]{6}$/.test(w1.code) && w1.percent === 10 && w1.min_subtotal_pesewas === 15000 && w1.code === w2.code
    ? ok(`subscriber gets one welcome code (${w1.code}): 10% off over GH₵150`) : fail(JSON.stringify([w1, w2]));
  const small = (await one(`select check_discount($1, 'x@y.com', '0200000000', 10000, 3000) j`, [w1.code])).j;
  !small.ok && small.error.startsWith("DISCOUNT_MIN_SUBTOTAL") ? ok("minimum spend is enforced") : fail(JSON.stringify(small));
  const sv = await one(`select v.id from product_variants v join variant_stock s on s.variant_id = v.id where s.available >= 5 order by v.sku desc limit 1`);
  const items = JSON.stringify([{ variant_id: sv.id, quantity: 3 }]);
  const ko = await one(`select * from place_order_with_discount($1::jsonb, $2::jsonb, $3, null, 'delivery', null, 'paystack', $4)`,
    [items, JSON.stringify(kofi), zone.id, w1.code.toLowerCase()]);
  const expect = Math.round(ko.subtotal_pesewas * 0.1);
  ko.discount_pesewas === expect && ko.total_pesewas === ko.subtotal_pesewas + ko.delivery_pesewas - expect
    ? ok(`code applied at checkout: −${expect} pesewas, total recalculated`) : fail(JSON.stringify(ko));
  const used = await one(`select uses from discount_codes where code = $1`, [w1.code]);
  used.uses === 1 ? ok("code use is counted") : fail(JSON.stringify(used));
  const before = await one(`select count(*)::int n from orders where email = 'yaw@example.com'`);
  await expectError(`select place_order_with_discount($1::jsonb, $2::jsonb, $3, null, 'delivery', null, 'paystack', $4)`,
    [items, JSON.stringify(yaw), zone.id, w1.code], "DISCOUNT_USED_UP", "a one-time code can't be used twice");
  const after = await one(`select count(*)::int n, (select reserved from stock_levels where variant_id = $1) r from orders where email = 'yaw@example.com'`, [sv.id]);
  after.n === before.n ? ok("a rejected code cancels the whole order, no stock held") : fail(JSON.stringify(after));
  await db.query(`update orders set status = 'expired' where id = $1`, [ko.id]);
  const rel = await one(`select c.uses, r.status from discount_codes c join discount_redemptions r on r.code_id = c.id where c.code = $1`, [w1.code]);
  rel.uses === 0 && rel.status === "released" ? ok("an unpaid, expired order gives the code back") : fail(JSON.stringify(rel));
  await db.query(`insert into discount_codes (code, kind, value, once_per_customer) values ('SAVE20', 'fixed', 2000, true), ('FREESHIP', 'free_delivery', 0, false)`);
  const y1 = await one(`select * from place_order_with_discount($1::jsonb, $2::jsonb, $3, null, 'delivery', null, 'cod', 'SAVE20')`, [JSON.stringify([{ variant_id: sv.id, quantity: 1 }]), JSON.stringify(yaw), zone.id]);
  y1.discount_pesewas === 2000 ? ok("fixed-amount campaign code works") : fail(JSON.stringify(y1));
  await expectError(`select place_order_with_discount($1::jsonb, $2::jsonb, $3, null, 'delivery', null, 'cod', 'SAVE20')`,
    [JSON.stringify([{ variant_id: sv.id, quantity: 1 }]), JSON.stringify(yaw), zone.id], "DISCOUNT_ALREADY_USED", "once-per-customer codes block a second use");
  const fs = (await one(`select check_discount('freeship', 'a@b.com', '0200000001', 5000, $1) j`, [zone.fee_pesewas])).j;
  fs.ok && fs.amount === zone.fee_pesewas ? ok("free-delivery code removes the delivery fee") : fail(JSON.stringify(fs));
  const fo = (await one(`select check_discount($1, 'yaw@example.com', '0261112222', 20000, 3000) j`, [w1.code])).j;
  !fo.ok && fo.error === "DISCOUNT_FIRST_ORDER" ? ok("welcome codes only work on a customer's first order") : fail(JSON.stringify(fo));
}

console.log("\nOrder emails, referrals, alerts, wishlist, reviews");
{
  const sv = await one(`select v.id, v.product_id from product_variants v join variant_stock s on s.variant_id = v.id where s.available >= 3 order by v.sku limit 1`);
  const efua = { email: "efua@example.com", phone: "0279998888", full_name: "Efua Mensima", region: "Central", city: "Cape Coast", address_line: "3 Castle Rd" };
  const eo = await one(`select * from place_order_with_discount($1::jsonb, $2::jsonb, $3, null, 'delivery', null, 'cod', null)`,
    [JSON.stringify([{ variant_id: sv.id, quantity: 1 }]), JSON.stringify(efua), zone.id]);
  const q1 = await one(`select count(*)::int n from email_outbox where kind = 'order_confirmed' and payload->>'order_id' = $1`, [eo.id]);
  q1.n === 1 ? ok("order confirmation email queued for a pay-on-delivery order") : fail(`confirm emails ${q1.n} (status ${eo.status})`);
  await db.query(`update orders set status = 'shipped' where id = $1`, [eo.id]);
  await db.query(`update orders set status = 'shipped' where id = $1`, [eo.id]);
  const q2 = await one(`select count(*)::int n from email_outbox where kind = 'order_shipped' and payload->>'order_id' = $1`, [eo.id]);
  q2.n === 1 ? ok("shipped email queued once") : fail(`shipped ${q2.n}`);

  await db.query(`update orders set payment_status = 'paid' where id = $1`, [eo.id]);
  const rc = await one(`select code, value from discount_codes where source = 'referral' and owner_email = 'efua@example.com'`);
  rc && /^EFUA-[A-Z0-9]{4}$/.test(rc.code) && rc.value === 2000 ? ok(`paid customer gets a share code (${rc.code}, GH₵20 for friends)`) : fail(JSON.stringify(rc));
  const own = (await one(`select check_discount($1, 'efua@example.com', '0279998888', 20000, 3000) j`, [rc.code])).j;
  !own.ok && own.error === "DISCOUNT_OWN_CODE" ? ok("customers can't use their own share code") : fail(JSON.stringify(own));
  const kwame = { email: "kwame@example.com", phone: "0551234567", full_name: "Kwame Darko", region: "Ashanti", city: "Kumasi", address_line: "9 Adum St" };
  const ko = await one(`select * from place_order_with_discount($1::jsonb, $2::jsonb, $3, null, 'delivery', null, 'cod', $4)`,
    [JSON.stringify([{ variant_id: sv.id, quantity: 2 }]), JSON.stringify(kwame), zone.id, rc.code]);
  ko.discount_pesewas === 2000 ? ok("a friend gets GH₵20 off with the share code") : fail(JSON.stringify(ko));
  await db.query(`update orders set payment_status = 'paid' where id = $1`, [ko.id]);
  const rw = await one(`select c.code, c.owner_email, c.max_uses, (select count(*)::int from email_outbox where kind = 'referral_reward' and to_email = 'efua@example.com') q
    from referrals r join discount_codes c on c.id = r.reward_code_id where r.order_id = $1`, [ko.id]);
  rw && rw.owner_email === "efua@example.com" && rw.max_uses === 1 && rw.q === 1 ? ok(`referrer earns a GH₵20 thank-you code (${rw.code}) by email`) : fail(JSON.stringify(rw));
  const steal = (await one(`select check_discount($1, 'someone@else.com', '0200000009', 20000, 3000) j`, [rw.code])).j;
  !steal.ok && steal.error === "DISCOUNT_NOT_YOURS" ? ok("thank-you codes only work for the referrer") : fail(JSON.stringify(steal));

  const sold = await one(`select v.id from product_variants v join variant_stock s on s.variant_id = v.id order by s.available, v.sku limit 1`);
  await db.query(`update stock_levels set on_hand = reserved where variant_id = $1`, [sold.id]);
  await db.query(`insert into stock_alerts (variant_id, email) values ($1, 'waiting@example.com')`, [sold.id]);
  await db.query(`update stock_levels set on_hand = on_hand + 5 where variant_id = $1`, [sold.id]);
  const bis = await one(`select count(*)::int n from email_outbox where kind = 'back_in_stock' and to_email = 'waiting@example.com'`);
  bis.n === 1 ? ok("back-in-stock email queued when the size returns") : fail(`bis ${bis.n}`);

  const pr = await one(`select id, price_pesewas from products where status = 'active' order by name limit 1`);
  await db.query(`insert into wishlist_items (email, product_id, price_at_save) values ('fan@example.com', $1, $2)`, [pr.id, pr.price_pesewas]);
  await db.query(`update products set price_pesewas = price_pesewas - 1000 where id = $1`, [pr.id]);
  await db.query(`update products set price_pesewas = price_pesewas + 500 where id = $1`, [pr.id]);
  const ws = await one(`select count(*)::int n from email_outbox where kind = 'wishlist_sale' and to_email = 'fan@example.com'`);
  ws.n === 1 ? ok("wishlist sale email queued when the price drops (not when it rises)") : fail(`wishlist ${ws.n}`);
  await db.query(`update products set price_pesewas = $2 where id = $1`, [pr.id, pr.price_pesewas]);

  const ab = await one(`select * from place_order_with_discount($1::jsonb, $2::jsonb, $3, null, 'delivery', null, 'paystack', null)`,
    [JSON.stringify([{ variant_id: sv.id, quantity: 1 }]), JSON.stringify({ ...efua, email: "browser@example.com", phone: "0244000111" }), zone.id]);
  await db.query(`update orders set created_at = now() - interval '2 hours' where id = $1`, [ab.id]);
  const run1 = (await one(`select run_email_scheduler() j`)).j;
  const run2 = (await one(`select run_email_scheduler() j`)).j;
  const abq = await one(`select count(*)::int n from email_outbox where kind = 'abandoned_bag' and to_email = 'browser@example.com'`);
  abq.n === 1 && run1.abandoned >= 1 && run2.abandoned === 0 ? ok("abandoned-bag reminder queued once, an hour after checkout") : fail(JSON.stringify([abq, run1, run2]));

  await db.query(`insert into reviews (product_id, rating, author_name, status, fit) values ($1, 5, 'Ama', 'approved', 'true'), ($1, 4, 'Kojo', 'approved', 'small'), ($1, 1, 'Spam', 'pending', null)`, [pr.id]);
  const rt = await one(`select * from product_rating($1)`, [pr.id]);
  Number(rt.average) === 4.5 && rt.total === 2 && rt.true_to_size === 1 ? ok("ratings count approved reviews only (4.5 from 2)") : fail(JSON.stringify(rt));
  const rank = await one(`select count(*)::int n from product_sales_rank()`);
  const vs = await one(`select count(*)::int n from catalog_variant_stock()`);
  rank.n > 0 && vs.n > 0 ? ok("best-seller ranking and per-size stock available for the shop") : fail(JSON.stringify([rank, vs]));
}

console.log("\nStudent discount & model applications");
{
  const dom = async (e) => (await one(`select * from student_domain_status($1)`, [e]));
  const a = await dom("kwame.mensah@st.ug.edu.gh"), b = await dom("staff@ug.edu.gh"), c = await dom("ama@gmail.com"), d = await dom("x@st.upsa.edu.gh");
  a.ok && a.institution === "University of Ghana" ? ok("UG student email accepted") : fail(JSON.stringify(a));
  !b.ok ? ok("UG staff email refused") : fail(JSON.stringify(b));
  !c.ok ? ok("Gmail refused") : fail(JSON.stringify(c));
  d.ok ? ok("other .edu.gh student emails accepted") : fail(JSON.stringify(d));
  const s1 = await one(`select * from issue_student_code('Kwame.Mensah@st.ug.edu.gh', 'Kwame', 'University of Ghana')`);
  const s2 = await one(`select * from issue_student_code('kwame.mensah@st.ug.edu.gh', '', 'University of Ghana')`);
  s1.code.startsWith("STU-") && s1.value === 15 && s1.max_uses === 3 && !s1.once_per_customer && s1.code === s2.code
    ? ok(`verified student gets one personal 15% code (${s1.code}), reused on repeat`) : fail(JSON.stringify([s1, s2]));
  const chk = (await one(`select check_discount($1, 'kwame@gmail.com', '0244111222', 20000, 3000) j`, [s1.code])).j;
  chk.ok && chk.amount === 3000 ? ok("student code works at checkout with any email (15% of GH₵200)") : fail(JSON.stringify(chk));
  await expectError(`insert into model_applications (full_name, email, phone, date_of_birth, city, model_for, photos) values ('Young', 'y@example.com', '0244000000', current_date - interval '16 years', 'Accra', 'women', '{a.jpg}')`, [], "check", "model applicants must be 18 or older");
  await db.query(`insert into model_applications (full_name, email, phone, date_of_birth, city, model_for, photos) values ('Esi Ofori', 'esi@example.com', '0244000000', '2000-01-01', 'Accra', 'women', '{a.jpg,b.jpg}')`);
  ok("adult model application saved");
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll database checks passed");
process.exit(failures ? 1 : 0);
