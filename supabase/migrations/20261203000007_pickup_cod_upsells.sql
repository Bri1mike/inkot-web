-- =============================================================================
-- INKOT — Pickup, cash on delivery, upselling, store settings, collection images
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Store-wide settings (single row)
-- -----------------------------------------------------------------------------
create table public.store_settings (
  id                              boolean primary key default true check (id),
  free_delivery_threshold_pesewas int check (free_delivery_threshold_pesewas is null or free_delivery_threshold_pesewas >= 0),
  cod_enabled                     boolean not null default true,
  cod_max_pesewas                 int check (cod_max_pesewas is null or cod_max_pesewas >= 0),
  pickup_enabled                  boolean not null default true,
  updated_at                      timestamptz not null default now()
);
insert into public.store_settings (cod_max_pesewas) values (100000);  -- COD up to GH₵1,000 per order
create trigger store_settings_touch before update on public.store_settings
  for each row execute function public.touch_updated_at();
alter table public.store_settings enable row level security;
create policy "public reads store settings" on public.store_settings for select using (true);
create policy "settings updates store settings" on public.store_settings for update
  using (public.has_permission('settings')) with check (public.has_permission('settings'));

-- -----------------------------------------------------------------------------
-- Pickup points (customers collect their order)
-- -----------------------------------------------------------------------------
create table public.pickup_points (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  address     text not null,
  city        text not null,
  region      text not null default 'Greater Accra',
  phone       text,
  hours       text,
  notes       text,
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
alter table public.pickup_points enable row level security;
create policy "public pickup points" on public.pickup_points for select using (is_active or public.is_staff());
create policy "settings pickup points" on public.pickup_points for all
  using (public.has_permission('settings')) with check (public.has_permission('settings'));
insert into public.pickup_points (name, address, city, hours, notes)
values ('INKOT Pickup — Accra', 'Address to be confirmed', 'Accra', 'Mon–Sat, 9am–6pm',
        'Bring your order number. We will call you when your order is ready.');

-- -----------------------------------------------------------------------------
-- Collection images, colour-linked product media
-- -----------------------------------------------------------------------------
alter table public.collections add column image_url text;
alter table public.product_media add column color text;   -- shown when this colour is selected

-- -----------------------------------------------------------------------------
-- Upselling: hand-picked "complete the look" products
-- -----------------------------------------------------------------------------
create table public.product_relations (
  product_id  uuid not null references public.products (id) on delete cascade,
  related_id  uuid not null references public.products (id) on delete cascade,
  kind        text not null default 'cross_sell' check (kind in ('cross_sell', 'upsell')),
  sort_order  int not null default 0,
  primary key (product_id, related_id),
  check (product_id <> related_id)
);
alter table public.product_relations enable row level security;
create policy "public product relations" on public.product_relations for select using (
  public.is_staff() or exists (select 1 from public.products p where p.id = related_id and p.status = 'active'));
create policy "catalog product relations" on public.product_relations for all
  using (public.has_permission('catalog')) with check (public.has_permission('catalog'));

-- Ranked recommendations for a set of products (product page, bag, checkout).
-- Hand-picked links first, then "bought together" history, then same collection, then featured.
create or replace function public.recommend_products(p_product_ids uuid[], p_limit int default 4)
returns table (product_id uuid, score numeric)
language sql stable security definer set search_path = public as $$
  with input as (select unnest(p_product_ids) as id),
  cand as (
    select r.related_id as pid, 100 - least(r.sort_order, 9)::numeric * 5 as score
      from product_relations r where r.product_id in (select id from input)
    union all
    select v2.product_id, count(distinct oi1.order_id)::numeric * 3
      from order_items oi1
      join product_variants v1 on v1.id = oi1.variant_id
      join orders o on o.id = oi1.order_id and o.status not in ('cancelled', 'expired', 'refunded', 'pending_payment')
      join order_items oi2 on oi2.order_id = oi1.order_id and oi2.variant_id <> oi1.variant_id
      join product_variants v2 on v2.id = oi2.variant_id
     where v1.product_id in (select id from input)
     group by v2.product_id
    union all
    select p.id, 2 from products p
     where p.collection_id in (select collection_id from products where id in (select id from input) and collection_id is not null)
    union all
    select p.id, 1 from products p
     where p.category_id is distinct from null
       and p.category_id not in (select category_id from products where id in (select id from input) and category_id is not null)
    union all
    select p.id, 0.5 from products p where p.is_featured
  )
  select c.pid, sum(c.score)
    from cand c
    join products p on p.id = c.pid and p.status = 'active'
   where c.pid not in (select id from input)
     and exists (
       select 1 from product_variants v join stock_levels s on s.variant_id = v.id
        where v.product_id = c.pid and v.is_active and s.on_hand - s.reserved > 0)
   group by c.pid, p.published_at
   order by sum(c.score) desc, p.published_at desc nulls last
   limit greatest(least(p_limit, 12), 1);
$$;
grant execute on function public.recommend_products(uuid[], int) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Orders: delivery method, payment method
-- -----------------------------------------------------------------------------
alter table public.orders
  add column delivery_method text not null default 'delivery' check (delivery_method in ('delivery', 'pickup')),
  add column payment_method  text not null default 'paystack' check (payment_method in ('paystack', 'cod')),
  add column pickup_point_id uuid references public.pickup_points (id) on delete set null;
alter table public.orders alter column region drop not null;
alter table public.orders alter column city drop not null;
alter table public.orders alter column address_line drop not null;
create index orders_cod_unpaid_idx on public.orders (created_at desc)
  where payment_method = 'cod' and payment_status = 'unpaid';

create or replace function public.guard_order_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and (
       new.status is distinct from old.status
    or new.payment_status is distinct from old.payment_status
    or new.payment_method is distinct from old.payment_method
    or new.delivery_method is distinct from old.delivery_method
    or new.total_pesewas is distinct from old.total_pesewas
    or new.subtotal_pesewas is distinct from old.subtotal_pesewas
    or new.delivery_pesewas is distinct from old.delivery_pesewas
    or new.paystack_reference is distinct from old.paystack_reference
    or new.paid_at is distinct from old.paid_at) then
    raise exception 'Use update_order_status() to change order status or payment fields';
  end if;
  return new;
end $$;

-- place_order gains delivery method, pickup point and payment method.
drop function public.place_order(jsonb, jsonb, uuid, uuid, int);

create function public.place_order(
  p_items           jsonb,
  p_customer        jsonb,
  p_zone_id         uuid default null,
  p_customer_id     uuid default null,
  p_hold_minutes    int  default 30,
  p_delivery_method text default 'delivery',
  p_pickup_point_id uuid default null,
  p_payment_method  text default 'paystack'
)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_loc       uuid := public.default_location_id();
  v_settings  public.store_settings;
  v_order     public.orders;
  v_zone      public.delivery_zones;
  v_pickup    public.pickup_points;
  v_fee       int := 0;
  v_subtotal  int := 0;
  v_item      record;
  v_count     int;
begin
  perform public.release_expired_orders();
  select * into v_settings from public.store_settings limit 1;

  if v_loc is null then raise exception 'No default stock location configured'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'CART_EMPTY';
  end if;
  if jsonb_array_length(p_items) > 50 then raise exception 'CART_TOO_LARGE'; end if;
  if p_delivery_method not in ('delivery', 'pickup') then raise exception 'INVALID_DELIVERY_METHOD'; end if;
  if p_payment_method not in ('paystack', 'cod') then raise exception 'INVALID_PAYMENT_METHOD'; end if;
  if p_payment_method = 'cod' and not v_settings.cod_enabled then raise exception 'COD_UNAVAILABLE'; end if;

  if coalesce(trim(p_customer ->> 'email'), '') = ''
     or coalesce(trim(p_customer ->> 'phone'), '') = ''
     or coalesce(trim(p_customer ->> 'full_name'), '') = '' then
    raise exception 'MISSING_CUSTOMER_DETAILS';
  end if;

  if p_delivery_method = 'delivery' then
    select * into v_zone from public.delivery_zones where id = p_zone_id and is_active;
    if not found then raise exception 'INVALID_DELIVERY_ZONE'; end if;
    if coalesce(trim(p_customer ->> 'region'), '') = ''
       or coalesce(trim(p_customer ->> 'city'), '') = ''
       or coalesce(trim(p_customer ->> 'address_line'), '') = '' then
      raise exception 'MISSING_CUSTOMER_DETAILS';
    end if;
    v_fee := v_zone.fee_pesewas;
  else
    if not v_settings.pickup_enabled then raise exception 'PICKUP_UNAVAILABLE'; end if;
    select * into v_pickup from public.pickup_points where id = p_pickup_point_id and is_active;
    if not found then raise exception 'INVALID_PICKUP_POINT'; end if;
  end if;

  insert into public.orders (
    customer_id, email, phone, full_name, region, city, address_line, landmark, gps_address,
    delivery_method, delivery_zone_id, pickup_point_id, payment_method,
    subtotal_pesewas, delivery_pesewas, total_pesewas, customer_note, status, reserved_until
  ) values (
    p_customer_id,
    lower(trim(p_customer ->> 'email')),
    trim(p_customer ->> 'phone'),
    trim(p_customer ->> 'full_name'),
    case when p_delivery_method = 'delivery' then trim(p_customer ->> 'region') else v_pickup.region end,
    case when p_delivery_method = 'delivery' then trim(p_customer ->> 'city') else v_pickup.city end,
    case when p_delivery_method = 'delivery' then trim(p_customer ->> 'address_line') else null end,
    case when p_delivery_method = 'delivery' then nullif(trim(p_customer ->> 'landmark'), '') end,
    case when p_delivery_method = 'delivery' then nullif(upper(trim(p_customer ->> 'gps_address')), '') end,
    p_delivery_method, v_zone.id, v_pickup.id, p_payment_method,
    0, v_fee, 0,
    nullif(trim(p_customer ->> 'note'), ''),
    case when p_payment_method = 'cod' then 'confirmed'::public.order_status else 'pending_payment'::public.order_status end,
    case when p_payment_method = 'cod' then null else now() + make_interval(mins => greatest(p_hold_minutes, 5)) end
  ) returning * into v_order;

  for v_item in
    with req as (
      select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::int) as qty
      from jsonb_array_elements(p_items) e
      group by 1
    )
    select
      req.variant_id, req.qty,
      v.sku, v.color, v.size, v.avg_cost_pesewas,
      coalesce(v.price_pesewas, p.price_pesewas) as unit_price,
      p.name as product_name,
      coalesce(
        (select m.url from public.product_media m
          where m.product_id = p.id and m.kind = 'image' and m.color = v.color
          order by m.sort_order limit 1),
        (select m.url from public.product_media m
          where m.product_id = p.id and m.kind = 'image'
          order by m.sort_order limit 1)) as image_url,
      v.is_active and p.status = 'active' as sellable
    from req
    left join public.product_variants v on v.id = req.variant_id
    left join public.products p on p.id = v.product_id
    order by req.variant_id
  loop
    if v_item.sku is null or not v_item.sellable then
      raise exception 'ITEM_UNAVAILABLE:%', v_item.variant_id;
    end if;
    if v_item.qty is null or v_item.qty < 1 or v_item.qty > 20 then
      raise exception 'INVALID_QUANTITY:%', v_item.variant_id;
    end if;

    insert into public.stock_levels (variant_id, location_id)
    values (v_item.variant_id, v_loc) on conflict do nothing;

    update public.stock_levels
       set reserved = reserved + v_item.qty, updated_at = now()
     where variant_id = v_item.variant_id and location_id = v_loc
       and on_hand - reserved >= v_item.qty;
    get diagnostics v_count = row_count;
    if v_count = 0 then raise exception 'OUT_OF_STOCK:%', v_item.variant_id; end if;

    insert into public.order_items (
      order_id, variant_id, product_name, variant_label, sku, image_url,
      unit_price_pesewas, unit_cost_pesewas, quantity, line_total_pesewas
    ) values (
      v_order.id, v_item.variant_id, v_item.product_name,
      public.variant_label(v_item.color, v_item.size), v_item.sku, v_item.image_url,
      v_item.unit_price, v_item.avg_cost_pesewas, v_item.qty, v_item.unit_price * v_item.qty
    );
    v_subtotal := v_subtotal + v_item.unit_price * v_item.qty;
  end loop;

  -- Free delivery once the basket reaches the threshold (home delivery only).
  if p_delivery_method = 'delivery' and v_settings.free_delivery_threshold_pesewas is not null
     and v_subtotal >= v_settings.free_delivery_threshold_pesewas then
    v_fee := 0;
  end if;

  if p_payment_method = 'cod' and v_settings.cod_max_pesewas is not null
     and v_subtotal + v_fee > v_settings.cod_max_pesewas then
    raise exception 'COD_LIMIT:%', v_settings.cod_max_pesewas;
  end if;

  update public.orders
     set subtotal_pesewas = v_subtotal, delivery_pesewas = v_fee, total_pesewas = v_subtotal + v_fee
   where id = v_order.id
  returning * into v_order;

  if p_payment_method = 'cod' then
    -- Commit the stock now: the order will be packed without waiting for payment.
    for v_item in select variant_id, quantity, unit_cost_pesewas from public.order_items
                   where order_id = v_order.id order by variant_id loop
      update public.stock_levels set reserved = greatest(reserved - v_item.quantity, 0)
       where variant_id = v_item.variant_id and location_id = v_loc;
      insert into public.stock_movements (variant_id, location_id, movement_type, quantity,
                                          unit_cost_pesewas, reference_type, reference_id, note)
      values (v_item.variant_id, v_loc, 'sale', -v_item.quantity, v_item.unit_cost_pesewas,
              'order', v_order.id, v_order.order_number || ' (cash on delivery)');
    end loop;
    insert into public.order_events (order_id, status, note)
    values (v_order.id, 'confirmed', case when p_delivery_method = 'pickup'
      then 'Order confirmed. Pay when you collect it.'
      else 'Order confirmed. Pay when it is delivered.' end);
  else
    insert into public.order_events (order_id, status, note)
    values (v_order.id, 'pending_payment', 'Order placed. Awaiting payment.');
  end if;

  return v_order;
