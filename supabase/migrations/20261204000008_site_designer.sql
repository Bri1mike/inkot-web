-- =============================================================================
-- INKOT — Website designer: theme settings and section-based pages
-- =============================================================================

-- New permission for operators who manage the website design.
alter table public.profiles drop constraint profiles_permissions_valid;
alter table public.profiles add constraint profiles_permissions_valid check (
  permissions <@ array['orders','catalog','inventory','purchasing','reports','settings','team','design']::text[]
);

-- Theme: logo, colours, fonts, buttons, header/footer, editable text.
create table public.site_settings (
  id         boolean primary key default true check (id),
  theme      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
create trigger site_settings_touch before update on public.site_settings
  for each row execute function public.touch_updated_at();
alter table public.site_settings enable row level security;
create policy "public reads site settings" on public.site_settings for select using (true);
create policy "design updates site settings" on public.site_settings for update
  using (public.has_permission('design')) with check (public.has_permission('design'));
insert into public.site_settings (theme) values ('{"brand": {"name": "INKOT", "logoUrl": null, "logoHeight": 28, "faviconUrl": null}, "colors": {"primary": "#0B0B0B", "accent": "#FF6A00", "soft": "#F4F4F4", "background": "#FFFFFF", "text": "#0B0B0B"}, "typography": {"headingFont": "archivo", "bodyFont": "inter", "baseSize": 16, "headingWeight": 800, "headingUppercase": false, "headingScale": 1, "letterSpacing": "tight"}, "buttons": {"shape": "pill", "style": "solid"}, "corners": "rounded", "announcement": {"enabled": true, "text": "Nationwide delivery across Ghana · Pay with MoMo or card", "href": ""}, "nav": [{"label": "New in", "href": "/shop?sort=new"}, {"label": "Shop", "href": "/shop"}, {"label": "Collections", "href": "/collections"}, {"label": "INKOT Create", "href": "/create", "badge": "Soon"}], "footer": {"tagline": "Style Within Reach. Affordable, contemporary fashion — seen on video, delivered across Ghana.", "columns": [{"title": "Shop", "links": [{"label": "New arrivals", "href": "/shop?sort=new"}, {"label": "All products", "href": "/shop"}, {"label": "Collections", "href": "/collections"}, {"label": "INKOT Create", "href": "/create"}]}, {"title": "Help", "links": [{"label": "Track your order", "href": "/track"}, {"label": "Size guide", "href": "/help/size-guide"}, {"label": "Delivery", "href": "/help/delivery"}, {"label": "Returns & refunds", "href": "/help/returns"}]}, {"title": "Company", "links": [{"label": "About INKOT", "href": "/help/about"}, {"label": "Terms", "href": "/help/terms"}, {"label": "Privacy", "href": "/help/privacy"}]}], "bottomText": "Secure payments by Paystack · Mobile Money · Visa · Mastercard"}, "social": {"instagram": "", "tiktok": "", "facebook": "", "x": "", "youtube": "", "whatsapp": ""}, "text": {"addToBag": "Add to bag", "deliveryLine": "Delivery across Ghana, usually 1–5 days", "paymentLine": "Secure payment with Mobile Money or card via Paystack", "videoNote": "Real video of the actual garment — not a supplier photo.", "emptyBag": "Your bag is empty.", "checkoutButton": "Checkout", "completeTheLook": "Complete the look", "shopAllTitle": "All products", "soldOut": "Sold out", "lowStock": "Only {n} left", "inStock": "In stock — ready to ship"}, "seo": {"title": "INKOT — Style Within Reach", "description": "Affordable, contemporary fashion in Ghana. See every piece on video before you buy, pay with Mobile Money or card, and get it delivered nationwide."}}'::jsonb);

-- Pages built from sections. Editing happens in page_drafts; Publish copies them live.
create table public.pages (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title            text not null,
  kind             text not null default 'page' check (kind in ('home', 'page', 'landing')),
  status           text not null default 'draft' check (status in ('draft', 'published')),
  sections         jsonb not null default '[]'::jsonb,
  seo_title        text,
  seo_description  text,
  hide_header      boolean not null default false,
  hide_footer      boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  published_at     timestamptz
);
create unique index pages_one_home on public.pages (kind) where kind = 'home';
create trigger pages_touch before update on public.pages
  for each row execute function public.touch_updated_at();
alter table public.pages enable row level security;
create policy "public reads published pages" on public.pages for select
  using (status = 'published' or public.has_permission('design'));
create policy "design manages pages" on public.pages for all
  using (public.has_permission('design')) with check (public.has_permission('design'));

-- Work-in-progress layouts, visible only to the design team (kept apart so
-- unpublished changes never leak through the public pages API).
create table public.page_drafts (
  page_id     uuid primary key references public.pages(id) on delete cascade,
  sections    jsonb not null default '[]'::jsonb,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id) default auth.uid()
);
alter table public.page_drafts enable row level security;
create policy "design manages drafts" on public.page_drafts for all
  using (public.has_permission('design')) with check (public.has_permission('design'));

