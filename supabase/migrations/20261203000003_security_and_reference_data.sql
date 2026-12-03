-- =============================================================================
-- INKOT — Row Level Security, storage bucket, reference data
-- Principle: the public can read the active catalogue; customers can read
-- their own orders; staff can manage everything; money and stock only move
-- through the database functions.
-- =============================================================================

alter table public.profiles             enable row level security;
alter table public.categories           enable row level security;
alter table public.collections          enable row level security;
alter table public.products             enable row level security;
alter table public.product_media        enable row level security;
alter table public.product_variants     enable row level security;
alter table public.locations            enable row level security;
alter table public.stock_levels         enable row level security;
alter table public.stock_movements      enable row level security;
alter table public.suppliers            enable row level security;
alter table public.purchase_orders      enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.delivery_zones       enable row level security;
alter table public.orders               enable row level security;
alter table public.order_items          enable row level security;
alter table public.order_events         enable row level security;
alter table public.payments             enable row level security;

-- Profiles
create policy "own profile read"   on public.profiles for select using (id = auth.uid() or public.is_staff());
create policy "own profile update" on public.profiles for update using (id = auth.uid() or public.is_admin());

-- Public catalogue
create policy "public categories"  on public.categories  for select using (true);
create policy "public collections" on public.collections for select using (is_active or public.is_staff());
create policy "public products"    on public.products    for select using (status = 'active' or public.is_staff());
create policy "public media"       on public.product_media for select using (
  public.is_staff() or exists (select 1 from public.products p where p.id = product_id and p.status = 'active'));
create policy "public variants"    on public.product_variants for select using (
  public.is_staff() or (is_active and exists (select 1 from public.products p where p.id = product_id and p.status = 'active')));
create policy "public zones"       on public.delivery_zones for select using (is_active or public.is_staff());

-- Staff write access to catalogue & purchasing
create policy "staff categories"  on public.categories       for all using (public.is_staff()) with check (public.is_staff());
create policy "staff collections" on public.collections      for all using (public.is_staff()) with check (public.is_staff());
create policy "staff products"    on public.products         for all using (public.is_staff()) with check (public.is_staff());
create policy "staff media"       on public.product_media    for all using (public.is_staff()) with check (public.is_staff());
create policy "staff variants"    on public.product_variants for all using (public.is_staff()) with check (public.is_staff());
create policy "staff zones"       on public.delivery_zones   for all using (public.is_admin()) with check (public.is_admin());
create policy "staff locations"   on public.locations        for select using (public.is_staff());
create policy "admin locations"   on public.locations        for all using (public.is_admin()) with check (public.is_admin());
create policy "staff suppliers"   on public.suppliers        for all using (public.is_staff()) with check (public.is_staff());
create policy "staff pos"         on public.purchase_orders  for all using (public.is_staff()) with check (public.is_staff());
create policy "staff po items"    on public.purchase_order_items for all using (public.is_staff()) with check (public.is_staff());

-- Stock: read-only for staff (writes go through functions / triggers)
create policy "staff stock levels read" on public.stock_levels for select using (public.is_staff());
create policy "staff bin location"      on public.stock_levels for update using (public.is_staff()) with check (public.is_staff());
create policy "staff movements read"    on public.stock_movements for select using (public.is_staff());
-- Only bin_location may be edited directly; quantities are protected.
create or replace function public.guard_stock_level_update()
returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated'
     and (new.on_hand is distinct from old.on_hand or new.reserved is distinct from old.reserved) then
    raise exception 'Stock quantities can only change through stock movements';
  end if;
  return new;
end $$;
create trigger stock_levels_guard before update on public.stock_levels
  for each row execute function public.guard_stock_level_update();

-- Orders
create policy "own orders"      on public.orders for select using (customer_id = auth.uid() or public.is_staff());
create policy "staff orders"    on public.orders for update using (public.is_staff()) with check (public.is_staff());
create policy "own order items" on public.order_items for select using (
  public.is_staff() or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
create policy "own order events" on public.order_events for select using (
  public.is_staff() or (is_public and exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid())));
create policy "staff order notes" on public.order_events for insert with check (public.is_staff());
create policy "staff payments"  on public.payments for select using (public.is_staff());

-- Staff may only edit notes/flags on orders directly; statuses & money go through functions.
create or replace function public.guard_order_update()
returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' and (
       new.status is distinct from old.status
    or new.payment_status is distinct from old.payment_status
    or new.total_pesewas is distinct from old.total_pesewas
    or new.subtotal_pesewas is distinct from old.subtotal_pesewas
    or new.delivery_pesewas is distinct from old.delivery_pesewas
    or new.paystack_reference is distinct from old.paystack_reference
    or new.paid_at is distinct from old.paid_at) then
    raise exception 'Use update_order_status() to change order status or payment fields';
  end if;
  return new;
end $$;
create trigger orders_guard before update on public.orders
  for each row execute function public.guard_order_update();

-- -----------------------------------------------------------------------------
-- Storage: public bucket for product photos & videos (50 MB per file)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-media', 'product-media', true, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do nothing;

create policy "public read product media" on storage.objects
  for select using (bucket_id = 'product-media');
create policy "staff upload product media" on storage.objects
  for insert with check (bucket_id = 'product-media' and public.is_staff());
create policy "staff update product media" on storage.objects
  for update using (bucket_id = 'product-media' and public.is_staff());
create policy "staff delete product media" on storage.objects
  for delete using (bucket_id = 'product-media' and public.is_staff());

-- -----------------------------------------------------------------------------
-- Reference data
-- -----------------------------------------------------------------------------
insert into public.locations (code, name, is_default) values ('MAIN', 'Main warehouse — Accra', true);

insert into public.delivery_zones (name, description, fee_pesewas, eta_min_days, eta_max_days, sort_order) values
  ('Accra (central)',          'Osu, Labone, East Legon, Airport, Cantonments, Dzorwulu, etc.', 3000, 1, 2, 1),
  ('Greater Accra (outer)',    'Tema, Kasoa, Madina, Adenta, Dodowa, Amasaman, etc.',          4500, 1, 3, 2),
  ('Kumasi',                   'Ashanti Region — Kumasi metro',                                 5500, 2, 4, 3),
  ('Other regional capitals',  'Takoradi, Cape Coast, Tamale, Ho, Sunyani, Koforidua, etc.',   6000, 2, 5, 4),
  ('Rest of Ghana',            'Other towns — delivered to the nearest station',                7000, 3, 7, 5);

insert into public.categories (name, slug, sort_order) values
  ('T-shirts', 't-shirts', 1),
  ('Shirts', 'shirts', 2),
  ('Polos', 'polos', 3),
  ('Trousers', 'trousers', 4),
  ('Shorts', 'shorts', 5),
  ('Sets', 'sets', 6),
  ('Accessories', 'accessories', 7);

insert into public.collections (name, slug, description, sort_order) values
  ('INKOT Essentials', 'essentials', 'Affordable everyday basics.', 1),
  ('INKOT Urban',      'urban',      'Youthful, streetwear-inspired pieces.', 2),
  ('INKOT Casual',     'casual',     'Relaxed everyday outfits.', 3),
  ('INKOT Select',     'select',     'Higher-quality smart-casual.', 4),
  ('INKOT Drops',      'drops',      'Limited-edition and trending.', 5);
