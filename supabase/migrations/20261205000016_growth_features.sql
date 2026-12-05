-- Growth features: email outbox (order emails, reminders), referrals, back-in-stock alerts,
-- wishlists with sale alerts, reviews with photos, best-seller ranking, per-size availability.

-- ============================================================================= settings
alter table public.store_settings
  add column referral_enabled boolean not null default true,
  add column referral_friend_pesewas int not null default 2000 check (referral_friend_pesewas between 100 and 100000),
  add column referral_reward_pesewas int not null default 2000 check (referral_reward_pesewas between 100 and 100000),
  add column referral_min_subtotal_pesewas int not null default 10000 check (referral_min_subtotal_pesewas >= 0),
  add column abandoned_enabled boolean not null default true,
  add column abandoned_delay_minutes int not null default 60 check (abandoned_delay_minutes between 15 and 4320),
  add column abandoned_percent int not null default 0 check (abandoned_percent between 0 and 50),
  add column review_request_days int not null default 4 check (review_request_days between 1 and 60);

-- ============================================================================= email outbox
create table public.email_optouts (
  email       text primary key,
  created_at  timestamptz not null default now()
);
alter table public.email_optouts enable row level security;
create policy "team reads optouts" on public.email_optouts for select using (public.has_permission('design') or public.has_permission('orders'));

create table public.email_outbox (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null,
  to_email    text not null,
  payload     jsonb not null default '{}'::jsonb,
  dedupe_key  text unique,
  status      text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  attempts    int not null default 0,
  last_error  text,
  send_after  timestamptz not null default now(),
  sent_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index email_outbox_pending_idx on public.email_outbox (status, send_after) where status = 'pending';
create index email_outbox_recent_idx on public.email_outbox (created_at desc);
alter table public.email_outbox enable row level security;
create policy "team reads outbox" on public.email_outbox for select using (public.has_permission('orders') or public.has_permission('design'));

create or replace function public.queue_email(p_kind text, p_to text, p_payload jsonb, p_dedupe text default null, p_send_after timestamptz default now())
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(p_to), '') = '' or p_to !~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return; end if;
  insert into email_outbox (kind, to_email, payload, dedupe_key, send_after)
  values (p_kind, lower(trim(p_to)), coalesce(p_payload, '{}'::jsonb), p_dedupe, p_send_after)
  on conflict (dedupe_key) do nothing;
end $$;

-- ============================================================================= order emails
create or replace function public.order_email_events() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_kind text;
begin
  if new.email is null then return new; end if;
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
  v_kind := case
    when new.status in ('paid', 'confirmed') then 'order_confirmed'
    when new.status = 'packed' and new.delivery_method = 'pickup' then 'order_ready_pickup'
    when new.status = 'shipped' then 'order_shipped'
    when new.status = 'delivered' and new.delivery_method <> 'in_store' then 'order_delivered'
    when new.status = 'cancelled' and tg_op = 'UPDATE' and old.status <> 'pending_payment' then 'order_cancelled'
    when new.status = 'refunded' then 'order_refunded'
    else null end;
  if v_kind is null then return new; end if;
  -- Shop / phone sales get a receipt only once they are confirmed.
  perform queue_email(v_kind, new.email, jsonb_build_object('order_id', new.id), v_kind || ':' || new.id);
  return new;
end $$;
create trigger orders_email_events after insert or update of status on public.orders
  for each row execute function public.order_email_events();

-- ============================================================================= referrals
alter table public.discount_codes drop constraint if exists discount_codes_source_check;
alter table public.discount_codes add constraint discount_codes_source_check
  check (source in ('manual', 'welcome', 'referral', 'reward', 'abandoned'));
alter table public.discount_codes add column owner_email text;
create index discount_codes_owner_idx on public.discount_codes (owner_email) where owner_email is not null;

