-- =============================================================================
-- INKOT — business logic that must never be bypassed by the website code.
-- Prices, totals, reservations and stock changes are computed HERE, in the
-- database, inside transactions with row locks.
-- =============================================================================

create or replace function public.default_location_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.locations where is_default limit 1;
$$;

create or replace function public.variant_label(p_color text, p_size text)
returns text language sql immutable as $$
  select nullif(concat_ws(' / ', nullif(p_color, ''), nullif(p_size, '')), '');
$$;

-- -----------------------------------------------------------------------------
-- Stock views (security_invoker so RLS of the caller applies)
-- -----------------------------------------------------------------------------
create or replace view public.variant_stock
with (security_invoker = true) as
select
  v.id                                   as variant_id,
  v.sku,
  v.color,
  v.size,
  v.product_id,
  p.name                                 as product_name,
  p.status                               as product_status,
  p.stock_class,
  coalesce(v.price_pesewas, p.price_pesewas) as price_pesewas,
  v.avg_cost_pesewas,
  v.reorder_point,
  v.reorder_qty,
  v.is_active,
  coalesce(sum(s.on_hand), 0)::int                    as on_hand,
  coalesce(sum(s.reserved), 0)::int                   as reserved,
  coalesce(sum(s.on_hand - s.reserved), 0)::int       as available,
  (coalesce(sum(s.on_hand), 0) * v.avg_cost_pesewas)::bigint as stock_value_pesewas,
  (coalesce(sum(s.on_hand - s.reserved), 0) <= v.reorder_point) as is_low_stock,
  max(s.bin_location)                                 as bin_location
from public.product_variants v
join public.products p on p.id = v.product_id
left join public.stock_levels s on s.variant_id = v.id
group by v.id, p.id;

-- Public storefront availability without exposing costs or exact warehouse data.
create or replace function public.product_availability(p_product_id uuid)
returns table (variant_id uuid, available int)
language sql stable security definer set search_path = public as $$
  select v.id, greatest(coalesce(sum(s.on_hand - s.reserved), 0), 0)::int
  from public.product_variants v
  join public.products p on p.id = v.product_id and p.status = 'active'
  left join public.stock_levels s on s.variant_id = v.id
  where v.product_id = p_product_id and v.is_active
  group by v.id;
$$;

create or replace function public.catalog_availability()
returns table (product_id uuid, available int)
language sql stable security definer set search_path = public as $$
  select v.product_id, greatest(coalesce(sum(s.on_hand - s.reserved), 0), 0)::int
  from public.product_variants v
  join public.products p on p.id = v.product_id and p.status = 'active'
  left join public.stock_levels s on s.variant_id = v.id
  where v.is_active
  group by v.product_id;
$$;

-- -----------------------------------------------------------------------------
-- Release reservations of unpaid orders whose hold has expired.
-- Called before each new order and on the admin dashboard; can also be
-- scheduled with pg_cron (see README).
-- -----------------------------------------------------------------------------
create or replace function public.release_expired_orders()
returns int language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select id from public.orders
    where status = 'pending_payment' and reserved_until < now()
    for update skip locked
  loop
    update public.stock_levels s
       set reserved = greatest(s.reserved - oi.quantity, 0), updated_at = now()
      from public.order_items oi
     where oi.order_id = r.id
       and s.variant_id = oi.variant_id
       and s.location_id = public.default_location_id();

    update public.orders set status = 'expired', reserved_until = null where id = r.id;
    insert into public.order_events (order_id, status, note, is_public)
    values (r.id, 'expired', 'Payment not received in time. Items released back to stock.', true);
    n := n + 1;
  end loop;
  return n;
end $$;

-- -----------------------------------------------------------------------------
-- place_order: validates items, prices them from the DB, reserves stock.
-- p_items:    [{"variant_id": "...", "quantity": 2}, ...]
-- p_customer: {"email","phone","full_name","region","city","address_line",
--              "landmark","gps_address","note"}
-- Only callable with the service role (from the server checkout route).
-- -----------------------------------------------------------------------------
create or replace function public.place_order(
  p_items          jsonb,
  p_customer       jsonb,
  p_zone_id        uuid,
  p_customer_id    uuid default null,
  p_hold_minutes   int  default 30
)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_loc       uuid := public.default_location_id();
  v_order     public.orders;
  v_zone      public.delivery_zones;
  v_subtotal  int := 0;
  v_item      record;
  v_count     int;
