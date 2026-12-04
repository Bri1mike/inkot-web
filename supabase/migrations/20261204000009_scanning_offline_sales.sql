-- =============================================================================
-- INKOT — Phone scanning, offline sales and scan-verified fulfilment
--   * Offline orders (shop, WhatsApp, phone, Instagram…) draw from the same stock
--   * Items are identified by barcode or SKU; parcels by order number (QR)
--   * Packing is verified item by item; dispatch, delivery, returns by scan
-- =============================================================================

-- Two new permissions: record offline sales, and use the fulfilment scanner.
alter table public.profiles drop constraint profiles_permissions_valid;
alter table public.profiles add constraint profiles_permissions_valid check (
  permissions <@ array['orders','catalog','inventory','purchasing','reports','settings','team','design','sales','scanner']::text[]
);

-- Orders: where the sale came from, who recorded it, and scan-verified packing.
alter table public.orders
  add column channel text not null default 'online'
    check (channel in ('online', 'in_store', 'whatsapp', 'phone', 'instagram', 'tiktok', 'other')),
  add column created_by uuid references auth.users (id) on delete set null,
  add column packed_verified_at timestamptz,
  add column packed_by uuid references auth.users (id) on delete set null;
alter table public.orders alter column email drop not null;
alter table public.orders alter column phone drop not null;
alter table public.orders drop constraint orders_delivery_method_check;
alter table public.orders add constraint orders_delivery_method_check
  check (delivery_method in ('delivery', 'pickup', 'in_store'));
alter table public.orders drop constraint orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method in ('paystack', 'cod', 'offline'));
create index orders_channel_idx on public.orders (channel, created_at desc);

alter table public.order_items
  add column packed_qty   int not null default 0 check (packed_qty >= 0),
  add column returned_qty int not null default 0 check (returned_qty >= 0);
alter table public.order_items add constraint order_items_packed_le_qty check (packed_qty <= quantity);
alter table public.order_items add constraint order_items_returned_le_qty check (returned_qty <= quantity);

create index product_variants_sku_upper_idx on public.product_variants (upper(sku));

-- Staff may edit notes on orders directly, never the fields below.
create or replace function public.guard_order_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and (
       new.status is distinct from old.status
    or new.payment_status is distinct from old.payment_status
    or new.payment_method is distinct from old.payment_method
    or new.delivery_method is distinct from old.delivery_method
    or new.channel is distinct from old.channel
    or new.total_pesewas is distinct from old.total_pesewas
    or new.subtotal_pesewas is distinct from old.subtotal_pesewas
    or new.delivery_pesewas is distinct from old.delivery_pesewas
    or new.discount_pesewas is distinct from old.discount_pesewas
    or new.paystack_reference is distinct from old.paystack_reference
    or new.packed_verified_at is distinct from old.packed_verified_at
    or new.paid_at is distinct from old.paid_at) then
    raise exception 'Use the order functions to change status, payment or fulfilment fields';
  end if;
  return new;
end $$;

create or replace function public.require_any_permission(p text[])
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from unnest(p) x where public.has_permission(x)) then
    raise exception 'FORBIDDEN: you need one of these permissions: %', array_to_string(p, ', ');
  end if;
end $$;
revoke all on function public.require_any_permission(text[]) from public, anon;
grant execute on function public.require_any_permission(text[]) to authenticated;

