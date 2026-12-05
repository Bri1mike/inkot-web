-- Discount codes (campaign codes and one-time welcome codes), checkout support,
-- and the email welcome offer for newsletter subscribers.

-- ----------------------------------------------------------------------------- welcome offer settings
alter table public.store_settings
  add column welcome_enabled boolean not null default true,
  add column welcome_percent int not null default 10 check (welcome_percent between 1 and 90),
  add column welcome_min_subtotal_pesewas int not null default 15000 check (welcome_min_subtotal_pesewas >= 0),
  add column welcome_valid_days int not null default 30 check (welcome_valid_days between 1 and 365);

-- ----------------------------------------------------------------------------- codes
create table public.discount_codes (
  id                    uuid primary key default gen_random_uuid(),
  code                  text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]{2,29}$'),
  description           text check (length(description) <= 200),
  kind                  text not null check (kind in ('percent', 'fixed', 'free_delivery')),
  value                 int not null default 0 check (value >= 0),
  min_subtotal_pesewas  int not null default 0 check (min_subtotal_pesewas >= 0),
  starts_at             timestamptz,
  ends_at               timestamptz,
  max_uses              int check (max_uses is null or max_uses > 0),
  uses                  int not null default 0 check (uses >= 0),
  once_per_customer     boolean not null default true,
  first_order_only      boolean not null default false,
  is_active             boolean not null default true,
  source                text not null default 'manual' check (source in ('manual', 'welcome')),
  created_by            uuid references auth.users (id) on delete set null,
  created_at            timestamptz not null default now(),
  constraint discount_percent_range check (kind <> 'percent' or value between 1 and 100),
  constraint discount_fixed_positive check (kind <> 'fixed' or value > 0),
  constraint discount_dates check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index discount_codes_source_idx on public.discount_codes (source, created_at desc);

create table public.discount_redemptions (
  id              uuid primary key default gen_random_uuid(),
  code_id         uuid not null references public.discount_codes (id) on delete cascade,
  order_id        uuid not null unique references public.orders (id) on delete cascade,
  email           text,
  phone           text,
  amount_pesewas  int not null check (amount_pesewas >= 0),
  status          text not null default 'active' check (status in ('active', 'released')),
  created_at      timestamptz not null default now()
);
create index discount_redemptions_code_idx on public.discount_redemptions (code_id, status);

alter table public.discount_codes enable row level security;
alter table public.discount_redemptions enable row level security;
-- Codes are read and managed by staff; checkout uses security-definer functions.
create policy "team reads codes" on public.discount_codes for select
  using (public.has_permission('settings') or public.has_permission('orders') or public.has_permission('reports'));
create policy "team reads redemptions" on public.discount_redemptions for select
  using (public.has_permission('settings') or public.has_permission('orders') or public.has_permission('reports'));

-- ----------------------------------------------------------------------------- newsletter: welcome code + email sync
alter table public.newsletter_subscribers
  add column welcome_code_id uuid references public.discount_codes (id) on delete set null,
  add column welcome_sent_at timestamptz,
  add column email_synced_at timestamptz,
  add column unsubscribed_at timestamptz;

-- ----------------------------------------------------------------------------- core calculation
-- Returns the discount for a code, or raises DISCOUNT_* with a reason.
create or replace function public.discount_for(
  p_code text, p_email text, p_phone text, p_subtotal int, p_delivery int, p_exclude_order uuid default null
) returns table (code_id uuid, amount int, kind text)
language plpgsql stable security definer set search_path = public as $$
declare
  c public.discount_codes;
  v_amount int;