begin
  perform public.release_expired_orders();

  if v_loc is null then
    raise exception 'No default stock location configured';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'CART_EMPTY';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'CART_TOO_LARGE';
  end if;

  select * into v_zone from public.delivery_zones where id = p_zone_id and is_active;
  if not found then
    raise exception 'INVALID_DELIVERY_ZONE';
  end if;

    if coalesce(trim(p_customer ->> 'email'), '') = ''
       or coalesce(trim(p_customer ->> 'phone'), '') = ''
       or coalesce(trim(p_customer ->> 'full_name'), '') = ''
       or coalesce(trim(p_customer ->> 'region'), '') = ''
       or coalesce(trim(p_customer ->> 'city'), '') = ''
       or coalesce(trim(p_customer ->> 'address_line'), '') = '' then
      raise exception 'MISSING_CUSTOMER_DETAILS';
    end if;

  insert into public.orders (
    customer_id, email, phone, full_name, region, city, address_line, landmark,
    gps_address, delivery_zone_id, subtotal_pesewas, delivery_pesewas, total_pesewas,
    customer_note, reserved_until
  ) values (
    p_customer_id,
    lower(trim(p_customer ->> 'email')),
    trim(p_customer ->> 'phone'),
    trim(p_customer ->> 'full_name'),
    trim(p_customer ->> 'region'),
    trim(p_customer ->> 'city'),
    trim(p_customer ->> 'address_line'),
    nullif(trim(p_customer ->> 'landmark'), ''),
    nullif(upper(trim(p_customer ->> 'gps_address')), ''),
    v_zone.id, 0, v_zone.fee_pesewas, 0,
    nullif(trim(p_customer ->> 'note'), ''),
    now() + make_interval(mins => greatest(p_hold_minutes, 5))
  ) returning * into v_order;

  -- Merge duplicate lines, lock stock rows in a stable order to avoid deadlocks.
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
      (select m.url from public.product_media m
        where m.product_id = p.id and m.kind = 'image'
        order by m.sort_order limit 1) as image_url,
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
    if v_count = 0 then
      raise exception 'OUT_OF_STOCK:%', v_item.variant_id;
    end if;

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

  update public.orders
     set subtotal_pesewas = v_subtotal,
         total_pesewas    = v_subtotal + v_zone.fee_pesewas
   where id = v_order.id
  returning * into v_order;

  insert into public.order_events (order_id, status, note)
  values (v_order.id, 'pending_payment', 'Order placed. Awaiting payment.');

  return v_order;
end $$;

-- -----------------------------------------------------------------------------
-- confirm_order_payment: called after Paystack verification (callback or
-- webhook). Idempotent — safe to call many times for the same reference.
-- -----------------------------------------------------------------------------
create or replace function public.confirm_order_payment(
  p_reference      text,
  p_amount_pesewas int,
  p_channel        text,
  p_raw            jsonb default null
)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders;
  v_loc   uuid := public.default_location_id();
  v_item  record;
  v_count int;
  v_short boolean := false;
