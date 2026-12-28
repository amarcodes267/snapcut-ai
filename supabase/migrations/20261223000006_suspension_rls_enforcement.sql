-- ============================================================================
-- SnapCut AI — Migration 20261223000006: Suspension RLS Enforcement
-- ============================================================================
-- Ensures suspended users (public.users.is_active = false) cannot bypass the
-- frontend route guard by calling Supabase PostgREST directly for protected
-- uploads or API key operations. Keeps users/credits/subscriptions/transactions
-- readable to the owner so the UI can show the suspended screen & receipts.
-- Safe, non-destructive, idempotent upgrade. Depends on 20261223000001.
-- ============================================================================

begin;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and is_active = true
  );
$$;

revoke all on function public.is_active_user() from public, anon;
grant execute on function public.is_active_user() to authenticated, service_role;

-- uploads: block suspended users from reading upload URLs directly via REST
drop policy if exists "uploads_select_own_or_admin" on public.uploads;
create policy "uploads_select_own_or_admin" on public.uploads
  for select using (
    (user_id = auth.uid() and public.is_active_user())
    or public.is_admin()
  );

-- api_keys: block suspended users from listing or re-enabling keys directly via REST
drop policy if exists "api_keys_select_own_or_admin" on public.api_keys;
create policy "api_keys_select_own_or_admin" on public.api_keys
  for select using (
    (user_id = auth.uid() and public.is_active_user())
    or public.is_admin()
  );

drop policy if exists "api_keys_update_own" on public.api_keys;
create policy "api_keys_update_own" on public.api_keys
  for update using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.is_active_user());

commit;