-- The home page can be unpublished only by replacing it, never deleted.
create or replace function public.protect_home_page()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.kind = 'home' then raise exception 'The home page cannot be deleted'; end if;
  return old;
end $$;
create trigger pages_protect_home before delete on public.pages
  for each row execute function public.protect_home_page();
revoke execute on function public.protect_home_page() from public, anon, authenticated;

insert into public.pages (slug, title, kind, status, sections, published_at)
values ('home', 'Home page', 'home', 'published', '[{"id": "hero-1", "type": "hero", "enabled": true, "settings": {"eyebrow": "New season · Made for Ghana", "heading": "Style within *reach.*", "subheading": "Contemporary fashion at honest prices. Watch every piece on video, check the real measurements, pay with MoMo and get it delivered anywhere in Ghana.", "primaryLabel": "Shop the collection", "primaryHref": "/shop", "secondaryLabel": "Create your own", "secondaryHref": "/create", "media": "products", "imageUrl": "", "mobileImageUrl": "", "videoUrl": "", "posterUrl": "", "overlay": 45, "height": "large", "align": "left", "tone": "dark", "background": "primary"}}, {"id": "features-1", "type": "features", "enabled": true, "settings": {"items": [{"icon": "wallet", "title": "Affordable", "text": "Quality pieces priced for everyday life."}, {"icon": "eye", "title": "See it on video", "text": "Real videos of the actual garment, not edited catalogue shots."}, {"icon": "ruler", "title": "Real measurements", "text": "Garment sizes, fabric weight and what the model wears."}, {"icon": "truck", "title": "Delivered nationwide", "text": "Accra to Tamale, tracked to your door."}]}}, {"id": "products-1", "type": "product_grid", "enabled": true, "settings": {"eyebrow": "Trending now", "heading": "Picked for this week", "source": "featured", "collection": "", "category": "", "limit": 8, "columns": 4, "showViewAll": true}}, {"id": "collections-1", "type": "collections", "enabled": true, "settings": {"heading": "Shop by collection", "limit": 6}}, {"id": "create-1", "type": "image_text", "enabled": true, "settings": {"eyebrow": "INKOT Create · Coming soon", "heading": "Your imagination. Your style.", "text": "Describe a design in your own words, preview it on a tee, and we print and deliver it. No design skills needed.", "buttonLabel": "Join the waitlist", "buttonHref": "/create", "imageUrl": "/demo/oversized-black-back.jpg", "imageSide": "right", "background": "soft"}}]'::jsonb, now());

-- Media uploads: allow the design team as well as the catalogue team.
drop policy "catalog upload product media" on storage.objects;
drop policy "catalog update product media" on storage.objects;
drop policy "catalog delete product media" on storage.objects;
create policy "staff upload media" on storage.objects for insert
  with check (bucket_id = 'product-media' and (public.has_permission('catalog') or public.has_permission('design')));
create policy "staff update media" on storage.objects for update
  using (bucket_id = 'product-media' and (public.has_permission('catalog') or public.has_permission('design')));
create policy "staff delete media" on storage.objects for delete
  using (bucket_id = 'product-media' and (public.has_permission('catalog') or public.has_permission('design')));

-- Activity log
create trigger site_settings_audit after update on public.site_settings
  for each row execute function public.audit_row();
create trigger pages_audit after insert or update or delete on public.pages
  for each row execute function public.audit_row();
