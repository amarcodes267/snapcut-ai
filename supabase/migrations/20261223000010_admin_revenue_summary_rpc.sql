-- ============================================================================
-- SnapCut AI — Migration 20261223000010: Admin Revenue Summary RPC
-- ============================================================================
-- Moves paid revenue aggregation into PostgreSQL so Admin Overview & Payments
-- stay accurate past Supabase's default 1,000-row PostgREST response cap.
-- Strictly restricted to active administrators via public.is_admin().
-- Safe, non-destructive, idempotent upgrade.
-- ============================================================================

begin;

create or replace function public.get_admin_revenue_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_total_paise bigint := 0;
  v_paid_count bigint := 0;
begin
  if not public.is_admin() then
    raise exception 'admin_access_required' using errcode = '42501';
  end if;

  select
    coalesce(sum(amount_paise), 0)::bigint,
    count(*)::bigint
  into v_total_paise, v_paid_count
  from public.transactions
  where status = 'paid';

  return jsonb_build_object(
    'total_revenue_paise', v_total_paise,
    'paid_count', v_paid_count
  );
end;
$$;

revoke all on function public.get_admin_revenue_summary() from public, anon;
grant execute on function public.get_admin_revenue_summary() to authenticated, service_role;

commit;