create table public.referrals (
  id               uuid primary key default gen_random_uuid(),
  code_id          uuid not null references public.discount_codes (id) on delete cascade,
  referrer_email   text not null,
  order_id         uuid not null unique references public.orders (id) on delete cascade,
  friend_email     text,
  reward_code_id   uuid references public.discount_codes (id) on delete set null,
  created_at       timestamptz not null default now()
);
alter table public.referrals enable row level security;
create policy "team reads referrals" on public.referrals for select
  using (public.has_permission('settings') or public.has_permission('orders') or public.has_permission('reports'));

-- A customer's own share code is refused at checkout.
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
  if c.source = 'referral' and c.owner_email = lower(trim(p_email)) then raise exception 'DISCOUNT_OWN_CODE'; end if;
  if c.source = 'reward' and c.owner_email is not null and c.owner_email <> lower(trim(p_email)) then raise exception 'DISCOUNT_NOT_YOURS'; end if;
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
revoke all on function public.discount_for(text, text, text, int, int, uuid) from public, anon, authenticated;

create or replace function public.random_code_part(p_len int) returns text language sql volatile as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, p_len);
$$;

-- The customer's share code (created once, on their first paid order).
create or replace function public.ensure_referral_code(p_email text, p_name text)
returns public.discount_codes language plpgsql security definer set search_path = public as $$
declare
  s public.store_settings;
  c public.discount_codes;
  v_prefix text;
  v_code text;
begin
  select * into s from store_settings limit 1;
  select * into c from discount_codes where source = 'referral' and owner_email = lower(trim(p_email)) limit 1;
  if found or not s.referral_enabled then return c; end if;
  v_prefix := upper(regexp_replace(split_part(coalesce(nullif(trim(p_name), ''), 'FRIEND'), ' ', 1), '[^A-Za-z]', '', 'g'));
  v_prefix := left(coalesce(nullif(v_prefix, ''), 'FRIEND'), 8);
  loop
    v_code := v_prefix || '-' || random_code_part(4);
    exit when not exists (select 1 from discount_codes where code = v_code);
  end loop;
  insert into discount_codes (code, description, kind, value, min_subtotal_pesewas, once_per_customer, first_order_only, source, owner_email)
  values (v_code, 'Share code of ' || lower(trim(p_email)), 'fixed', s.referral_friend_pesewas, s.referral_min_subtotal_pesewas, true, true, 'referral', lower(trim(p_email)))
  returning * into c;
  perform queue_email('referral_code', p_email, jsonb_build_object('code', c.code, 'friend', s.referral_friend_pesewas, 'reward', s.referral_reward_pesewas,
    'min', s.referral_min_subtotal_pesewas), 'referral_code:' || lower(trim(p_email)), now() + interval '2 hours');
  return c;
end $$;

-- When an order is paid: give the customer a share code, and reward whoever referred them.
create or replace function public.on_order_paid() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  s public.store_settings;
  r record;
  v_reward public.discount_codes;
  v_code text;
begin
  if not (new.payment_status = 'paid' and (tg_op = 'INSERT' or old.payment_status is distinct from 'paid')) then return new; end if;
  if new.email is null then return new; end if;
  select * into s from store_settings limit 1;
  if not s.referral_enabled then return new; end if;
  perform ensure_referral_code(new.email, new.full_name);

  select c.id as code_id, c.owner_email into r
    from discount_redemptions d join discount_codes c on c.id = d.code_id
   where d.order_id = new.id and d.status = 'active' and c.source = 'referral';
  if found and r.owner_email is distinct from new.email and not exists (select 1 from referrals where order_id = new.id) then
    loop
      v_code := 'THANKS-' || random_code_part(6);
      exit when not exists (select 1 from discount_codes where code = v_code);
    end loop;
    insert into discount_codes (code, description, kind, value, max_uses, once_per_customer, source, owner_email, ends_at)
    values (v_code, 'Referral reward for ' || r.owner_email, 'fixed', s.referral_reward_pesewas, 1, true, 'reward', r.owner_email, now() + interval '90 days')
    returning * into v_reward;
    insert into referrals (code_id, referrer_email, order_id, friend_email, reward_code_id)
    values (r.code_id, r.owner_email, new.id, new.email, v_reward.id);
    perform queue_email('referral_reward', r.owner_email,
      jsonb_build_object('code', v_reward.code, 'amount', s.referral_reward_pesewas, 'friend', split_part(new.full_name, ' ', 1), 'ends_at', v_reward.ends_at),
      'referral_reward:' || new.id);
  end if;
  return new;
