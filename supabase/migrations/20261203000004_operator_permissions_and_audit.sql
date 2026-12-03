-- =============================================================================
-- INKOT — Operators (sub-admins) with granular permissions + activity log
--
-- Roles:
--   admin    → owner. Everything, always.
--   staff    → "operator". Can only do what their permissions allow.
--   customer → shoppers.
--
-- Permissions (text values stored in profiles.permissions):
--   orders      view & fulfil orders, cancel, refund, customer details
--   catalog     create/edit products, variants, photos & videos, categories
--   inventory   stock adjustments, damage write-offs, stock takes, shelves
--   purchasing  suppliers, purchase orders, receiving goods
--   reports     revenue, profit and cost figures on the dashboard
--   settings    delivery zones & fees
--   team        invite / edit / suspend operators (cannot create admins or
--               grant 'team' to anyone)
-- =============================================================================

alter table public.profiles
  add column permissions text[] not null default '{}',
  add column is_active   boolean not null default true,
  add column invited_by  uuid references auth.users (id) on delete set null,
  add column invited_at  timestamptz;

alter table public.profiles add constraint profiles_permissions_valid check (
  permissions <@ array['orders','catalog','inventory','purchasing','reports','settings','team']::text[]
);

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('staff', 'admin') and is_active
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin' and is_active
  );
$$;

create or replace function public.has_permission(p_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active
      and (role = 'admin' or (role = 'staff' and p_permission = any (permissions)))
  );
$$;
grant execute on function public.has_permission(text) to authenticated;

-- Who may change roles / permissions / active status.
create or replace function public.guard_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null then
    return new;                                   -- service role / SQL editor
  end if;
  if new.role is not distinct from old.role
     and new.permissions is not distinct from old.permissions
     and new.is_active is not distinct from old.is_active then
    return new;                                   -- ordinary profile edit
  end if;
  if public.is_admin() then
    if old.id = auth.uid() and (new.role <> 'admin' or not new.is_active) then
      raise exception 'You cannot remove your own admin access';
    end if;
    return new;
  end if;
  if public.has_permission('team') then
    if old.id = auth.uid() then raise exception 'You cannot change your own access'; end if;
    if old.role = 'admin' or new.role = 'admin' then raise exception 'Only an admin can manage admins'; end if;
    if 'team' = any (new.permissions) and not ('team' = any (old.permissions)) then
      raise exception 'Only an admin can grant team management';
    end if;
    return new;
  end if;
  raise exception 'Only an admin can change roles';
end $$;

-- -----------------------------------------------------------------------------
-- Tighten policies: replace blanket staff access with specific permissions.
-- -----------------------------------------------------------------------------
drop policy "staff categories"  on public.categories;
drop policy "staff collections" on public.collections;
drop policy "staff products"    on public.products;
drop policy "staff media"       on public.product_media;
drop policy "staff variants"    on public.product_variants;
drop policy "staff zones"       on public.delivery_zones;
drop policy "staff suppliers"   on public.suppliers;
drop policy "staff pos"         on public.purchase_orders;
drop policy "staff po items"    on public.purchase_order_items;
drop policy "staff bin location" on public.stock_levels;
drop policy "staff orders"      on public.orders;
drop policy "staff order notes" on public.order_events;
drop policy "staff payments"    on public.payments;
drop policy "own profile update" on public.profiles;

create policy "catalog write categories"  on public.categories  for all using (public.has_permission('catalog')) with check (public.has_permission('catalog'));
create policy "catalog write collections" on public.collections for all using (public.has_permission('catalog')) with check (public.has_permission('catalog'));
create policy "catalog insert products" on public.products for insert with check (public.has_permission('catalog'));
create policy "catalog update products" on public.products for update using (public.has_permission('catalog')) with check (public.has_permission('catalog'));
create policy "catalog delete products" on public.products for delete using (public.has_permission('catalog'));
create policy "catalog write media"    on public.product_media    for all using (public.has_permission('catalog')) with check (public.has_permission('catalog'));
create policy "catalog insert variants" on public.product_variants for insert with check (public.has_permission('catalog'));
create policy "catalog update variants" on public.product_variants for update using (public.has_permission('catalog')) with check (public.has_permission('catalog'));
create policy "catalog delete variants" on public.product_variants for delete using (public.has_permission('catalog'));

create policy "settings zones" on public.delivery_zones for all using (public.has_permission('settings')) with check (public.has_permission('settings'));

