-- Student discount (verified with a university email + 6-digit code) and "Model for KOTARE" applications.

-- ------------------------------------------------------------------ student discount settings
alter table public.store_settings
  add column student_enabled boolean not null default true,
  add column student_percent int not null default 15 check (student_percent between 1 and 50),
  add column student_min_subtotal_pesewas int not null default 0 check (student_min_subtotal_pesewas >= 0),
  add column student_max_uses int not null default 3 check (student_max_uses between 1 and 50),
  add column student_valid_months int not null default 12 check (student_valid_months between 1 and 24);

alter table public.discount_codes drop constraint if exists discount_codes_source_check;
alter table public.discount_codes add constraint discount_codes_source_check
  check (source in ('manual', 'welcome', 'referral', 'reward', 'abandoned', 'student'));

-- Which email domains count as student email. Ghanaian universities give students their own
-- sub-domain (st.ug.edu.gh, st.knust.edu.gh ...); the plain university domain is for staff.
-- Rule used by student_domain_status(): an "allowed" row wins, a "blocked" row refuses, and any
-- other address ending in .edu.gh is accepted as a Ghanaian institution. Everything else is refused.
create table public.student_email_domains (
  domain       text primary key check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  institution  text not null check (length(institution) between 1 and 120),
  status       text not null default 'allowed' check (status in ('allowed', 'blocked')),
  created_at   timestamptz not null default now()
);
alter table public.student_email_domains enable row level security;
create policy "team reads student domains" on public.student_email_domains for select using (public.has_permission('settings'));
create policy "team edits student domains" on public.student_email_domains for all
  using (public.has_permission('settings')) with check (public.has_permission('settings'));

insert into public.student_email_domains (domain, institution, status) values
  ('st.ug.edu.gh', 'University of Ghana', 'allowed'),
  ('st.knust.edu.gh', 'KNUST', 'allowed'),
  ('stu.ucc.edu.gh', 'University of Cape Coast', 'allowed'),
  ('st.uew.edu.gh', 'University of Education, Winneba', 'allowed'),
  ('st.vvu.edu.gh', 'Valley View University', 'allowed'),
  ('jm.uesd.edu.gh', 'University of Environment and Sustainable Development', 'allowed'),
  ('gs.uesd.edu.gh', 'University of Environment and Sustainable Development', 'allowed'),
  ('ashesi.edu.gh', 'Ashesi University', 'allowed'),
  -- staff domains of universities whose students use a separate sub-domain
  ('ug.edu.gh', 'University of Ghana (staff)', 'blocked'),
  ('staff.ug.edu.gh', 'University of Ghana (staff)', 'blocked'),
  ('knust.edu.gh', 'KNUST (staff)', 'blocked'),
  ('ucc.edu.gh', 'University of Cape Coast (staff)', 'blocked'),
  ('uew.edu.gh', 'UEW (staff)', 'blocked'),
  ('vvu.edu.gh', 'Valley View University (staff)', 'blocked'),
  ('uesd.edu.gh', 'UESD (staff)', 'blocked');