begin
  select * into v_order from public.orders where paystack_reference = p_reference for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;

  insert into public.payments (order_id, reference, amount_pesewas, status, channel, raw, verified_at)
  values (v_order.id, p_reference, p_amount_pesewas, 'success', p_channel, p_raw, now())
  on conflict (reference) do update
    set status = 'success', channel = excluded.channel,
        raw = coalesce(excluded.raw, public.payments.raw),
        verified_at = coalesce(public.payments.verified_at, now());

  if v_order.payment_status = 'paid' then
    return v_order;                                    -- already processed
  end if;

  if p_amount_pesewas < v_order.total_pesewas then
    update public.orders set needs_attention = true,
      internal_note = concat_ws(E'\n', internal_note,
        format('Underpayment: received %s, expected %s pesewas', p_amount_pesewas, v_order.total_pesewas))
    where id = v_order.id returning * into v_order;
    insert into public.order_events (order_id, note, is_public)
    values (v_order.id, 'Payment amount did not match order total. Needs review.', false);
    return v_order;
  end if;

  for v_item in
    select variant_id, quantity, unit_cost_pesewas from public.order_items
    where order_id = v_order.id order by variant_id
  loop
    if v_order.status = 'pending_payment' then
      -- Reservation still held: convert it into a sale.
      update public.stock_levels set reserved = greatest(reserved - v_item.quantity, 0)
       where variant_id = v_item.variant_id and location_id = v_loc;
      insert into public.stock_movements (variant_id, location_id, movement_type, quantity,
                                          unit_cost_pesewas, reference_type, reference_id, note)
      values (v_item.variant_id, v_loc, 'sale', -v_item.quantity, v_item.unit_cost_pesewas,
              'order', v_order.id, v_order.order_number);
    else
      -- Hold expired before payment arrived: take stock only if still free.
      select count(*) into v_count from public.stock_levels
       where variant_id = v_item.variant_id and location_id = v_loc
         and on_hand - reserved >= v_item.quantity;
      if v_count > 0 then
        insert into public.stock_movements (variant_id, location_id, movement_type, quantity,
                                            unit_cost_pesewas, reference_type, reference_id, note)
        values (v_item.variant_id, v_loc, 'sale', -v_item.quantity, v_item.unit_cost_pesewas,
                'order', v_order.id, v_order.order_number || ' (late payment)');
      else
        v_short := true;
      end if;
    end if;
  end loop;

  update public.orders
     set status = 'paid', payment_status = 'paid', paid_at = now(),
         payment_channel = p_channel, reserved_until = null,
         needs_attention = needs_attention or v_short,
         internal_note = case when v_short
           then concat_ws(E'\n', internal_note, 'Paid after hold expired and some items are no longer in stock. Contact customer: backorder or refund.')
           else internal_note end
   where id = v_order.id
  returning * into v_order;

  insert into public.order_events (order_id, status, note)
  values (v_order.id, 'paid', 'Payment received. Thank you!');

  return v_order;
end $$;

-- -----------------------------------------------------------------------------
-- Staff operations (checked with is_staff(); callable from the admin UI)
-- -----------------------------------------------------------------------------
create or replace function public.adjust_stock(
  p_variant_id  uuid,
  p_quantity    int,
  p_type        public.stock_movement_type,
  p_note        text,
  p_location_id uuid default null,
  p_unit_cost   int default null
)
returns public.stock_movements
language plpgsql security definer set search_path = public as $$
declare
  v_loc uuid := coalesce(p_location_id, public.default_location_id());
  v_mov public.stock_movements;
  v_level public.stock_levels;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  if p_type in ('sale') then raise exception 'Sales are recorded by orders only'; end if;
  if p_quantity = 0 then raise exception 'Quantity cannot be zero'; end if;
  if p_type in ('damage', 'transfer_out', 'production_use') and p_quantity > 0 then
    p_quantity := -p_quantity;
  end if;
  if p_type in ('receipt', 'return', 'transfer_in') and p_quantity < 0 then
    raise exception '% must be a positive quantity', p_type;
  end if;
  if coalesce(trim(p_note), '') = '' and p_type in ('adjustment', 'damage', 'count_correction') then
    raise exception 'A reason is required for this movement';
  end if;

  select * into v_level from public.stock_levels
   where variant_id = p_variant_id and location_id = v_loc for update;
  if found and v_level.on_hand + p_quantity < v_level.reserved then
    raise exception 'Cannot reduce below reserved quantity (% reserved for unpaid orders)', v_level.reserved;
  end if;

  insert into public.stock_movements (variant_id, location_id, movement_type, quantity,
                                      unit_cost_pesewas, note, created_by, reference_type)
  values (p_variant_id, v_loc, p_type, p_quantity, p_unit_cost, p_note, auth.uid(), 'manual')
  returning * into v_mov;
  return v_mov;
end $$;

-- Stock-take: set the counted quantity, the system records the difference.
create or replace function public.record_stock_count(
  p_variant_id  uuid,
  p_counted     int,
  p_note        text default 'Stock count',
  p_location_id uuid default null
)
returns int
language plpgsql security definer set search_path = public as $$
declare
  v_loc  uuid := coalesce(p_location_id, public.default_location_id());
  v_cur  int;
  v_diff int;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  if p_counted < 0 then raise exception 'Count cannot be negative'; end if;
  select on_hand into v_cur from public.stock_levels
   where variant_id = p_variant_id and location_id = v_loc for update;
  v_diff := p_counted - coalesce(v_cur, 0);
  if v_diff <> 0 then
    insert into public.stock_movements (variant_id, location_id, movement_type, quantity,
                                        note, created_by, reference_type)
    values (p_variant_id, v_loc, 'count_correction', v_diff, p_note, auth.uid(), 'stock_take');
  end if;
  return v_diff;
