-- =============================================================================
-- Demo catalogue so the shop isn't empty while you set up.
-- Safe to skip in production. Run AFTER the migrations.
-- Delete demo items later from Admin → Products (or archive them).
-- =============================================================================
do $$
declare
  c_ts  uuid := (select id from public.categories where slug = 't-shirts');
  c_sh  uuid := (select id from public.categories where slug = 'shirts');
  c_po  uuid := (select id from public.categories where slug = 'polos');
  c_tr  uuid := (select id from public.categories where slug = 'trousers');
  k_ess uuid := (select id from public.collections where slug = 'essentials');
  k_urb uuid := (select id from public.collections where slug = 'urban');
  k_sel uuid := (select id from public.collections where slug = 'select');
  loc   uuid := public.default_location_id();
  p     uuid;
  v     uuid;
  sz    text;
  col   record;
  n     int := 0;
begin
  -- 1. Essential tee
  insert into public.products (name, slug, description, category_id, collection_id, status, price_pesewas,
    fabric, care, fit_notes, stretch, thickness, transparency, model_info, is_featured, published_at)
  values ('Essential Crew Tee', 'essential-crew-tee',
    'A heavyweight everyday tee with a clean crew neck and a structured drape. Pre-shrunk so it keeps its shape after washing.',
    c_ts, k_ess, 'active', 8500, '100% combed cotton, 220gsm', 'Machine wash cold, inside out. Do not tumble dry.',
    'Regular fit. True to size.', 'Slight', 'Medium', 'Opaque', 'Model is 1.83m, 78kg and wears size L', true, now())
  returning id into p;
  for col in select * from (values ('Black','#0B0B0B','BLK'),('Off-white','#F4F4F4','OWH'),('Olive','#556B2F','OLV')) t(name,hex,code) loop
    foreach sz in array array['S','M','L','XL','XXL'] loop
      insert into public.product_variants (product_id, sku, color, color_hex, size, measurements, sort_order)
      values (p, 'INK-TS-001-' || col.code || '-' || sz, col.name, col.hex, sz,
        jsonb_build_object('chest_cm', 50 + 3 * array_position(array['S','M','L','XL','XXL'], sz),
                           'length_cm', 68 + 2 * array_position(array['S','M','L','XL','XXL'], sz)), n)
      returning id into v;
      insert into public.stock_movements (variant_id, location_id, movement_type, quantity, unit_cost_pesewas, note, reference_type)
      values (v, loc, 'receipt', 12, 4200, 'Opening stock (demo)', 'seed');
      n := n + 1;
    end loop;
  end loop;

  -- 2. Oversized graphic tee
  insert into public.products (name, slug, description, category_id, collection_id, status, price_pesewas, compare_at_pesewas,
    fabric, care, fit_notes, stretch, thickness, transparency, model_info, is_featured, published_at)
  values ('Reach Oversized Tee', 'reach-oversized-tee',
    'Dropped shoulders, boxy body and a soft-hand print of the INKOT reaching hand on the back.',
    c_ts, k_urb, 'active', 12000, 14000, '100% cotton, 240gsm', 'Wash cold, inside out. Do not iron on print.',
    'Oversized fit. Size down for a regular look.', 'None', 'Heavy', 'Opaque', 'Model is 1.80m and wears size M', true, now())
  returning id into p;
  foreach sz in array array['M','L','XL'] loop
    insert into public.product_variants (product_id, sku, color, color_hex, size, measurements)
    values (p, 'INK-OS-002-BLK-' || sz, 'Black', '#0B0B0B', sz, '{"chest_cm":62,"length_cm":74}') returning id into v;
    insert into public.stock_movements (variant_id, location_id, movement_type, quantity, unit_cost_pesewas, note, reference_type)
    values (v, loc, 'receipt', 8, 5500, 'Opening stock (demo)', 'seed');
  end loop;

  -- 3. Everyday polo
  insert into public.products (name, slug, description, category_id, collection_id, status, price_pesewas,
    fabric, care, fit_notes, stretch, thickness, model_info, is_featured, published_at)
  values ('Everyday Piqué Polo', 'everyday-pique-polo',
    'A breathable piqué polo that works for the office and the weekend.',
    c_po, k_ess, 'active', 13000, 'Cotton-poly piqué, 200gsm', 'Machine wash 30°C.',
    'Regular fit.', 'Slight', 'Medium', 'Model is 1.78m and wears size M', true, now())
  returning id into p;
  for col in select * from (values ('Navy','#1E3A8A','NAV'),('Black','#0B0B0B','BLK')) t(name,hex,code) loop
    foreach sz in array array['M','L','XL'] loop
      insert into public.product_variants (product_id, sku, color, color_hex, size)
      values (p, 'INK-PL-003-' || col.code || '-' || sz, col.name, col.hex, sz) returning id into v;
      insert into public.stock_movements (variant_id, location_id, movement_type, quantity, unit_cost_pesewas, note, reference_type)
      values (v, loc, 'receipt', 6, 6000, 'Opening stock (demo)', 'seed');
    end loop;
  end loop;

  -- 4. Cargo trousers
  insert into public.products (name, slug, description, category_id, collection_id, status, price_pesewas,
    fabric, care, fit_notes, stretch, thickness, model_info, is_featured, published_at)
  values ('Urban Cargo Trousers', 'urban-cargo-trousers',
    'Relaxed cargos with six pockets, an elastic back waist and adjustable ankle toggles.',
    c_tr, k_urb, 'active', 18000, 'Cotton twill with 2% elastane', 'Wash cold. Hang dry.',
    'Relaxed fit through the leg.', 'Medium', 'Medium', 'Model is 1.83m and wears size 32', true, now())
  returning id into p;
  foreach sz in array array['30','32','34','36'] loop
    insert into public.product_variants (product_id, sku, color, color_hex, size, measurements)
    values (p, 'INK-TR-004-OLV-' || sz, 'Olive', '#556B2F', sz,
      jsonb_build_object('waist_cm', sz::int * 2.54, 'inseam_cm', 78)) returning id into v;
    insert into public.stock_movements (variant_id, location_id, movement_type, quantity, unit_cost_pesewas, note, reference_type)
    values (v, loc, 'receipt', 5, 9000, 'Opening stock (demo)', 'seed');
  end loop;

  -- 5. Smart casual shirt
  insert into public.products (name, slug, description, category_id, collection_id, status, price_pesewas,
    fabric, care, fit_notes, stretch, thickness, transparency, model_info, published_at)
  values ('Select Oxford Shirt', 'select-oxford-shirt',
    'A crisp button-down Oxford for smart-casual days.',
    c_sh, k_sel, 'active', 16000, '100% cotton Oxford', 'Machine wash 30°C. Iron medium.',
    'Slim-regular fit.', 'None', 'Light', 'Opaque', 'Model is 1.83m and wears size L', now())
  returning id into p;
  foreach sz in array array['M','L','XL'] loop
    insert into public.product_variants (product_id, sku, color, color_hex, size, reorder_point)
    values (p, 'INK-SH-005-OWH-' || sz, 'Off-white', '#F4F4F4', sz, 3) returning id into v;
    insert into public.stock_movements (variant_id, location_id, movement_type, quantity, unit_cost_pesewas, note, reference_type)
    values (v, loc, 'receipt', 3, 8000, 'Opening stock (demo)', 'seed');
  end loop;

  insert into public.suppliers (name, country, channel, contact_name, notes)
  values ('Guangzhou Basics Co. (demo)', 'China', '1688', 'Ms. Lin', 'Demo supplier — replace with real details.');
end $$;