create policy "purchasing suppliers" on public.suppliers for all using (public.has_permission('purchasing')) with check (public.has_permission('purchasing'));
create policy "purchasing pos"       on public.purchase_orders for all using (public.has_permission('purchasing')) with check (public.has_permission('purchasing'));
create policy "purchasing po items"  on public.purchase_order_items for all using (public.has_permission('purchasing')) with check (public.has_permission('purchasing'));

create policy "inventory bin location" on public.stock_levels for update using (public.has_permission('inventory')) with check (public.has_permission('inventory'));

create policy "orders update"      on public.orders for update using (public.has_permission('orders')) with check (public.has_permission('orders'));
create policy "orders notes"       on public.order_events for insert with check (public.has_permission('orders'));
create policy "orders payments"    on public.payments for select using (public.has_permission('orders') or public.has_permission('reports'));

create policy "own profile update" on public.profiles for update
  using (id = auth.uid() or public.is_admin() or (public.has_permission('team') and role <> 'admin'));

drop policy "staff upload product media" on storage.objects;
drop policy "staff update product media" on storage.objects;
drop policy "staff delete product media" on storage.objects;
create policy "catalog upload product media" on storage.objects
  for insert with check (bucket_id = 'product-media' and public.has_permission('catalog'));
create policy "catalog update product media" on storage.objects
  for update using (bucket_id = 'product-media' and public.has_permission('catalog'));
create policy "catalog delete product media" on storage.objects
  for delete using (bucket_id = 'product-media' and public.has_permission('catalog'));

-- -----------------------------------------------------------------------------
-- Functions: require the matching permission
-- -----------------------------------------------------------------------------
create or replace function public.require_permission(p text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission(p) then
    raise exception 'FORBIDDEN: you need the "%" permission for this', p;
  end if;
end $$;

do $$
declare
  fn record;
  def text;
begin
  -- Swap the generic is_staff() checks inside existing functions for specific ones.
  for fn in
    select p.oid, p.proname, x.perm
    from pg_proc p
    join (values ('adjust_stock', 'inventory'), ('record_stock_count', 'inventory'),
                 ('receive_purchase_order_item', 'purchasing'), ('update_order_status', 'orders')) x(name, perm)
      on p.proname = x.name
    where p.pronamespace = 'public'::regnamespace
  loop
    def := pg_get_functiondef(fn.oid);
    def := replace(def, 'if not public.is_staff() then raise exception ''FORBIDDEN''; end if;',
                        format('perform public.require_permission(%L);', fn.perm));
    execute def;
  end loop;
end $$;

-- Dashboard: operators without 'reports' see operational figures only.
create or replace function public.admin_dashboard_stats(p_days int default 30)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v jsonb;
  v_fin boolean := public.has_permission('reports');
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  perform public.release_expired_orders();
  select jsonb_build_object(
    'can_see_financials', v_fin,
    'revenue_pesewas', case when v_fin then coalesce((select sum(total_pesewas - delivery_pesewas) from orders
        where payment_status = 'paid' and paid_at > now() - make_interval(days => p_days)), 0) end,
    'orders_paid', (select count(*) from orders
        where payment_status = 'paid' and paid_at > now() - make_interval(days => p_days)),
    'gross_profit_pesewas', case when v_fin then coalesce((select sum(oi.line_total_pesewas - oi.unit_cost_pesewas * oi.quantity)
        from order_items oi join orders o on o.id = oi.order_id
        where o.payment_status = 'paid' and o.paid_at > now() - make_interval(days => p_days)), 0) end,
    'units_sold', coalesce((select sum(oi.quantity) from order_items oi join orders o on o.id = oi.order_id
        where o.payment_status = 'paid' and o.paid_at > now() - make_interval(days => p_days)), 0),
    'to_fulfil', (select count(*) from orders where status in ('paid', 'processing', 'packed')),
    'needs_attention', (select count(*) from orders where needs_attention
        and status not in ('cancelled', 'refunded', 'expired')),
    'low_stock', (select count(*) from variant_stock where is_active and is_low_stock and product_status = 'active'),
    'stock_units', coalesce((select sum(on_hand) from variant_stock), 0),
    'stock_value_pesewas', case when v_fin then coalesce((select sum(stock_value_pesewas) from variant_stock), 0) end,
    'daily', case when v_fin then coalesce((
      select jsonb_agg(jsonb_build_object('day', d::date, 'revenue_pesewas', coalesce(r.rev, 0), 'orders', coalesce(r.cnt, 0)) order by d)
      from generate_series((now() - make_interval(days => 13))::date, now()::date, '1 day') d
      left join (
        select paid_at::date as day, sum(total_pesewas - delivery_pesewas) as rev, count(*) as cnt
        from orders where payment_status = 'paid' group by 1
      ) r on r.day = d::date
    ), '[]'::jsonb) else '[]'::jsonb end,
    'top_products', coalesce((
      select jsonb_agg(t) from (
        select oi.product_name as name, sum(oi.quantity)::int as units
        from order_items oi join orders o on o.id = oi.order_id
        where o.payment_status = 'paid' and o.paid_at > now() - make_interval(days => p_days)
        group by oi.product_name order by units desc limit 5
      ) t
    ), '[]'::jsonb)
  ) into v;
  return v;
end $$;

-- -----------------------------------------------------------------------------
-- Activity log: who did what, when. Append-only.
-- -----------------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid references auth.users (id) on delete set null,
  actor_name  text,
  action      text not null,          -- insert | update | delete
  table_name  text not null,
  record_id   text,
  label       text,                   -- human-readable subject, e.g. product name or SKU
  changes     jsonb,                  -- {"field": {"from": x, "to": y}}
  created_at  timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);