create or replace function public.student_domain_status(p_email text)
returns table (ok boolean, institution text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_domain text := lower(split_part(trim(p_email), '@', 2));
  d public.student_email_domains;
begin
  if v_domain = '' or trim(p_email) !~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return query select false, null::text; return; end if;
  select * into d from student_email_domains where domain = v_domain;
  if found then return query select d.status = 'allowed', d.institution; return; end if;
  if v_domain like '%.edu.gh' then return query select true, 'Ghanaian institution (' || v_domain || ')'; return; end if;
  return query select false, null::text;
end $$;

create table public.student_verifications (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  code_hash   text not null,
  attempts    int not null default 0,
  expires_at  timestamptz not null default now() + interval '15 minutes',
  verified_at timestamptz,
  ip_hash     text,
  created_at  timestamptz not null default now()
);
create index student_verifications_email_idx on public.student_verifications (email, created_at desc);
create index student_verifications_ip_idx on public.student_verifications (ip_hash, created_at desc);
alter table public.student_verifications enable row level security; -- server only, no policies

create table public.student_members (
  email        text primary key,
  full_name    text check (length(full_name) <= 120),
  institution  text,
  code_id      uuid references public.discount_codes (id) on delete set null,
  verified_at  timestamptz not null default now()
);
alter table public.student_members enable row level security;
create policy "team reads students" on public.student_members for select
  using (public.has_permission('settings') or public.has_permission('reports'));

-- Gives a verified student their personal code (or returns the one they already have).
create or replace function public.issue_student_code(p_email text, p_name text, p_institution text)
returns public.discount_codes language plpgsql security definer set search_path = public as $$
declare
  s public.store_settings;
  m public.student_members;
  c public.discount_codes;
  v_code text;
begin
  select * into s from store_settings limit 1;
  if not s.student_enabled then raise exception 'STUDENT_OFF'; end if;
  select * into m from student_members where email = lower(trim(p_email));
  if found and m.code_id is not null then
    select * into c from discount_codes where id = m.code_id;
    if found and c.is_active and (c.ends_at is null or c.ends_at > now()) then return c; end if;
  end if;
  loop
    v_code := 'STU-' || random_code_part(6);
    exit when not exists (select 1 from discount_codes where code = v_code);
  end loop;
  insert into discount_codes (code, description, kind, value, min_subtotal_pesewas, max_uses, once_per_customer, first_order_only, source, ends_at)
  values (v_code, 'Student code for ' || lower(trim(p_email)), 'percent', s.student_percent, s.student_min_subtotal_pesewas,
          s.student_max_uses, false, false, 'student', now() + make_interval(months => s.student_valid_months))
  returning * into c;
  insert into student_members (email, full_name, institution, code_id, verified_at)
  values (lower(trim(p_email)), nullif(trim(p_name), ''), p_institution, c.id, now())
  on conflict (email) do update set code_id = excluded.code_id, verified_at = now(),
    full_name = coalesce(excluded.full_name, student_members.full_name), institution = excluded.institution;
  return c;
end $$;

create or replace function public.save_student_settings(p_enabled boolean, p_percent int, p_min int, p_max_uses int, p_months int)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_permission('settings');
  update store_settings set student_enabled = p_enabled, student_percent = p_percent, student_min_subtotal_pesewas = p_min,
    student_max_uses = p_max_uses, student_valid_months = p_months, updated_at = now();
end $$;

revoke all on function public.student_domain_status(text) from public, anon, authenticated;
revoke all on function public.issue_student_code(text, text, text) from public, anon, authenticated;
grant execute on function public.student_domain_status(text) to service_role;
grant execute on function public.issue_student_code(text, text, text) to service_role;
revoke all on function public.save_student_settings(boolean, int, int, int, int) from public, anon;
grant execute on function public.save_student_settings(boolean, int, int, int, int) to authenticated;

-- ------------------------------------------------------------------ model applications
create table public.model_applications (
  id             uuid primary key default gen_random_uuid(),
  full_name      text not null check (length(full_name) between 2 and 120),
  email          text not null check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  phone          text not null check (length(phone) between 9 and 20),
  date_of_birth  date not null check (date_of_birth <= (current_date - interval '18 years')::date),
  city           text not null check (length(city) between 2 and 80),
  model_for      text not null check (model_for in ('women', 'men', 'both')),
  height_cm      int check (height_cm between 120 and 230),
  top_size       text check (length(top_size) <= 10),
  bottom_size    text check (length(bottom_size) <= 10),
  instagram      text check (length(instagram) <= 60),
  tiktok         text check (length(tiktok) <= 60),
  experience     text not null default 'none' check (experience in ('none', 'some', 'professional')),
  availability   text check (length(availability) <= 300),
  about          text check (length(about) <= 1000),
  photos         text[] not null default '{}' check (cardinality(photos) between 1 and 4),
  status         text not null default 'new' check (status in ('new', 'contacted', 'shortlisted', 'booked', 'declined')),
  notes          text check (length(notes) <= 2000),
  ip_hash        text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index model_applications_status_idx on public.model_applications (status, created_at desc);
create index model_applications_email_idx on public.model_applications (lower(email), created_at desc);
alter table public.model_applications enable row level security;
create policy "team reads model applications" on public.model_applications for select using (public.has_permission('design'));
create policy "team updates model applications" on public.model_applications for update
  using (public.has_permission('design')) with check (public.has_permission('design'));
create policy "team deletes model applications" on public.model_applications for delete using (public.has_permission('design'));

-- Applicant photos are private: only the server (signed links in Admin) can read them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('model-applications', 'model-applications', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- ------------------------------------------------------------------ links on the website
-- Footer column, added once.
update public.site_settings
   set theme = jsonb_set(theme, '{footer,columns}', coalesce(theme #> '{footer,columns}', '[]'::jsonb) ||
     '[{"title":"Join KOTARE","links":[{"label":"Student discount","href":"/students"},{"label":"Model for KOTARE","href":"/model"}]}]'::jsonb)
 where not coalesce(theme #> '{footer,columns}', '[]'::jsonb) @> '[{"title":"Join KOTARE"}]'::jsonb;

-- A small two-card section at the bottom of the home, women and men pages (editable in Website design).
do $$
declare
  v_section jsonb := $j${"id": "join-kotare", "type": "columns", "enabled": true, "settings": {"heading": "Join *KOTARE*", "background": "soft", "align": "center", "items": [
    {"icon": "gift", "imageUrl": "", "title": "Student? Get a discount", "text": "Verify your university email in a minute and unlock a personal student code.", "linkLabel": "Get my student code", "href": "/students"},
    {"icon": "sparkles", "imageUrl": "", "title": "Model for KOTARE", "text": "Be the face of our street shoots in Accra and around Ghana. Apply in two minutes.", "linkLabel": "Apply to model", "href": "/model"}]}}$j$::jsonb;
begin
  update public.pages set sections = sections || jsonb_build_array(v_section)
   where slug in ('home', 'women', 'men') and not sections @> '[{"id":"join-kotare"}]'::jsonb;
  update public.page_drafts d set sections = d.sections || jsonb_build_array(v_section)
    from public.pages p
   where p.id = d.page_id and p.slug in ('home', 'women', 'men') and not d.sections @> '[{"id":"join-kotare"}]'::jsonb;
end $$;