-- -----------------------------------------------------------------------------
-- Identify whatever was scanned: a product (barcode or SKU) or a parcel (order no.)
-- -----------------------------------------------------------------------------
create or replace function public.find_by_code(p_code text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_code  text := upper(trim(coalesce(p_code, '')));
  v_res   jsonb;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  if v_code = '' then return jsonb_build_object('type', 'unknown'); end if;
  -- QR codes may carry a tracking link; keep only the order number.
  v_code := coalesce(substring(v_code from '(INK-[0-9]{4,})(?:[^0-9-].*)?$'), v_code);

  select jsonb_build_object('type', 'order', 'order_id', o.id, 'order_number', o.order_number,
           'status', o.status, 'payment_status', o.payment_status, 'payment_method', o.payment_method,
           'delivery_method', o.delivery_method, 'channel', o.channel, 'full_name', o.full_name,
           'phone', o.phone, 'total_pesewas', o.total_pesewas)
    into v_res
    from public.orders o where o.order_number = v_code;
  if v_res is not null then return v_res; end if;

  select jsonb_build_object('type', 'variant', 'variant_id', v.id, 'sku', v.sku, 'barcode', v.barcode,
           'color', v.color, 'size', v.size, 'product_id', p.id, 'product_name', p.name, 'product_slug', p.slug,
           'product_status', p.status, 'is_active', v.is_active,
           'price_pesewas', coalesce(v.price_pesewas, p.price_pesewas),
           'on_hand', coalesce(vs.on_hand, 0), 'available', coalesce(vs.available, 0),
           'bin_location', vs.bin_location,
           'image_url', coalesce(
             (select m.url from public.product_media m where m.product_id = p.id and m.kind = 'image' and m.color = v.color order by m.sort_order limit 1),
             (select m.url from public.product_media m where m.product_id = p.id and m.kind = 'image' order by m.sort_order limit 1)))
    into v_res
    from public.product_variants v
    join public.products p on p.id = v.product_id
    left join public.variant_stock vs on vs.variant_id = v.id
   where upper(v.barcode) = v_code or upper(v.sku) = v_code
   order by (upper(v.barcode) = v_code) desc nulls last
   limit 1;
  if v_res is not null then return v_res; end if;

  return jsonb_build_object('type', 'unknown', 'code', trim(p_code));
end $$;
revoke all on function public.find_by_code(text) from public, anon;
grant execute on function public.find_by_code(text) to authenticated;

-- -----------------------------------------------------------------------------
-- Offline sale: same stock pool as the website, recorded by a staff member.
--   p_payment: cash | mobile_money | card | bank  (paid now)  or  cod (pay later)
--   p_delivery_method: in_store (handed over now) | delivery | pickup
-- -----------------------------------------------------------------------------
create or replace function public.create_offline_order(
  p_items             jsonb,
  p_customer          jsonb default '{}'::jsonb,
  p_channel           text default 'in_store',
  p_delivery_method   text default 'in_store',
  p_payment           text default 'cash',
  p_zone_id           uuid default null,
  p_pickup_point_id   uuid default null,
  p_delivery_fee_pesewas int default null,
  p_discount_pesewas  int default 0,
  p_note              text default null
)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_loc      uuid := public.default_location_id();
  v_order    public.orders;
  v_zone     public.delivery_zones;
  v_pickup   public.pickup_points;
  v_fee      int := 0;
  v_subtotal int := 0;
  v_discount int := greatest(coalesce(p_discount_pesewas, 0), 0);
  v_paid     boolean := p_payment in ('cash', 'mobile_money', 'card', 'bank');
  v_item     record;
  v_count    int;
  v_name     text := nullif(trim(coalesce(p_customer ->> 'full_name', '')), '');
  v_phone    text := nullif(trim(coalesce(p_customer ->> 'phone', '')), '');
begin
  perform public.require_permission('sales');
  perform public.release_expired_orders();
  if v_loc is null then raise exception 'No default stock location configured'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'CART_EMPTY';
  end if;
  if jsonb_array_length(p_items) > 100 then raise exception 'CART_TOO_LARGE'; end if;
  if p_channel not in ('in_store', 'whatsapp', 'phone', 'instagram', 'tiktok', 'other') then raise exception 'INVALID_CHANNEL'; end if;
  if p_delivery_method not in ('in_store', 'delivery', 'pickup') then raise exception 'INVALID_DELIVERY_METHOD'; end if;
  if p_payment not in ('cash', 'mobile_money', 'card', 'bank', 'cod') then raise exception 'INVALID_PAYMENT_METHOD'; end if;
  if p_delivery_method = 'in_store' and not v_paid then
    raise exception 'In-store handovers must be paid at the counter';
  end if;
  if p_delivery_method <> 'in_store' and v_phone is null then
    raise exception 'A phone number is needed for delivery or pickup orders';
  end if;

  if p_delivery_method = 'delivery' then
    if p_zone_id is not null then
      select * into v_zone from public.delivery_zones where id = p_zone_id;
    end if;
    if coalesce(trim(p_customer ->> 'city'), '') = '' or coalesce(trim(p_customer ->> 'address_line'), '') = '' then
      raise exception 'MISSING_CUSTOMER_DETAILS';
    end if;
    v_fee := coalesce(p_delivery_fee_pesewas, v_zone.fee_pesewas, 0);
  elsif p_delivery_method = 'pickup' then
    select * into v_pickup from public.pickup_points where id = p_pickup_point_id;
    if not found then raise exception 'INVALID_PICKUP_POINT'; end if;
  end if;
  v_fee := greatest(v_fee, 0);

  insert into public.orders (
    email, phone, full_name, region, city, address_line, landmark,
    delivery_method, delivery_zone_id, pickup_point_id, payment_method, channel, created_by,
    subtotal_pesewas, delivery_pesewas, discount_pesewas, total_pesewas, internal_note, status
  ) values (
    nullif(lower(trim(coalesce(p_customer ->> 'email', ''))), ''),
    v_phone,
    coalesce(v_name, 'Walk-in customer'),
    case when p_delivery_method = 'delivery' then nullif(trim(p_customer ->> 'region'), '')
         when p_delivery_method = 'pickup' then v_pickup.region end,
    case when p_delivery_method = 'delivery' then trim(p_customer ->> 'city')
         when p_delivery_method = 'pickup' then v_pickup.city end,
    case when p_delivery_method = 'delivery' then trim(p_customer ->> 'address_line') end,
    case when p_delivery_method = 'delivery' then nullif(trim(p_customer ->> 'landmark'), '') end,
    p_delivery_method, v_zone.id, v_pickup.id,
    case when v_paid then 'offline' else 'cod' end,
    p_channel, auth.uid(),
    0, v_fee, 0, 0, nullif(trim(coalesce(p_note, '')), ''),
    case when v_paid and p_delivery_method = 'in_store' then 'delivered'::public.order_status
         when v_paid then 'paid'::public.order_status
         else 'confirmed'::public.order_status end
  ) returning * into v_order;

  for v_item in
    with req as (
      select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::int) as qty
      from jsonb_array_elements(p_items) e group by 1
    )
    select req.variant_id, req.qty, v.sku, v.color, v.size, v.avg_cost_pesewas,
           coalesce(v.price_pesewas, p.price_pesewas) as unit_price, p.name as product_name,
           (select m.url from public.product_media m where m.product_id = p.id and m.kind = 'image'
             order by (m.color = v.color) desc nulls last, m.sort_order limit 1) as image_url
      from req
      left join public.product_variants v on v.id = req.variant_id
      left join public.products p on p.id = v.product_id
     order by req.variant_id
  loop
    if v_item.sku is null then raise exception 'ITEM_UNAVAILABLE:%', v_item.variant_id; end if;
    if v_item.qty is null or v_item.qty < 1 or v_item.qty > 500 then raise exception 'INVALID_QUANTITY:%', v_item.variant_id; end if;

    insert into public.stock_levels (variant_id, location_id) values (v_item.variant_id, v_loc) on conflict do nothing;
    -- Never take stock that online shoppers are holding at checkout.
    perform 1 from public.stock_levels
      where variant_id = v_item.variant_id and location_id = v_loc and on_hand - reserved >= v_item.qty
      for update;
    get diagnostics v_count = row_count;
    if v_count = 0 then raise exception 'OUT_OF_STOCK:%', v_item.variant_id; end if;

    insert into public.order_items (order_id, variant_id, product_name, variant_label, sku, image_url,
      unit_price_pesewas, unit_cost_pesewas, quantity, line_total_pesewas, packed_qty)
    values (v_order.id, v_item.variant_id, v_item.product_name, public.variant_label(v_item.color, v_item.size),
      v_item.sku, v_item.image_url, v_item.unit_price, v_item.avg_cost_pesewas, v_item.qty,
      v_item.unit_price * v_item.qty,
      case when p_delivery_method = 'in_store' then v_item.qty else 0 end);

    insert into public.stock_movements (variant_id, location_id, movement_type, quantity, unit_cost_pesewas,
                                        reference_type, reference_id, note, created_by)
    values (v_item.variant_id, v_loc, 'sale', -v_item.qty, v_item.avg_cost_pesewas, 'order', v_order.id,
            v_order.order_number || ' (' || replace(p_channel, '_', ' ') || ' sale)', auth.uid());
    v_subtotal := v_subtotal + v_item.unit_price * v_item.qty;
  end loop;

  if v_discount > v_subtotal then raise exception 'Discount cannot be more than the items total'; end if;

  update public.orders
     set subtotal_pesewas = v_subtotal, discount_pesewas = v_discount,
         total_pesewas = v_subtotal - v_discount + v_fee,
         payment_status = case when v_paid then 'paid'::public.payment_status else 'unpaid'::public.payment_status end,
         payment_channel = case when v_paid then p_payment end,
         paid_at = case when v_paid then now() end,
         packed_verified_at = case when p_delivery_method = 'in_store' then now() end,
         packed_by = case when p_delivery_method = 'in_store' then auth.uid() end
   where id = v_order.id
  returning * into v_order;

  if v_paid then
    insert into public.payments (order_id, provider, reference, amount_pesewas, status, channel, verified_at, raw)
    values (v_order.id, 'offline', 'POS-' || v_order.order_number, v_order.total_pesewas, 'success', p_payment, now(),
            jsonb_build_object('recorded_by', auth.uid()));
  end if;

  insert into public.order_events (order_id, status, note, created_by)
  values (v_order.id, v_order.status,
    case when p_delivery_method = 'in_store' then 'Sold in store and handed over.'
         when v_paid then 'Order recorded and paid. We are preparing it.'
         when p_delivery_method = 'pickup' then 'Order confirmed. Pay when you collect it.'
         else 'Order confirmed. Pay when it is delivered.' end,
    auth.uid());

  return v_order;
