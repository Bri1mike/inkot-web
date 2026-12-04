-- Demo images (served from /public/demo) and "complete the look" pairings for the demo catalogue.
-- Replace with real photos from Admin → Products / Collections.
with m(slug, url, color, view, sort_order) as (values
  ('essential-crew-tee',   '/demo/tee-black-front.jpg',      'Black',     'front', 0),
  ('essential-crew-tee',   '/demo/tee-black-back.jpg',       'Black',     'back',  1),
  ('essential-crew-tee',   '/demo/tee-offwhite-front.jpg',   'Off-white', 'front', 2),
  ('essential-crew-tee',   '/demo/tee-olive-front.jpg',      'Olive',     'front', 3),
  ('reach-oversized-tee',  '/demo/oversized-black-back.jpg', 'Black',     'back',  0),
  ('reach-oversized-tee',  '/demo/oversized-black-front.jpg','Black',     'front', 1),
  ('everyday-pique-polo',  '/demo/polo-navy-front.jpg',      'Navy',      'front', 0),
  ('everyday-pique-polo',  '/demo/polo-black-front.jpg',     'Black',     'front', 1),
  ('urban-cargo-trousers', '/demo/cargo-olive-front.jpg',    'Olive',     'front', 0),
  ('select-oxford-shirt',  '/demo/shirt-offwhite-front.jpg', 'Off-white', 'front', 0)
)
insert into public.product_media (product_id, kind, url, color, view, alt, sort_order)
select p.id, 'image', m.url, m.color, m.view, p.name || ' — ' || m.color || ' ' || m.view, m.sort_order
from m join public.products p on p.slug = m.slug
where not exists (select 1 from public.product_media x where x.product_id = p.id and x.url = m.url);

update public.collections c set image_url = '/demo/collection-' || c.slug || '.jpg'
where c.slug in ('essentials', 'urban', 'casual', 'select', 'drops') and c.image_url is null;

with r(a, b, n) as (values
  ('essential-crew-tee', 'urban-cargo-trousers', 0), ('essential-crew-tee', 'everyday-pique-polo', 1),
  ('reach-oversized-tee', 'urban-cargo-trousers', 0), ('reach-oversized-tee', 'essential-crew-tee', 1),
  ('everyday-pique-polo', 'urban-cargo-trousers', 0), ('select-oxford-shirt', 'urban-cargo-trousers', 0),
  ('urban-cargo-trousers', 'reach-oversized-tee', 0), ('urban-cargo-trousers', 'essential-crew-tee', 1)
)
insert into public.product_relations (product_id, related_id, sort_order)
select pa.id, pb.id, r.n from r
join public.products pa on pa.slug = r.a join public.products pb on pb.slug = r.b
on conflict do nothing;

-- Departments for the demo range: tees are unisex; polo, oxford shirt and cargos are menswear.
update public.products set gender = 'men' where slug in ('everyday-pique-polo', 'select-oxford-shirt', 'urban-cargo-trousers');
