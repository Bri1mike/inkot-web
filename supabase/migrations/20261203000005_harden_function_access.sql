-- Lock down internal helpers flagged by the Supabase security advisor.
-- is_staff / is_admin / has_permission stay callable: Row Level Security policies use them.

alter function public.touch_updated_at() set search_path = public;
alter function public.prevent_mutation() set search_path = public;
alter function public.variant_label(text, text) set search_path = public;
alter function public.guard_stock_level_update() set search_path = public;
alter function public.guard_order_update() set search_path = public;

revoke execute on function public.apply_stock_movement() from public, anon, authenticated;
revoke execute on function public.audit_row() from public, anon, authenticated;
revoke execute on function public.guard_profile_role() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.guard_stock_level_update() from public, anon, authenticated;
revoke execute on function public.guard_order_update() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
revoke execute on function public.prevent_mutation() from public, anon, authenticated;
revoke execute on function public.default_location_id() from public, anon, authenticated;
revoke execute on function public.require_permission(text) from public, anon, authenticated;
revoke execute on function public.variant_label(text, text) from public, anon, authenticated;
