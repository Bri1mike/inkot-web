-- Rebrand INKOT -> KOTARE.
-- New orders are numbered KOT-xxxxxx. Old INK- numbers, SKUs and printed stickers keep working.

alter table public.orders alter column order_number set default ('KOT-' || nextval('public.order_number_seq'));

-- Rewrite functions that mention the old brand: customer messages and the scanner's order-number parser.
do $$
declare
  f record;
  def text;
begin
  for f in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and (p.prosrc like '%INKOT%' or p.prosrc like '%(INK-[0-9]{4,})%')
  loop
    def := pg_get_functiondef(f.oid);
    def := replace(def, 'INKOT', 'KOTARE');
    def := replace(def, '(INK-[0-9]{4,})', '((?:KOT|INK)-[0-9]{4,})');
    execute def;
  end loop;
end $$;

-- Stored brand text: theme, pages, drafts, collections, pickup points, product copy.
update public.site_settings set theme = replace(theme::text, 'INKOT', 'KOTARE')::jsonb where theme::text like '%INKOT%';
update public.pages set sections = replace(sections::text, 'INKOT', 'KOTARE')::jsonb where sections::text like '%INKOT%';
update public.pages set seo_title = replace(seo_title, 'INKOT', 'KOTARE') where seo_title like '%INKOT%';
update public.pages set seo_description = replace(seo_description, 'INKOT', 'KOTARE') where seo_description like '%INKOT%';
update public.page_drafts set sections = replace(sections::text, 'INKOT', 'KOTARE')::jsonb where sections::text like '%INKOT%';
update public.collections set name = replace(name, 'INKOT', 'KOTARE') where name like '%INKOT%';
update public.pickup_points set name = replace(name, 'INKOT', 'KOTARE') where name like '%INKOT%';
update public.products set description = replace(description, 'INKOT', 'KOTARE') where description like '%INKOT%';