end $$;

revoke all on function public.place_order(jsonb, jsonb, uuid, uuid, int, text, uuid, text) from public, anon, authenticated;
grant execute on function public.place_order(jsonb, jsonb, uuid, uuid, int, text, uuid, text) to service_role;

-- Record cash / MoMo collected on delivery or at pickup.
create or replace function public.record_cod_payment(
  p_order_id uuid,
  p_channel  text default 'cash',
  p_note     text default null
)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders;
begin
  perform public.require_permission('orders');
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.payment_method <> 'cod' then raise exception 'This order was paid online'; end if;
  if v_order.payment_status = 'paid' then return v_order; end if;
  if v_order.status in ('cancelled', 'expired', 'refunded') then raise exception 'Order is %', v_order.status; end if;
  if p_channel not in ('cash', 'mobile_money', 'card') then raise exception 'Invalid payment channel'; end if;

  insert into public.payments (order_id, provider, reference, amount_pesewas, status, channel, verified_at, raw)
  values (v_order.id, 'cod', 'COD-' || v_order.order_number, v_order.total_pesewas, 'success', p_channel, now(),
          jsonb_build_object('recorded_by', auth.uid(), 'note', p_note));

  update public.orders set payment_status = 'paid', paid_at = now(), payment_channel = p_channel
   where id = v_order.id returning * into v_order;

  insert into public.order_events (order_id, note, is_public, created_by)
  values (v_order.id, 'Payment received' || coalesce(' — ' || nullif(trim(p_note), ''), '') || '. Thank you!', true, auth.uid());
  return v_order;