create index audit_log_actor_idx on public.audit_log (actor_id, created_at desc);
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function public.prevent_mutation();
alter table public.audit_log enable row level security;
create policy "team reads activity" on public.audit_log for select using (public.has_permission('team'));

create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_old   jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new   jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row   jsonb := coalesce(v_new, v_old);
  v_diff  jsonb := '{}'::jsonb;
  v_key   text;
  v_actor uuid := coalesce(auth.uid(), nullif(v_row ->> 'created_by', '')::uuid);
  v_label text;
begin
  if tg_op = 'UPDATE' then
    for v_key in select jsonb_object_keys(v_new) loop
      if v_key not in ('updated_at', 'avg_cost_pesewas', 'balance_after')
         and (tg_table_name <> 'orders' or v_key in ('internal_note', 'needs_attention'))
         and (v_new -> v_key) is distinct from (v_old -> v_key) then
        v_diff := v_diff || jsonb_build_object(v_key, jsonb_build_object('from', v_old -> v_key, 'to', v_new -> v_key));
      end if;
    end loop;
    if v_diff = '{}'::jsonb then return null; end if;
  end if;

  -- Skip automatic system activity (checkout, payments, seeds) on high-volume tables.
  if v_actor is null and tg_table_name in ('stock_movements', 'order_events', 'orders', 'products', 'product_variants') then
    return null;
  end if;

  v_label := coalesce(v_row ->> 'order_number', v_row ->> 'name', v_row ->> 'sku', v_row ->> 'po_number', v_row ->> 'email',
                      v_row ->> 'note', v_row ->> 'url');
  if tg_table_name = 'stock_movements' then
    v_label := (select sku from product_variants where id = (v_row ->> 'variant_id')::uuid)
               || ': ' || (v_row ->> 'movement_type') || ' ' || (v_row ->> 'quantity')
               || coalesce(' — ' || (v_row ->> 'note'), '');
  elsif tg_table_name = 'order_events' then
    v_label := (select order_number from orders where id = (v_row ->> 'order_id')::uuid)
               || coalesce(' → ' || (v_row ->> 'status'), '') || coalesce(' — ' || (v_row ->> 'note'), '');
  elsif tg_table_name = 'purchase_order_items' then
    v_label := (select po_number from purchase_orders where id = (v_row ->> 'purchase_order_id')::uuid)
               || ' line ' || (select sku from product_variants where id = (v_row ->> 'variant_id')::uuid);
  end if;

  insert into public.audit_log (actor_id, actor_name, action, table_name, record_id, label, changes)
  values (
    v_actor,
    (select coalesce(nullif(full_name, ''), email) from profiles where id = v_actor),
    lower(tg_op), tg_table_name, coalesce(v_row ->> 'id', v_row ->> 'variant_id'), left(v_label, 200),
    case when tg_op = 'UPDATE' then v_diff end
  );
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['products', 'product_variants', 'product_media', 'categories', 'collections',
                           'suppliers', 'purchase_orders', 'purchase_order_items', 'delivery_zones', 'locations']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()', t || '_audit', t);
  end loop;
end $$;
create trigger profiles_audit after update of role, permissions, is_active on public.profiles
  for each row execute function public.audit_row();
create trigger stock_movements_audit after insert on public.stock_movements
  for each row execute function public.audit_row();
create trigger order_events_audit after insert on public.order_events
  for each row execute function public.audit_row();
create trigger orders_audit after update of internal_note, needs_attention on public.orders
  for each row execute function public.audit_row();