end $$;
revoke all on function public.create_offline_order(jsonb, jsonb, text, text, text, uuid, uuid, int, int, text) from public, anon;
grant execute on function public.create_offline_order(jsonb, jsonb, text, text, text, uuid, uuid, int, int, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Packing: every item must be scanned before the parcel can be sealed.
-- -----------------------------------------------------------------------------
create or replace function public.pack_scan(p_order_id uuid, p_code text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_order   public.orders;
  v_found   jsonb;
  v_item    public.order_items;
  v_left    int;
begin
  perform public.require_any_permission(array['scanner', 'orders']);
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.status not in ('paid', 'confirmed', 'processing') then
    return jsonb_build_object('ok', false, 'reason', 'wrong_status', 'status', v_order.status);
  end if;

  v_found := public.find_by_code(p_code);
  if v_found ->> 'type' <> 'variant' then
    return jsonb_build_object('ok', false, 'reason', 'unknown_code', 'code', p_code);
  end if;

  select * into v_item from public.order_items
   where order_id = p_order_id and variant_id = (v_found ->> 'variant_id')::uuid
   order by (quantity - packed_qty) desc limit 1 for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_in_order',
      'product_name', v_found ->> 'product_name', 'variant', public.variant_label(v_found ->> 'color', v_found ->> 'size'));
  end if;
  if v_item.packed_qty >= v_item.quantity then
    return jsonb_build_object('ok', false, 'reason', 'already_packed', 'item_id', v_item.id,
      'product_name', v_item.product_name, 'variant', v_item.variant_label);
  end if;

  update public.order_items set packed_qty = packed_qty + 1 where id = v_item.id returning * into v_item;
  if v_order.status in ('paid', 'confirmed') then
    update public.orders set status = 'processing' where id = v_order.id;
    insert into public.order_events (order_id, status, note, created_by)
    values (v_order.id, 'processing', 'We are preparing your order.', auth.uid());
  end if;
  select coalesce(sum(quantity - packed_qty), 0) into v_left from public.order_items where order_id = p_order_id;
  return jsonb_build_object('ok', true, 'item_id', v_item.id, 'product_name', v_item.product_name,
    'variant', v_item.variant_label, 'packed', v_item.packed_qty, 'quantity', v_item.quantity,
    'remaining', v_left, 'complete', v_left = 0);
end $$;

create or replace function public.pack_reset(p_order_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_any_permission(array['scanner', 'orders']);
  update public.order_items set packed_qty = 0
   where order_id = p_order_id
     and exists (select 1 from public.orders o where o.id = p_order_id and o.status in ('paid', 'confirmed', 'processing'));
end $$;

-- Packed / shipped / delivered from the scanner. Admin screens keep using update_order_status.
create or replace function public.scanner_set_status(
  p_order_id uuid,
  p_status   public.order_status,
  p_courier  text default null,
  p_tracking text default null,
  p_note     text default null
)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders;
  v_left  int;
begin
  perform public.require_any_permission(array['scanner', 'orders']);
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if p_status not in ('packed', 'shipped', 'delivered') then raise exception 'The scanner can only pack, dispatch or deliver'; end if;
  if v_order.status = p_status then return v_order; end if;
  if v_order.payment_status <> 'paid' and v_order.payment_method <> 'cod' then raise exception 'Order has not been paid'; end if;

  if p_status = 'packed' then
    if v_order.status not in ('paid', 'confirmed', 'processing') then raise exception 'Order is %, it cannot be packed now', v_order.status; end if;
    select coalesce(sum(quantity - packed_qty), 0) into v_left from public.order_items where order_id = p_order_id;
    if v_left > 0 then raise exception 'Scan all items first (% still to scan)', v_left; end if;
  elsif p_status = 'shipped' then
    if v_order.delivery_method <> 'delivery' then raise exception 'Pickup orders are not dispatched — mark them collected instead'; end if;
    if v_order.status <> 'packed' then raise exception 'Order is %. Pack it (scan every item) before dispatch.', v_order.status; end if;
  elsif p_status = 'delivered' then
    if not (v_order.status = 'shipped' or (v_order.status = 'packed' and v_order.delivery_method = 'pickup')) then
      raise exception 'Order is %, it cannot be marked delivered yet', v_order.status;
    end if;
  end if;

  update public.orders
     set status = p_status,
         courier = coalesce(nullif(trim(p_courier), ''), courier),
         tracking_code = coalesce(nullif(trim(p_tracking), ''), tracking_code),
         packed_verified_at = case when p_status = 'packed' then now() else packed_verified_at end,
         packed_by = case when p_status = 'packed' then auth.uid() else packed_by end
   where id = v_order.id
  returning * into v_order;

  insert into public.order_events (order_id, status, note, created_by)
  values (v_order.id, p_status, coalesce(nullif(trim(p_note), ''), case p_status
      when 'packed' then case when v_order.delivery_method = 'pickup' then 'Your order is ready for collection.' else 'Your order is packed and ready for dispatch.' end
      when 'shipped' then 'Your order is on its way.'
      else case when v_order.delivery_method = 'pickup' then 'Collected. Enjoy your INKOT pieces!' else 'Delivered. Enjoy your INKOT pieces!' end end),
    auth.uid());
  return v_order;
end $$;

-- Cash / MoMo collected on delivery: allowed for the scanner team too.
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
  perform public.require_any_permission(array['orders', 'scanner']);
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.payment_method <> 'cod' then raise exception 'This order was already paid'; end if;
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

-- -----------------------------------------------------------------------------
-- Returns: items come back by scan; restock or write off as damaged.
--   p_items: [{ "variant_id": uuid, "quantity": int, "restock": bool }]
-- -----------------------------------------------------------------------------
create or replace function public.return_order_items(p_order_id uuid, p_items jsonb, p_reason text default null)
returns int
language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders;
  v_loc   uuid := public.default_location_id();
  v_req   record;
  v_item  public.order_items;
  v_total int := 0;
  v_lines text[] := '{}';
begin
  perform public.require_any_permission(array['scanner', 'orders']);
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if not exists (select 1 from public.stock_movements where reference_type = 'order'
                  and reference_id = v_order.id and movement_type = 'sale') then
    raise exception 'Nothing to return: this order never left stock';
  end if;
  if v_order.status in ('cancelled', 'refunded') then raise exception 'Order is already %', v_order.status; end if;

  for v_req in
    select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::int) as qty,
           bool_and(coalesce((e ->> 'restock')::boolean, true)) as restock
      from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) e group by 1
  loop
    if v_req.qty is null or v_req.qty < 1 then continue; end if;
    select * into v_item from public.order_items where order_id = p_order_id and variant_id = v_req.variant_id for update;
    if not found then raise exception 'That item is not part of order %', v_order.order_number; end if;
    if v_item.returned_qty + v_req.qty > v_item.quantity then
      raise exception 'Only % of % % can still be returned', v_item.quantity - v_item.returned_qty, v_item.product_name, coalesce(v_item.variant_label, '');
    end if;
    update public.order_items set returned_qty = returned_qty + v_req.qty where id = v_item.id;

    insert into public.stock_movements (variant_id, location_id, movement_type, quantity, unit_cost_pesewas,
                                        reference_type, reference_id, note, created_by)
    values (v_item.variant_id, v_loc, 'return', v_req.qty, v_item.unit_cost_pesewas, 'order', v_order.id,
            v_order.order_number || ' return' || coalesce(': ' || nullif(trim(p_reason), ''), ''), auth.uid());
    if not v_req.restock then
      insert into public.stock_movements (variant_id, location_id, movement_type, quantity, unit_cost_pesewas,
                                          reference_type, reference_id, note, created_by)
      values (v_item.variant_id, v_loc, 'damage', -v_req.qty, v_item.unit_cost_pesewas, 'order', v_order.id,
              v_order.order_number || ' returned item written off' || coalesce(': ' || nullif(trim(p_reason), ''), ''), auth.uid());
    end if;
    v_total := v_total + v_req.qty;
    v_lines := v_lines || format('%s× %s %s%s', v_req.qty, v_item.product_name, coalesce(v_item.variant_label, ''),
                                 case when v_req.restock then '' else ' (damaged)' end);
  end loop;

  if v_total = 0 then raise exception 'Scan at least one item to return'; end if;
  insert into public.order_events (order_id, note, is_public, created_by)
  values (v_order.id, 'Returned: ' || array_to_string(v_lines, ', ') || coalesce('. Reason: ' || nullif(trim(p_reason), ''), ''), false, auth.uid());
  return v_total;
