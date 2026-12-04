-- =============================================================================
-- INKOT — Women / Men departments
--   Products and collections belong to women, men or both. Visitors choose a
--   department on the home page and browse /women or /men; the shop then shows
--   only that department (plus unisex pieces) until they return home.
-- =============================================================================
alter table public.products
  add column gender text not null default 'unisex' check (gender in ('women', 'men', 'unisex'));
create index products_gender_idx on public.products (gender) where status = 'active';

alter table public.collections
  add column gender text not null default 'all' check (gender in ('women', 'men', 'all'));

-- Department landing pages are built in the page builder like the home page.
alter table public.pages drop constraint pages_kind_check;
alter table public.pages add constraint pages_kind_check check (kind in ('home', 'page', 'landing', 'department'));
create unique index pages_one_department_each on public.pages (slug) where kind = 'department';

create or replace function public.protect_home_page()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.kind = 'home' then raise exception 'The home page cannot be deleted'; end if;
  if old.kind = 'department' then raise exception 'Department pages cannot be deleted'; end if;
  return old;
end $$;

create or replace function public.guard_page_kind()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.kind in ('home', 'department') and (new.kind is distinct from old.kind or new.slug is distinct from old.slug) then
    raise exception 'The home and department pages keep their address';
  end if;
  return new;
end $$;
create trigger pages_guard_kind before update on public.pages
  for each row execute function public.guard_page_kind();
revoke execute on function public.guard_page_kind() from public, anon, authenticated;

insert into public.pages (slug, title, kind, status, sections, published_at) values
('women', 'Women', 'department', 'published', '[
  {"id":"w-hero","type":"hero","enabled":true,"settings":{"eyebrow":"Women","heading":"Made for *her.*","subheading":"Easy pieces that work from weekday to weekend. See every item on video before you buy.","primaryLabel":"Shop women","primaryHref":"/shop","secondaryLabel":"New in","secondaryHref":"/shop?sort=new","media":"image","imageUrl":"/demo/collection-select.jpg","mobileImageUrl":"","videoUrl":"","posterUrl":"","overlay":45,"height":"medium","align":"left","tone":"dark","background":"primary"}},
  {"id":"w-new","type":"product_carousel","enabled":true,"settings":{"eyebrow":"Just landed","heading":"New for women","source":"new","collection":"","category":"","limit":10,"showViewAll":true}},
  {"id":"w-cols","type":"collections","enabled":true,"settings":{"heading":"Shop by collection","limit":6}},
  {"id":"w-feat","type":"product_grid","enabled":true,"settings":{"eyebrow":"Trending","heading":"Picked for you","source":"featured","collection":"","category":"","limit":8,"columns":4,"showViewAll":true}}
]'::jsonb, now()),
('men', 'Men', 'department', 'published', '[
  {"id":"m-hero","type":"hero","enabled":true,"settings":{"eyebrow":"Men","heading":"Built for *him.*","subheading":"Clean essentials and statement pieces at honest prices. See every item on video before you buy.","primaryLabel":"Shop men","primaryHref":"/shop","secondaryLabel":"New in","secondaryHref":"/shop?sort=new","media":"image","imageUrl":"/demo/collection-urban.jpg","mobileImageUrl":"","videoUrl":"","posterUrl":"","overlay":45,"height":"medium","align":"left","tone":"dark","background":"primary"}},
  {"id":"m-new","type":"product_carousel","enabled":true,"settings":{"eyebrow":"Just landed","heading":"New for men","source":"new","collection":"","category":"","limit":10,"showViewAll":true}},
  {"id":"m-cols","type":"collections","enabled":true,"settings":{"heading":"Shop by collection","limit":6}},
  {"id":"m-feat","type":"product_grid","enabled":true,"settings":{"eyebrow":"Trending","heading":"Picked for you","source":"featured","collection":"","category":"","limit":8,"columns":4,"showViewAll":true}}
]'::jsonb, now())
on conflict (slug) do nothing;

-- Put the Women | Men chooser at the top of the home page (live and draft), once.
update public.pages
   set sections = jsonb_build_array(jsonb_build_object('id', 'departments-1', 'type', 'departments', 'enabled', true, 'settings', jsonb_build_object(
         'heading', '', 'height', 'large',
         'womenLabel', 'Women', 'womenText', 'Shop the women''s edit', 'womenImage', '/demo/collection-select.jpg',
         'menLabel', 'Men', 'menText', 'Shop the men''s edit', 'menImage', '/demo/collection-urban.jpg',
         'overlay', 35))) || sections
 where kind = 'home' and not sections @> '[{"type":"departments"}]';
update public.page_drafts d
   set sections = jsonb_build_array(jsonb_build_object('id', 'departments-1', 'type', 'departments', 'enabled', true, 'settings', jsonb_build_object(
         'heading', '', 'height', 'large',
         'womenLabel', 'Women', 'womenText', 'Shop the women''s edit', 'womenImage', '/demo/collection-select.jpg',
         'menLabel', 'Men', 'menText', 'Shop the men''s edit', 'menImage', '/demo/collection-urban.jpg',
         'overlay', 35))) || d.sections
  from public.pages p
 where p.id = d.page_id and p.kind = 'home' and not d.sections @> '[{"type":"departments"}]';