begin
  select * into c from discount_codes where code = upper(trim(p_code));
  if not found or not c.is_active then raise exception 'DISCOUNT_NOT_FOUND'; end if;
  if c.starts_at is not null and now() < c.starts_at then raise exception 'DISCOUNT_NOT_STARTED'; end if;
  if c.ends_at is not null and now() > c.ends_at then raise exception 'DISCOUNT_EXPIRED'; end if;
  if c.max_uses is not null and c.uses >= c.max_uses then raise exception 'DISCOUNT_USED_UP'; end if;
  if p_subtotal < c.min_subtotal_pesewas then raise exception 'DISCOUNT_MIN_SUBTOTAL:%', c.min_subtotal_pesewas; end if;
  if c.once_per_customer and exists (
    select 1 from discount_redemptions r
    where r.code_id = c.id and r.status = 'active' and r.order_id is distinct from p_exclude_order
      and (r.email = lower(trim(p_email)) or r.phone = trim(p_phone))
  ) then raise exception 'DISCOUNT_ALREADY_USED'; end if;
  if c.first_order_only and exists (
    select 1 from orders o
    where o.id is distinct from p_exclude_order
      and (o.email = lower(trim(p_email)) or o.phone = trim(p_phone))
      and o.status not in ('pending_payment', 'cancelled', 'expired')
  ) then raise exception 'DISCOUNT_FIRST_ORDER'; end if;

  v_amount := case c.kind
    when 'percent' then round(p_subtotal * c.value / 100.0)::int
    when 'fixed' then c.value
    else p_delivery end;
  v_amount := least(greatest(v_amount, 0), p_subtotal + case when c.kind = 'free_delivery' then p_delivery else 0 end);
  if v_amount = 0 and c.kind = 'free_delivery' then raise exception 'DISCOUNT_NO_DELIVERY_FEE'; end if;
  return query select c.id, v_amount, c.kind;
end $$;

-- Preview for the checkout page: never raises, returns {ok, amount, kind} or {ok:false, error}.
create or replace function public.check_discount(
  p_code text, p_email text, p_phone text, p_subtotal int, p_delivery int
) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r record;
begin
  select * into r from discount_for(p_code, coalesce(p_email, ''), coalesce(p_phone, ''), p_subtotal, p_delivery);
  return jsonb_build_object('ok', true, 'code', upper(trim(p_code)), 'amount', r.amount, 'kind', r.kind);
exception when others then
  return jsonb_build_object('ok', false, 'error', sqlerrm);
end $$;

-- Place an order and apply a discount code in one transaction: a bad code cancels everything.
create or replace function public.place_order_with_discount(
  p_items           jsonb,
  p_customer        jsonb,
  p_zone_id         uuid default null,
  p_customer_id     uuid default null,
  p_delivery_method text default 'delivery',
  p_pickup_point_id uuid default null,
  p_payment_method  text default 'paystack',
  p_discount_code   text default null
) returns public.orders language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders;
  d record;
  v_settings public.store_settings;
begin
  v_order := place_order(p_items, p_customer, p_zone_id, p_customer_id, 30, p_delivery_method, p_pickup_point_id, p_payment_method);
  if coalesce(trim(p_discount_code), '') = '' then return v_order; end if;

  perform 1 from discount_codes where code = upper(trim(p_discount_code)) for update;
  select * into d from discount_for(p_discount_code, v_order.email, v_order.phone, v_order.subtotal_pesewas, v_order.delivery_pesewas, v_order.id);

  update orders set discount_pesewas = d.amount,
                    total_pesewas = subtotal_pesewas + delivery_pesewas - d.amount
   where id = v_order.id returning * into v_order;
  update discount_codes set uses = uses + 1 where id = d.code_id;
  insert into discount_redemptions (code_id, order_id, email, phone, amount_pesewas)
  values (d.code_id, v_order.id, v_order.email, v_order.phone, d.amount);
  insert into order_events (order_id, note, is_public)
  values (v_order.id, format('Discount code %s applied (−GH₵%s).', upper(trim(p_discount_code)), to_char(d.amount / 100.0, 'FM999990.00')), false);

  -- The pay-on-delivery limit is checked on the discounted total too.
  select * into v_settings from store_settings limit 1;
  if p_payment_method = 'cod' and v_settings.cod_max_pesewas is not null and v_order.total_pesewas > v_settings.cod_max_pesewas then
    raise exception 'COD_LIMIT:%', v_settings.cod_max_pesewas;
  end if;
  return v_order;
end $$;

-- Give the code back when an order is cancelled or expires unpaid.
create or replace function public.release_discount_on_cancel() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.status in ('cancelled', 'expired') and old.status not in ('cancelled', 'expired') then
    for r in update discount_redemptions set status = 'released'
              where order_id = new.id and status = 'active' returning code_id loop
      update discount_codes set uses = greatest(uses - 1, 0) where id = r.code_id;
    end loop;
  end if;
  return new;
end $$;
create trigger orders_release_discount after update of status on public.orders
  for each row execute function public.release_discount_on_cancel();

