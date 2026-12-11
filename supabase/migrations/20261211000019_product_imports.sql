-- Product importer: links (server reader) and the "Send to KOTARE" browser button (AliExpress, 1688...).
-- Every import becomes a draft product that is edited in the normal product editor before publishing.

create table public.import_settings (
  id                 boolean primary key default true check (id),
  button_token       text not null default replace(gen_random_uuid()::text, '-', ''),
  markup_percent     int not null default 100 check (markup_percent between 0 and 1000),
  shipping_pesewas   int not null default 3000 check (shipping_pesewas between 0 and 1000000),
  round_to_pesewas   int not null default 500 check (round_to_pesewas in (100, 500, 1000)),
  live_rates         boolean not null default true,
  rates              jsonb not null default '{"USD": 15.5, "CNY": 2.15, "EUR": 17, "GBP": 19.5, "NGN": 0.0095}'::jsonb,
  rates_updated_at   timestamptz,
  translate          boolean not null default true,
  updated_at         timestamptz not null default now()
);
insert into public.import_settings default values;
alter table public.import_settings enable row level security;
create policy "catalog team reads import settings" on public.import_settings for select using (public.has_permission('catalog'));
create policy "catalog team edits import settings" on public.import_settings for update
  using (public.has_permission('catalog')) with check (public.has_permission('catalog'));

-- Raw page data sent by the browser button, waiting for a signed-in team member to open it.
create table public.import_captures (
  id          uuid primary key default gen_random_uuid(),
  payload     jsonb not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
alter table public.import_captures enable row level security; -- server only

create table public.product_imports (
  id                uuid primary key default gen_random_uuid(),
  source_url        text not null check (length(source_url) <= 2000),
  site              text not null default 'web',
  method            text not null default 'link' check (method in ('link', 'button', 'paste')),
  status            text not null default 'processing' check (status in ('processing', 'ready', 'failed')),
  product_id        uuid references public.products (id) on delete set null,
  title             text,
  image_url         text,
  supplier_price    numeric(12, 2),
  supplier_currency text,
  cost_pesewas      int,
  translated        boolean not null default false,
  notes             text[] not null default '{}',
  error             text,
  data              jsonb,
  created_by        uuid references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index product_imports_recent_idx on public.product_imports (created_at desc);
create index product_imports_product_idx on public.product_imports (product_id);
alter table public.product_imports enable row level security;
create policy "catalog team reads imports" on public.product_imports for select using (public.has_permission('catalog'));
create policy "catalog team deletes imports" on public.product_imports for delete using (public.has_permission('catalog'));