end $$;
create trigger orders_on_paid after insert or update of payment_status on public.orders
  for each row execute function public.on_order_paid();

-- ============================================================================= back in stock
create table public.stock_alerts (
  id           uuid primary key default gen_random_uuid(),
  variant_id   uuid not null references public.product_variants (id) on delete cascade,
  email        text not null check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  created_at   timestamptz not null default now(),
  notified_at  timestamptz,
  unique (variant_id, email)
);
create index stock_alerts_waiting_idx on public.stock_alerts (variant_id) where notified_at is null;
alter table public.stock_alerts enable row level security;
create policy "team reads stock alerts" on public.stock_alerts for select
  using (public.has_permission('catalog') or public.has_permission('inventory') or public.has_permission('reports'));

create or replace function public.notify_back_in_stock() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  if (new.on_hand - new.reserved) > 0 and (tg_op = 'INSERT' or (old.on_hand - old.reserved) <= 0) then
    for a in update stock_alerts set notified_at = now()
              where variant_id = new.variant_id and notified_at is null returning id, email loop
      perform queue_email('back_in_stock', a.email, jsonb_build_object('variant_id', new.variant_id), 'stock:' || a.id);
    end loop;
  end if;
  return new;
end $$;
create trigger stock_levels_back_in_stock after insert or update of on_hand, reserved on public.stock_levels
  for each row execute function public.notify_back_in_stock();

-- ============================================================================= wishlists
create table public.wishlist_items (
  id              uuid primary key default gen_random_uuid(),
  email           text not null check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  product_id      uuid not null references public.products (id) on delete cascade,
  price_at_save   int not null,
  created_at      timestamptz not null default now(),
  notified_price  int,
  unique (email, product_id)
);
create index wishlist_items_product_idx on public.wishlist_items (product_id);
alter table public.wishlist_items enable row level security;
create policy "team reads wishlists" on public.wishlist_items for select using (public.has_permission('reports') or public.has_permission('catalog'));

create or replace function public.notify_wishlist_sale() returns trigger
language plpgsql security definer set search_path = public as $$
declare w record;
begin
  if new.status <> 'active' or new.price_pesewas >= old.price_pesewas then return new; end if;
  for w in update wishlist_items set notified_price = new.price_pesewas
            where product_id = new.id and new.price_pesewas < price_at_save
              and (notified_price is null or new.price_pesewas < notified_price)
            returning id, email, price_at_save loop
    perform queue_email('wishlist_sale', w.email,
      jsonb_build_object('product_id', new.id, 'old_price', w.price_at_save, 'new_price', new.price_pesewas),
      'wishlist:' || w.id || ':' || new.price_pesewas);
  end loop;
  return new;
end $$;
create trigger products_wishlist_sale after update of price_pesewas on public.products
  for each row execute function public.notify_wishlist_sale();