end $$;

-- Receive goods against a purchase order line, with landed-cost allocation:
-- shipping + duties + other costs are spread across lines by value share.
create or replace function public.receive_purchase_order_item(
  p_item_id     uuid,
  p_quantity    int,
  p_location_id uuid default null
)
returns int   -- landed unit cost in pesewas
language plpgsql security definer set search_path = public as $$
declare
  v_loc         uuid := coalesce(p_location_id, public.default_location_id());
  v_item        public.purchase_order_items;
  v_po          public.purchase_orders;
  v_po_value    numeric;
  v_line_value  numeric;
  v_extras      numeric;
  v_landed      int;
  v_open        int;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  if p_quantity <= 0 then raise exception 'Quantity must be positive'; end if;

  select * into v_item from public.purchase_order_items where id = p_item_id for update;
  if not found then raise exception 'PO line not found'; end if;
  select * into v_po from public.purchase_orders where id = v_item.purchase_order_id for update;
  if v_po.status in ('draft', 'cancelled', 'received') then
    raise exception 'Purchase order % is %', v_po.po_number, v_po.status;
  end if;
  if v_item.qty_received + p_quantity > v_item.qty_ordered then
    raise exception 'Receiving % would exceed ordered quantity (% of % already received)',
      p_quantity, v_item.qty_received, v_item.qty_ordered;
  end if;

  select coalesce(sum(qty_ordered * unit_cost_foreign), 0) into v_po_value
    from public.purchase_order_items where purchase_order_id = v_po.id;
  v_line_value := v_item.qty_ordered * v_item.unit_cost_foreign;
  v_extras := v_po.shipping_pesewas + v_po.duties_pesewas + v_po.other_costs_pesewas;

  v_landed := round(
      v_item.unit_cost_foreign * v_po.exchange_rate * 100
    + case when v_po_value > 0
        then (v_extras * (v_line_value / v_po_value)) / v_item.qty_ordered
        else v_extras / greatest((select sum(qty_ordered) from public.purchase_order_items
                                  where purchase_order_id = v_po.id), 1)
      end
  )::int;

  insert into public.stock_movements (variant_id, location_id, movement_type, quantity,
                                      unit_cost_pesewas, reference_type, reference_id, note, created_by)
  values (v_item.variant_id, v_loc, 'receipt', p_quantity, v_landed,
          'purchase_order', v_po.id, v_po.po_number, auth.uid());

  update public.purchase_order_items set qty_received = qty_received + p_quantity where id = v_item.id;

  select coalesce(sum(qty_ordered - qty_received), 0) into v_open
    from public.purchase_order_items where purchase_order_id = v_po.id;
  update public.purchase_orders
     set status = case when v_open = 0 then 'received'::public.po_status else 'partially_received'::public.po_status end,
         received_at = case when v_open = 0 then now() else received_at end
   where id = v_po.id;

  return v_landed;
end $$;

-- Move an order through fulfilment. Cancelling restores stock.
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
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.status = p_status then return v_order; end if;

  if v_order.status in ('cancelled', 'expired', 'refunded') then
    raise exception 'Order is already %', v_order.status;
  end if;
  if p_status in ('processing', 'packed', 'shipped', 'delivered') and v_order.payment_status <> 'paid' then
    raise exception 'Order has not been paid';
  end if;
  if p_status in ('pending_payment', 'paid', 'expired') then
    raise exception 'That status is set automatically by the payment system';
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
    when 'packed'     then 'Your order is packed and ready for dispatch.'
    when 'shipped'    then 'Your order is on its way.'
    when 'delivered'  then 'Delivered. Enjoy your INKOT pieces!'
    when 'cancelled'  then 'Order cancelled.'
    when 'refunded'   then 'Payment refunded.'
    else null end;

  insert into public.order_events (order_id, status, note, created_by)
  values (v_order.id, p_status, coalesce(nullif(trim(p_note), ''), v_default_note), auth.uid());

  return v_order;