end $$;
revoke all on function public.record_cod_payment(uuid, text, text) from public, anon;
grant execute on function public.record_cod_payment(uuid, text, text) to authenticated;

-- Fulfilment rules updated: COD orders can be packed and shipped before payment.
create or replace function public.update_order_status(
  p_order_id      uuid,
  p_status        public.order_status,
  p_note          text default null,
  p_courier       text default null,
  p_tracking_code text default null,
  p_restock       boolean default true
)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders;
  v_loc   uuid := public.default_location_id();
  v_item  record;
  v_default_note text;
begin
  perform public.require_permission('orders');
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.status = p_status then return v_order; end if;

  if v_order.status in ('cancelled', 'expired', 'refunded') then
    raise exception 'Order is already %', v_order.status;
  end if;
  if p_status in ('processing', 'packed', 'shipped', 'delivered')
     and v_order.payment_status <> 'paid' and v_order.payment_method <> 'cod' then
    raise exception 'Order has not been paid';
  end if;
  if p_status in ('pending_payment', 'paid', 'expired', 'confirmed') then
    raise exception 'That status is set automatically by the system';
  end if;
  if p_status = 'refunded' and v_order.payment_status <> 'paid' then
    raise exception 'Nothing to refund: no payment has been received. Cancel the order instead.';
  end if;

  if p_status in ('cancelled', 'refunded') then
    if v_order.status = 'pending_payment' then
      update public.stock_levels s set reserved = greatest(s.reserved - oi.quantity, 0)
        from public.order_items oi
       where oi.order_id = v_order.id and s.variant_id = oi.variant_id and s.location_id = v_loc;
    elsif p_restock and exists (select 1 from public.stock_movements
                                 where reference_type = 'order' and reference_id = v_order.id
                                   and movement_type = 'sale') then
      for v_item in select variant_id, quantity, unit_cost_pesewas from public.order_items where order_id = v_order.id loop
        insert into public.stock_movements (variant_id, location_id, movement_type, quantity,
                                            unit_cost_pesewas, reference_type, reference_id, note, created_by)
        values (v_item.variant_id, v_loc, 'return', v_item.quantity, v_item.unit_cost_pesewas,
                'order', v_order.id, v_order.order_number || ' ' || p_status::text, auth.uid());
      end loop;
    end if;
  end if;

  update public.orders
     set status = p_status,
         payment_status = case when p_status = 'refunded' then 'refunded'::public.payment_status else payment_status end,
         courier = coalesce(p_courier, courier),
         tracking_code = coalesce(p_tracking_code, tracking_code),
         reserved_until = null
   where id = v_order.id
  returning * into v_order;

  v_default_note := case p_status
    when 'processing' then 'We are preparing your order.'
    when 'packed'     then case when v_order.delivery_method = 'pickup'
                              then 'Your order is ready for collection.'
                              else 'Your order is packed and ready for dispatch.' end
    when 'shipped'    then 'Your order is on its way.'
    when 'delivered'  then case when v_order.delivery_method = 'pickup'
                              then 'Collected. Enjoy your INKOT pieces!'
                              else 'Delivered. Enjoy your INKOT pieces!' end
    when 'cancelled'  then 'Order cancelled.'
    when 'refunded'   then 'Payment refunded.'
    else null end;

  insert into public.order_events (order_id, status, note, created_by)
  values (v_order.id, p_status, coalesce(nullif(trim(p_note), ''), v_default_note), auth.uid());

  return v_order;
end $$;

-- Dashboard: confirmed COD orders count as "to fulfil"; unpaid COD shown separately.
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
    'to_fulfil', (select count(*) from orders where status in ('paid', 'confirmed', 'processing', 'packed')),
    'cod_outstanding', (select count(*) from orders where payment_method = 'cod' and payment_status = 'unpaid'
        and status not in ('cancelled', 'refunded', 'expired')),
    'cod_outstanding_pesewas', case when v_fin then coalesce((select sum(total_pesewas) from orders
        where payment_method = 'cod' and payment_status = 'unpaid'
          and status not in ('cancelled', 'refunded', 'expired')), 0) end,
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
        where o.status not in ('cancelled', 'expired', 'refunded', 'pending_payment')
          and o.created_at > now() - make_interval(days => p_days)
        group by oi.product_name order by units desc limit 5
      ) t
    ), '[]'::jsonb)
  ) into v;
  return v;
end $$;

-- Activity log for the new tables
create trigger pickup_points_audit after insert or update or delete on public.pickup_points
  for each row execute function public.audit_row();
create trigger store_settings_audit after update on public.store_settings
  for each row execute function public.audit_row();
create trigger product_relations_audit after insert or delete on public.product_relations
  for each row execute function public.audit_row();