-- ----------------------------------------------------------------------------- welcome codes
-- Creates (once) the subscriber's one-time welcome code. Returns the code and its details.
create or replace function public.issue_welcome_code(p_subscriber_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.store_settings;
  sub public.newsletter_subscribers;
  c public.discount_codes;
  v_code text;
  v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  i int;
begin
  select * into s from store_settings limit 1;
  select * into sub from newsletter_subscribers where id = p_subscriber_id for update;
  if not found then raise exception 'SUBSCRIBER_NOT_FOUND'; end if;
  if sub.welcome_code_id is not null then
    select * into c from discount_codes where id = sub.welcome_code_id;
  elsif not s.welcome_enabled or sub.email is null then
    return null;
  else
    loop
      v_code := 'WELCOME-';
      for i in 1..6 loop v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1); end loop;
      exit when not exists (select 1 from discount_codes where code = v_code);
    end loop;
    insert into discount_codes (code, description, kind, value, min_subtotal_pesewas, ends_at, max_uses,
                                once_per_customer, first_order_only, source)
    values (v_code, 'Welcome offer for ' || sub.email, 'percent', s.welcome_percent, s.welcome_min_subtotal_pesewas,
            now() + make_interval(days => s.welcome_valid_days), 1, true, true, 'welcome')
    returning * into c;
    update newsletter_subscribers set welcome_code_id = c.id where id = sub.id;
  end if;
  return jsonb_build_object('code', c.code, 'percent', c.value, 'min_subtotal_pesewas', c.min_subtotal_pesewas,
                            'ends_at', c.ends_at, 'used', c.uses > 0);
end $$;

revoke all on function public.discount_for(text, text, text, int, int, uuid) from public, anon, authenticated;
revoke all on function public.check_discount(text, text, text, int, int) from public, anon, authenticated;
revoke all on function public.place_order_with_discount(jsonb, jsonb, uuid, uuid, text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.issue_welcome_code(uuid) from public, anon, authenticated;
revoke all on function public.release_discount_on_cancel() from public, anon, authenticated;
grant execute on function public.check_discount(text, text, text, int, int) to service_role;
grant execute on function public.place_order_with_discount(jsonb, jsonb, uuid, uuid, text, uuid, text, text) to service_role;
grant execute on function public.issue_welcome_code(uuid) to service_role;

-- ----------------------------------------------------------------------------- staff management
create or replace function public.save_discount_code(
  p_id uuid, p_code text, p_description text, p_kind text, p_value int, p_min_subtotal int,
  p_starts_at timestamptz, p_ends_at timestamptz, p_max_uses int, p_once_per_customer boolean,
  p_first_order_only boolean, p_is_active boolean
) returns public.discount_codes language plpgsql security definer set search_path = public as $$
declare c public.discount_codes;
begin
  perform public.require_permission('settings');
  if p_id is null then
    insert into discount_codes (code, description, kind, value, min_subtotal_pesewas, starts_at, ends_at, max_uses,
                                once_per_customer, first_order_only, is_active, created_by)
    values (upper(trim(p_code)), nullif(trim(p_description), ''), p_kind, coalesce(p_value, 0), coalesce(p_min_subtotal, 0),
            p_starts_at, p_ends_at, p_max_uses, p_once_per_customer, p_first_order_only, p_is_active, auth.uid())
    returning * into c;
  else
    update discount_codes set description = nullif(trim(p_description), ''), min_subtotal_pesewas = coalesce(p_min_subtotal, 0),
           starts_at = p_starts_at, ends_at = p_ends_at, max_uses = p_max_uses,
           once_per_customer = p_once_per_customer, first_order_only = p_first_order_only, is_active = p_is_active,
           -- the amount can change only before anyone has used the code
           kind = case when uses = 0 then p_kind else kind end,
           value = case when uses = 0 then coalesce(p_value, 0) else value end
     where id = p_id returning * into c;
    if not found then raise exception 'Code not found'; end if;
  end if;
  return c;
end $$;

create or replace function public.save_welcome_offer(p_enabled boolean, p_percent int, p_min_subtotal int, p_valid_days int)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_permission('settings');
  update store_settings set welcome_enabled = p_enabled, welcome_percent = p_percent,
         welcome_min_subtotal_pesewas = p_min_subtotal, welcome_valid_days = p_valid_days, updated_at = now();
end $$;

revoke all on function public.save_discount_code(uuid, text, text, text, int, int, timestamptz, timestamptz, int, boolean, boolean, boolean) from public, anon;
revoke all on function public.save_welcome_offer(boolean, int, int, int) from public, anon;
grant execute on function public.save_discount_code(uuid, text, text, text, int, int, timestamptz, timestamptz, int, boolean, boolean, boolean) to authenticated;
grant execute on function public.save_welcome_offer(boolean, int, int, int) to authenticated;
