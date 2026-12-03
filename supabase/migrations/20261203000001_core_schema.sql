-- =============================================================================
-- INKOT — core schema
-- Catalogue, SKUs, stock ledger, suppliers & purchase orders, orders, payments.
-- All money is stored as integer PESEWAS (GH₵1.00 = 100) to avoid rounding.
-- =============================================================================

-- gen_random_uuid() is built into Postgres 13+, no extension needed.

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.user_role as enum ('customer', 'staff', 'admin');
create type public.product_status as enum ('draft', 'active', 'archived');
-- ready_to_wear = INKOT Shop; blank = garments reserved for INKOT Create printing
create type public.stock_class as enum ('ready_to_wear', 'blank');
create type public.media_kind as enum ('image', 'video');
create type public.stock_movement_type as enum (
  'receipt',          -- goods received from a supplier / purchase order
  'sale',             -- paid order leaves stock
  'return',           -- customer return back into stock
  'adjustment',       -- manual correction (+/-)
  'damage',           -- written off as damaged / defective
  'count_correction', -- physical stock-take difference
  'transfer_in',
  'transfer_out',
  'production_use'    -- blank used for an INKOT Create print (future)
);
create type public.po_status as enum (
  'draft', 'ordered', 'in_transit', 'partially_received', 'received', 'cancelled'
);
create type public.order_status as enum (
  'pending_payment', 'paid', 'processing', 'packed', 'shipped',
  'delivered', 'cancelled', 'expired', 'refunded'
);
create type public.payment_status as enum ('unpaid', 'paid', 'failed', 'refunded');

-- -----------------------------------------------------------------------------
-- Profiles & roles
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  email       text,
  phone       text,
  role        public.user_role not null default 'customer',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('staff', 'admin')
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- Customers may edit their own profile but never their own role.
create or replace function public.guard_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null           -- service role / SQL editor bypass
     and not public.is_admin() then
    raise exception 'Only an admin can change roles';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_guard_role
  before update on public.profiles
  for each row execute function public.guard_profile_role();

-- Shared updated_at helper
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Catalogue
-- -----------------------------------------------------------------------------
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  slug       text not null unique,
  sort_order int  not null default 0,
  created_at timestamptz not null default now()
);