-- ============================================================================= reviews
create table public.reviews (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  order_id    uuid references public.orders (id) on delete set null,
  rating      int not null check (rating between 1 and 5),
  title       text check (length(title) <= 120),
  body        text check (length(body) <= 2000),
  author_name text not null check (length(author_name) between 1 and 60),
  size_bought text check (length(size_bought) <= 20),
  fit         text check (fit in ('small', 'true', 'large')),
  photos      text[] not null default '{}' check (cardinality(photos) <= 4),
  verified    boolean not null default false,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at  timestamptz not null default now(),
  unique (order_id, product_id)
);
create index reviews_product_idx on public.reviews (product_id, created_at desc) where status = 'approved';
create index reviews_pending_idx on public.reviews (created_at desc) where status = 'pending';
alter table public.reviews enable row level security;
create policy "public reads approved reviews" on public.reviews for select using (status = 'approved' or public.has_permission('catalog'));
create policy "team moderates reviews" on public.reviews for update using (public.has_permission('catalog')) with check (public.has_permission('catalog'));
create policy "team deletes reviews" on public.reviews for delete using (public.has_permission('catalog'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function public.product_rating(p_product_id uuid)
returns table (average numeric, total int, five int, four int, three int, two int, one int,
               runs_small int, true_to_size int, runs_large int)
language sql stable security definer set search_path = public as $$
  select round(avg(rating)::numeric, 1), count(*)::int,
         count(*) filter (where rating = 5)::int, count(*) filter (where rating = 4)::int,
         count(*) filter (where rating = 3)::int, count(*) filter (where rating = 2)::int,
         count(*) filter (where rating = 1)::int,
         count(*) filter (where fit = 'small')::int, count(*) filter (where fit = 'true')::int,
         count(*) filter (where fit = 'large')::int
  from reviews where product_id = p_product_id and status = 'approved';
$$;

-- ============================================================================= shop: best sellers and per-size stock
create or replace function public.product_sales_rank()
returns table (product_id uuid, units int)
language sql stable security definer set search_path = public as $$
  select v.product_id, sum(i.quantity)::int
  from order_items i
  join orders o on o.id = i.order_id
  join product_variants v on v.id = i.variant_id
  where o.status not in ('pending_payment', 'cancelled', 'expired', 'refunded')
    and o.created_at > now() - interval '120 days'
  group by v.product_id;
$$;

create or replace function public.catalog_variant_stock()
returns table (variant_id uuid, product_id uuid, size text, color text, color_hex text, available int)
language sql stable security definer set search_path = public as $$
  select v.id, v.product_id, v.size, v.color, v.color_hex,
         greatest(coalesce(sum(s.on_hand - s.reserved), 0), 0)::int
  from product_variants v
  join products p on p.id = v.product_id and p.status = 'active'
  left join stock_levels s on s.variant_id = v.id
  where v.is_active
  group by v.id;
$$;

-- ============================================================================= scheduler (called every few minutes)
create or replace function public.run_email_scheduler()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.store_settings;
  o record;
  v_code text;
  n_abandoned int := 0;
  n_reviews int := 0;
  n_welcome int := 0;
begin
  select * into s from store_settings limit 1;

  -- Abandoned bags: online payment started but never finished, and no later order from the same person.
  if s.abandoned_enabled then
    for o in
      select ord.* from orders ord
      where ord.payment_method = 'paystack' and ord.payment_status <> 'paid'
        and ord.status in ('pending_payment', 'expired')
        and ord.created_at < now() - make_interval(mins => s.abandoned_delay_minutes)
        and ord.created_at > now() - interval '3 days'
        and ord.email is not null
        and not exists (select 1 from email_outbox e where e.dedupe_key = 'abandoned:' || ord.email || ':' || to_char(ord.created_at, 'YYYYMMDD'))
        and not exists (select 1 from orders later where later.email = ord.email and later.created_at > ord.created_at
                        and later.status not in ('pending_payment', 'expired', 'cancelled'))
        and not exists (select 1 from email_optouts x where x.email = ord.email)
      order by ord.created_at desc limit 50
    loop
      v_code := null;
      if s.abandoned_percent > 0 then
        loop
          v_code := 'COMEBACK-' || random_code_part(5);
          exit when not exists (select 1 from discount_codes where code = v_code);
        end loop;
        insert into discount_codes (code, description, kind, value, max_uses, once_per_customer, source, owner_email, ends_at)
        values (v_code, 'Bag reminder for ' || o.email, 'percent', s.abandoned_percent, 1, true, 'abandoned', o.email, now() + interval '3 days');
      end if;
      perform queue_email('abandoned_bag', o.email, jsonb_build_object('order_id', o.id, 'code', v_code, 'percent', s.abandoned_percent),
        'abandoned:' || o.email || ':' || to_char(o.created_at, 'YYYYMMDD'));
      n_abandoned := n_abandoned + 1;
    end loop;
  end if;

  -- Review requests a few days after delivery.
  for o in
    select ord.id, ord.email from orders ord
    where ord.status = 'delivered' and ord.email is not null
      and ord.updated_at < now() - make_interval(days => s.review_request_days)
      and ord.updated_at > now() - make_interval(days => s.review_request_days + 14)
      and not exists (select 1 from email_outbox e where e.dedupe_key = 'review:' || ord.id)
    limit 50
  loop
    perform queue_email('review_request', o.email, jsonb_build_object('order_id', o.id), 'review:' || o.id);
    n_reviews := n_reviews + 1;
  end loop;

  -- Welcome emails that couldn't go out at signup.
  for o in
    select id, email from newsletter_subscribers
    where email is not null and welcome_code_id is not null and welcome_sent_at is null and unsubscribed_at is null
      and created_at < now() - interval '5 minutes' and created_at > now() - interval '14 days'
    limit 50
  loop
    perform queue_email('welcome', o.email, jsonb_build_object('subscriber_id', o.id), 'welcome:' || o.id);
    n_welcome := n_welcome + 1;
  end loop;

  return jsonb_build_object('abandoned', n_abandoned, 'reviews', n_reviews, 'welcome', n_welcome);
end $$;

-- ============================================================================= access
revoke all on function public.queue_email(text, text, jsonb, text, timestamptz) from public, anon, authenticated;
revoke all on function public.ensure_referral_code(text, text) from public, anon, authenticated;
revoke all on function public.run_email_scheduler() from public, anon, authenticated;
revoke all on function public.order_email_events() from public, anon, authenticated;
revoke all on function public.on_order_paid() from public, anon, authenticated;
revoke all on function public.notify_back_in_stock() from public, anon, authenticated;
revoke all on function public.notify_wishlist_sale() from public, anon, authenticated;
revoke all on function public.random_code_part(int) from public, anon, authenticated;
grant execute on function public.run_email_scheduler() to service_role;
grant execute on function public.ensure_referral_code(text, text) to service_role;
grant execute on function public.queue_email(text, text, jsonb, text, timestamptz) to service_role;
grant execute on function public.random_code_part(int) to service_role;
grant execute on function public.product_rating(uuid) to anon, authenticated;
grant execute on function public.product_sales_rank() to anon, authenticated;
grant execute on function public.catalog_variant_stock() to anon, authenticated;

-- ============================================================================= staff settings
create or replace function public.save_growth_settings(
  p_referral_enabled boolean, p_friend int, p_reward int, p_min int,
  p_abandoned_enabled boolean, p_delay int, p_percent int, p_review_days int
) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_permission('settings');
  update store_settings set referral_enabled = p_referral_enabled, referral_friend_pesewas = p_friend,
    referral_reward_pesewas = p_reward, referral_min_subtotal_pesewas = p_min,
    abandoned_enabled = p_abandoned_enabled, abandoned_delay_minutes = p_delay, abandoned_percent = p_percent,
    review_request_days = p_review_days, updated_at = now();
  -- New share codes use the new amounts; existing ones are updated too so the offer stays consistent.
  update discount_codes set value = p_friend, min_subtotal_pesewas = p_min where source = 'referral';
end $$;
revoke all on function public.save_growth_settings(boolean, int, int, int, boolean, int, int, int) from public, anon;
grant execute on function public.save_growth_settings(boolean, int, int, int, boolean, int, int, int) to authenticated;

-- ============================================================================= sender
-- Claims a batch of due emails so two senders never send the same one.
create or replace function public.claim_email_batch(p_limit int default 40)
returns setof public.email_outbox language sql security definer set search_path = public as $$
  update email_outbox set send_after = now() + interval '10 minutes', attempts = attempts + 1
   where id in (select id from email_outbox where status = 'pending' and send_after <= now()
                order by created_at limit p_limit for update skip locked)
  returning *;
$$;
revoke all on function public.claim_email_batch(int) from public, anon, authenticated;
grant execute on function public.claim_email_batch(int) to service_role;
