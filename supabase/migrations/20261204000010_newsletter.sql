-- =============================================================================
-- INKOT — Newsletter / WhatsApp list from the page builder's signup section
-- =============================================================================
create table public.newsletter_subscribers (
  id          uuid primary key default gen_random_uuid(),
  email       text unique check (email is null or email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  phone       text unique check (phone is null or phone ~ '^0[0-9]{9}$'),
  source      text,
  user_agent  text,
  created_at  timestamptz not null default now(),
  constraint newsletter_contact check (email is not null or phone is not null)
);
create index newsletter_created_idx on public.newsletter_subscribers (created_at desc);
alter table public.newsletter_subscribers enable row level security;
-- Sign-ups are written by the server; the design and settings teams can see and remove them.
create policy "team reads subscribers" on public.newsletter_subscribers for select
  using (public.has_permission('design') or public.has_permission('settings') or public.has_permission('reports'));
create policy "team removes subscribers" on public.newsletter_subscribers for delete
  using (public.has_permission('design') or public.has_permission('settings'));
