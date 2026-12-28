-- ============================================================================
-- SnapCut AI — Migration 20261223000007: Admin Self-Lockout RLS Guard
-- ============================================================================
-- Authoritatively prevents an administrator from accidentally demoting their
-- own role or suspending their own account via direct PostgREST calls.
-- Admins retain full ability to manage all other user accounts.
-- Safe, non-destructive, idempotent upgrade. Depends on 20261223000001.
-- ============================================================================

begin;

drop policy if exists "users_admin_update_all" on public.users;
create policy "users_admin_update_all" on public.users
  for update
  using (public.is_admin())
  with check (
    public.is_admin()
    and (
      id <> auth.uid()
      or (role = 'admin' and is_active = true)
    )
  );

commit;