end $$;

revoke all on function public.pack_scan(uuid, text) from public, anon;
revoke all on function public.pack_reset(uuid) from public, anon;
revoke all on function public.scanner_set_status(uuid, public.order_status, text, text, text) from public, anon;
revoke all on function public.return_order_items(uuid, jsonb, text) from public, anon;
grant execute on function public.pack_scan(uuid, text) to authenticated;
grant execute on function public.pack_reset(uuid) to authenticated;
grant execute on function public.scanner_set_status(uuid, public.order_status, text, text, text) to authenticated;
grant execute on function public.return_order_items(uuid, jsonb, text) to authenticated;

-- Linking a supplier's barcode to a product needs the catalogue permission (existing RLS).

-- Cancelling or refunding restocks only what hasn't already been returned by scan.
do $$
declare
  def text;
  old_sql text := 'for v_item in select variant_id, quantity, unit_cost_pesewas from public.order_items where order_id = v_order.id loop';
begin
  select pg_get_functiondef('public.update_order_status(uuid, public.order_status, text, text, text, boolean)'::regprocedure) into def;
  if position(old_sql in def) = 0 then raise exception 'update_order_status body changed; update this migration'; end if;
  def := replace(def, old_sql,
    'for v_item in select variant_id, quantity - returned_qty as quantity, unit_cost_pesewas from public.order_items where order_id = v_order.id and quantity > returned_qty loop');
  execute def;
end $$;
