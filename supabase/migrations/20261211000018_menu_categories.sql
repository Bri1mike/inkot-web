-- Categories used by the Women / Men dropdown menus, plus a small "Shop" dropdown.
-- Categories are shared by both departments; each product's gender decides where it shows.

insert into public.categories (name, slug, sort_order) values
  ('Tops & blouses', 'tops', 8),
  ('Singlets & vests', 'singlets', 9),
  ('Hoodies & sweatshirts', 'hoodies', 10),
  ('Jackets', 'jackets', 11),
  ('Joggers', 'joggers', 12),
  ('Jeans', 'jeans', 13),
  ('Dresses', 'dresses', 14),
  ('Skirts', 'skirts', 15),
  ('Jumpsuits & playsuits', 'jumpsuits', 16)
on conflict (slug) do nothing;

-- Nicer order: tops first, then bottoms, dresses, sets, accessories.
update public.categories c set sort_order = o.n
  from (values ('t-shirts', 1), ('tops', 2), ('shirts', 3), ('polos', 4), ('singlets', 5), ('hoodies', 6), ('jackets', 7),
               ('trousers', 8), ('joggers', 9), ('jeans', 10), ('shorts', 11), ('skirts', 12),
               ('dresses', 13), ('jumpsuits', 14), ('sets', 15), ('accessories', 16)) as o(slug, n)
 where c.slug = o.slug;
update public.categories set name = 'Co-ord sets' where slug = 'sets' and name = 'Sets';

-- Give the "Shop" menu item a dropdown (only if it doesn't have one yet).
update public.site_settings s
   set theme = jsonb_set(s.theme, '{nav}', (
     select jsonb_agg(case when item->>'href' = '/shop' and not (item ? 'children')
       then item || '{"children":[{"label":"All products","href":"/shop"},{"label":"New in","href":"/shop?sort=new"},{"label":"Best sellers","href":"/shop?sort=best"},{"label":"Shop women","href":"/women"},{"label":"Shop men","href":"/men"}]}'::jsonb
       else item end order by ord)
     from jsonb_array_elements(s.theme->'nav') with ordinality as t(item, ord)))
 where jsonb_typeof(s.theme->'nav') = 'array';
