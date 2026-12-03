-- Cash-on-delivery orders are "confirmed" (stock committed) before any money is collected.
-- Kept in its own migration: a new enum value must be committed before it is used.
alter type public.order_status add value if not exists 'confirmed' after 'pending_payment';