create table public.collections (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique,
  description text,
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.products (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null,
  slug                text not null unique,
  description         text,
  category_id         uuid references public.categories (id) on delete set null,
  collection_id       uuid references public.collections (id) on delete set null,
  status              public.product_status not null default 'draft',
  stock_class         public.stock_class not null default 'ready_to_wear',
  price_pesewas       int not null check (price_pesewas >= 0),
  compare_at_pesewas  int check (compare_at_pesewas is null or compare_at_pesewas >= 0),
  -- Transparency fields (video-first shopping)
  fabric              text,          -- e.g. "100% cotton, 220gsm"
  care                text,
  fit_notes           text,          -- e.g. "Relaxed fit. Size down for a regular fit."
  stretch             text,          -- none / slight / medium / high
  thickness           text,          -- light / medium / heavy
  transparency        text,          -- opaque / slightly sheer / sheer
  model_info          text,          -- e.g. "Model is 1.83m, 78kg, wears L"
  is_featured         boolean not null default false,
  tags                text[] not null default '{}',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  published_at        timestamptz
);
create index products_status_idx on public.products (status);
create index products_category_idx on public.products (category_id);
create index products_collection_idx on public.products (collection_id);
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

create table public.product_media (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  kind        public.media_kind not null default 'image',
  url         text not null,
  poster_url  text,                       -- thumbnail for videos
  alt         text,
  view        text,                       -- front / back / side / detail / fabric / model
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index product_media_product_idx on public.product_media (product_id, sort_order);

create table public.product_variants (
  id                uuid primary key default gen_random_uuid(),
  product_id        uuid not null references public.products (id) on delete cascade,
  sku               text not null unique,     -- e.g. INK-TS-001-BLK-L
  barcode           text unique,
  color             text,
  color_hex         text,
  size              text,
  price_pesewas     int check (price_pesewas is null or price_pesewas >= 0), -- overrides product price
  measurements      jsonb not null default '{}'::jsonb, -- {"chest_cm":56,"length_cm":72,...}
  weight_g          int,
  reorder_point     int not null default 5 check (reorder_point >= 0),
  reorder_qty       int not null default 20 check (reorder_qty >= 0),
  avg_cost_pesewas  int not null default 0,   -- weighted average landed cost
  is_active         boolean not null default true,
  sort_order        int not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index product_variants_product_idx on public.product_variants (product_id);
create trigger product_variants_touch before update on public.product_variants
  for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Stock: locations, levels, append-only ledger
-- -----------------------------------------------------------------------------
create table public.locations (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  name       text not null,
  is_default boolean not null default false,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index locations_one_default on public.locations (is_default) where is_default;

create table public.stock_levels (
  variant_id   uuid not null references public.product_variants (id) on delete cascade,
  location_id  uuid not null references public.locations (id) on delete restrict,
  on_hand      int not null default 0,
  reserved     int not null default 0,
  bin_location text,                         -- shelf / rack code in the warehouse
  updated_at   timestamptz not null default now(),
  primary key (variant_id, location_id),
  constraint stock_on_hand_nonneg check (on_hand >= 0),
  constraint stock_reserved_nonneg check (reserved >= 0),
  constraint stock_reserved_le_on_hand check (reserved <= on_hand)
);

-- Every change to on_hand is a row here. Never updated, never deleted.
create table public.stock_movements (
  id                bigint generated always as identity primary key,
  variant_id        uuid not null references public.product_variants (id) on delete restrict,
  location_id       uuid not null references public.locations (id) on delete restrict,
  movement_type     public.stock_movement_type not null,
  quantity          int not null check (quantity <> 0),   -- signed change to on_hand
  unit_cost_pesewas int,
  balance_after     int,                                   -- on_hand after this movement
  reference_type    text,                                  -- 'order' | 'purchase_order' | 'stock_take' | ...
  reference_id      uuid,
  note              text,
  created_by        uuid references auth.users (id) on delete set null,
  created_at        timestamptz not null default now()
);
create index stock_movements_variant_idx on public.stock_movements (variant_id, created_at desc);
create index stock_movements_ref_idx on public.stock_movements (reference_type, reference_id);

create or replace function public.prevent_mutation()
returns trigger language plpgsql as $$
begin
  raise exception '% is append-only', tg_table_name;
end $$;

create trigger stock_movements_append_only
  before update or delete on public.stock_movements
  for each row execute function public.prevent_mutation();

-- Applying a movement updates the level (and weighted average cost on receipts).
create or replace function public.apply_stock_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_old_on_hand int;
  v_new_on_hand int;
  v_old_cost    int;
begin
  insert into public.stock_levels (variant_id, location_id, on_hand)
  values (new.variant_id, new.location_id, 0)
  on conflict (variant_id, location_id) do nothing;

  select on_hand into v_old_on_hand
  from public.stock_levels
  where variant_id = new.variant_id and location_id = new.location_id
  for update;

  v_new_on_hand := v_old_on_hand + new.quantity;
  if v_new_on_hand < 0 then
    raise exception 'Insufficient stock for variant % (on hand %, change %)',
      new.variant_id, v_old_on_hand, new.quantity;
  end if;

  update public.stock_levels
     set on_hand = v_new_on_hand, updated_at = now()
   where variant_id = new.variant_id and location_id = new.location_id;

  if new.movement_type = 'receipt' and new.quantity > 0 and new.unit_cost_pesewas is not null then
    select avg_cost_pesewas into v_old_cost from public.product_variants where id = new.variant_id;
    update public.product_variants
       set avg_cost_pesewas = case
             when greatest(v_old_on_hand, 0) + new.quantity = 0 then new.unit_cost_pesewas
             else round(
               (greatest(v_old_on_hand, 0)::numeric * v_old_cost + new.quantity::numeric * new.unit_cost_pesewas)
               / (greatest(v_old_on_hand, 0) + new.quantity)
             )::int
           end
     where id = new.variant_id;
  end if;

  new.balance_after := v_new_on_hand;
  return new;
end $$;

create trigger stock_movements_apply
  before insert on public.stock_movements
  for each row execute function public.apply_stock_movement();

-- -----------------------------------------------------------------------------
-- Suppliers & purchase orders (China now, Bangladesh later)
-- -----------------------------------------------------------------------------
create table public.suppliers (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  country       text not null default 'China',
  channel       text,           -- 1688 / Alibaba / factory / market
  contact_name  text,
  phone         text,
  email         text,
  wechat        text,
  website       text,
  notes         text,
  rating        int check (rating between 1 and 5),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

create sequence public.po_number_seq start 1001;

create table public.purchase_orders (
  id                   uuid primary key default gen_random_uuid(),
  po_number            text not null unique default ('PO-' || nextval('public.po_number_seq')),
  supplier_id          uuid not null references public.suppliers (id) on delete restrict,
  status               public.po_status not null default 'draft',
  currency             text not null default 'CNY',
  exchange_rate        numeric(14, 6) not null default 1 check (exchange_rate > 0), -- GH₵ per 1 unit of currency
  shipping_pesewas     int not null default 0 check (shipping_pesewas >= 0),
  duties_pesewas       int not null default 0 check (duties_pesewas >= 0),
  other_costs_pesewas  int not null default 0 check (other_costs_pesewas >= 0),
  expected_at          date,
  ordered_at           timestamptz,
  received_at          timestamptz,
  notes                text,
  created_by           uuid references auth.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create trigger purchase_orders_touch before update on public.purchase_orders
  for each row execute function public.touch_updated_at();

create table public.purchase_order_items (
  id                 uuid primary key default gen_random_uuid(),
  purchase_order_id  uuid not null references public.purchase_orders (id) on delete cascade,
  variant_id         uuid not null references public.product_variants (id) on delete restrict,
  qty_ordered        int not null check (qty_ordered > 0),
  qty_received       int not null default 0 check (qty_received >= 0),
  unit_cost_foreign  numeric(14, 4) not null check (unit_cost_foreign >= 0),
  unique (purchase_order_id, variant_id)
);

-- -----------------------------------------------------------------------------
-- Delivery
-- -----------------------------------------------------------------------------
create table public.delivery_zones (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  description   text,
  fee_pesewas   int not null check (fee_pesewas >= 0),
  eta_min_days  int not null default 1,
  eta_max_days  int not null default 3,
  sort_order    int not null default 0,
  is_active     boolean not null default true
);

-- -----------------------------------------------------------------------------
-- Orders & payments
-- -----------------------------------------------------------------------------
create sequence public.order_number_seq start 100001;

create table public.orders (
  id                  uuid primary key default gen_random_uuid(),
  order_number        text not null unique default ('INK-' || nextval('public.order_number_seq')),
  access_token        uuid not null default gen_random_uuid(), -- guest order tracking link
  customer_id         uuid references auth.users (id) on delete set null,
  email               text not null,
  phone               text not null,
  full_name           text not null,
  region              text not null,
  city                text not null,
  address_line        text not null,
  landmark            text,
  gps_address         text,                 -- Ghana Post GPS, e.g. GA-123-4567
  delivery_zone_id    uuid references public.delivery_zones (id) on delete set null,
  subtotal_pesewas    int not null check (subtotal_pesewas >= 0),
  delivery_pesewas    int not null default 0 check (delivery_pesewas >= 0),
  discount_pesewas    int not null default 0 check (discount_pesewas >= 0),
  total_pesewas       int not null check (total_pesewas >= 0),
  status              public.order_status not null default 'pending_payment',
  payment_status      public.payment_status not null default 'unpaid',
  payment_channel     text,
  paystack_reference  text unique,
  paid_at             timestamptz,
  reserved_until      timestamptz,
  courier             text,
  tracking_code       text,
  needs_attention     boolean not null default false,
  customer_note       text,
  internal_note       text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_pending_idx on public.orders (reserved_until) where status = 'pending_payment';
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

create table public.order_items (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.orders (id) on delete cascade,
  variant_id       uuid not null references public.product_variants (id) on delete restrict,
  product_name     text not null,
  variant_label    text,
  sku              text not null,
  image_url        text,
  unit_price_pesewas int not null,
  unit_cost_pesewas  int not null default 0,   -- snapshot for margin reporting
  quantity         int not null check (quantity > 0),
  line_total_pesewas int not null
);
create index order_items_order_idx on public.order_items (order_id);

-- Order timeline (append-only)
create table public.order_events (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete cascade,
  status      public.order_status,
  note        text,
  is_public   boolean not null default true,   -- shown on the customer's tracking page
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);
create trigger order_events_append_only
  before update on public.order_events
  for each row execute function public.prevent_mutation();

create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete restrict,
  provider     text not null default 'paystack',
  reference    text not null unique,
  amount_pesewas int not null,
  currency     text not null default 'GHS',
  status       text not null,          -- success / failed / abandoned
  channel      text,                   -- mobile_money / card / bank
  raw          jsonb,
  verified_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index payments_order_idx on public.payments (order_id);