end $$;

-- Dashboard figures in one round trip.
create or replace function public.admin_dashboard_stats(p_days int default 30)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v jsonb;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  perform public.release_expired_orders();
  select jsonb_build_object(
    'revenue_pesewas', coalesce((select sum(total_pesewas - delivery_pesewas) from orders
        where payment_status = 'paid' and paid_at > now() - make_interval(days => p_days)), 0),
    'orders_paid', (select count(*) from orders
        where payment_status = 'paid' and paid_at > now() - make_interval(days => p_days)),
    'gross_profit_pesewas', coalesce((select sum(oi.line_total_pesewas - oi.unit_cost_pesewas * oi.quantity)
        from order_items oi join orders o on o.id = oi.order_id
        where o.payment_status = 'paid' and o.paid_at > now() - make_interval(days => p_days)), 0),
    'units_sold', coalesce((select sum(oi.quantity) from order_items oi join orders o on o.id = oi.order_id
        where o.payment_status = 'paid' and o.paid_at > now() - make_interval(days => p_days)), 0),
    'to_fulfil', (select count(*) from orders where status in ('paid', 'processing', 'packed')),
    'needs_attention', (select count(*) from orders where needs_attention
        and status not in ('cancelled', 'refunded', 'expired')),
    'low_stock', (select count(*) from variant_stock where is_active and is_low_stock and product_status = 'active'),
    'stock_units', coalesce((select sum(on_hand) from variant_stock), 0),
    'stock_value_pesewas', coalesce((select sum(stock_value_pesewas) from variant_stock), 0),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', d::date, 'revenue_pesewas', coalesce(r.rev, 0), 'orders', coalesce(r.cnt, 0)) order by d)
      from generate_series((now() - make_interval(days => 13))::date, now()::date, '1 day') d
      left join (
        select paid_at::date as day, sum(total_pesewas - delivery_pesewas) as rev, count(*) as cnt
        from orders where payment_status = 'paid' group by 1
      ) r on r.day = d::date
    ), '[]'::jsonb),
    'top_products', coalesce((
      select jsonb_agg(t) from (
        select oi.product_name as name, sum(oi.quantity)::int as units, sum(oi.line_total_pesewas)::bigint as revenue_pesewas
        from order_items oi join orders o on o.id = oi.order_id
        where o.payment_status = 'paid' and o.paid_at > now() - make_interval(days => p_days)
        group by oi.product_name order by units desc limit 5
      ) t
    ), '[]'::jsonb)
  ) into v;
  return v;
end $$;

-- -----------------------------------------------------------------------------
-- Function privileges: checkout/payment functions are server-only.
-- -----------------------------------------------------------------------------
revoke all on function public.place_order(jsonb, jsonb, uuid, uuid, int) from public, anon, authenticated;
revoke all on function public.confirm_order_payment(text, int, text, jsonb) from public, anon, authenticated;
revoke all on function public.release_expired_orders() from public, anon, authenticated;
grant execute on function public.place_order(jsonb, jsonb, uuid, uuid, int) to service_role;
grant execute on function public.confirm_order_payment(text, int, text, jsonb) to service_role;
grant execute on function public.release_expired_orders() to service_role;

revoke all on function public.adjust_stock(uuid, int, public.stock_movement_type, text, uuid, int) from public, anon;
revoke all on function public.record_stock_count(uuid, int, text, uuid) from public, anon;
revoke all on function public.receive_purchase_order_item(uuid, int, uuid) from public, anon;
revoke all on function public.update_order_status(uuid, public.order_status, text, text, text, boolean) from public, anon;
revoke all on function public.admin_dashboard_stats(int) from public, anon;
grant execute on function public.adjust_stock(uuid, int, public.stock_movement_type, text, uuid, int) to authenticated;
grant execute on function public.record_stock_count(uuid, int, text, uuid) to authenticated;
grant execute on function public.receive_purchase_order_item(uuid, int, uuid) to authenticated;
grant execute on function public.update_order_status(uuid, public.order_status, text, text, text, boolean) to authenticated;
grant execute on function public.admin_dashboard_stats(int) to authenticated;

grant execute on function public.product_availability(uuid) to anon, authenticated;
grant execute on function public.catalog_availability() to anon, authenticated;
