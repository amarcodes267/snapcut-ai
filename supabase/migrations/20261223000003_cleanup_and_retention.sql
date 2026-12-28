-- ============================================================================
-- SnapCut AI — Migration 20261223000003: Cleanup Tracking & 7-Day Retention
-- ============================================================================
-- Supports hardened n8n Workflow 04 (24h Cloudinary cleanup + 7-day metadata
-- and routine log retention). Preserves all financial, billing, subscription,
-- credit ledger, security, and contact audit records permanently.
-- Safe, non-destructive, idempotent upgrade. Depends on 20261223000001.
-- ============================================================================

begin;

-- ============================================================================
-- 1. ADDITIVE CLEANUP TRACKING COLUMNS ON public.uploads
-- ============================================================================
alter table public.uploads
  add column if not exists cleanup_attempts integer not null default 0
  check (cleanup_attempts >= 0);

alter table public.uploads
  add column if not exists cleanup_last_error text;

alter table public.uploads
  add column if not exists cleaned_at timestamptz;

create index if not exists idx_uploads_cleanup_candidates
  on public.uploads (expires_at, cleanup_attempts)
  where status <> 'expired';

-- ============================================================================
-- 2. RPC: MARK UPLOAD CLEANUP RESULT (service_role only)
-- ============================================================================
-- Records either successful expiration or a retryable/tracked deletion failure
-- so permanently broken assets stop looping indefinitely without visibility.
create or replace function public.mark_upload_cleanup_result(
  p_upload_id uuid,
  p_status text,
  p_error text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
begin
  if p_upload_id is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid_upload_id');
  end if;

  if p_status not in ('expired', 'retry') then
    return jsonb_build_object('ok', false, 'reason', 'invalid_cleanup_status');
  end if;

  if p_status = 'expired' then
    update public.uploads
    set status = 'expired',
        cleaned_at = coalesce(cleaned_at, now()),
        cleanup_last_error = null
    where id = p_upload_id
      and expires_at <= now()
    returning id, status, cleanup_attempts, cleaned_at
    into v_row;

    if not found then
      return jsonb_build_object('ok', false, 'reason', 'upload_not_found_or_not_expired');
    end if;

    return jsonb_build_object(
      'ok', true,
      'upload_id', v_row.id,
      'status', v_row.status,
      'cleaned_at', v_row.cleaned_at
    );
  end if;

  -- Retryable/tracked failure: keep status intact and increment attempt counter
  update public.uploads
  set cleanup_attempts = cleanup_attempts + 1,
      cleanup_last_error = left(coalesce(nullif(btrim(p_error), ''), 'cloudinary_delete_failed'), 240)
  where id = p_upload_id
    and status <> 'expired'
    and expires_at <= now()
  returning id, status, cleanup_attempts, cleanup_last_error
  into v_row;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'upload_not_found_or_already_expired');
  end if;

  return jsonb_build_object(
    'ok', true,
    'upload_id', v_row.id,
    'status', v_row.status,
    'cleanup_attempts', v_row.cleanup_attempts
  );
end;
$$;

-- ============================================================================
-- 3. RPC: ATOMIC 7-DAY METADATA & ROUTINE LOG RETENTION (service_role only)
-- ============================================================================
-- Foreign-key safety verified:
--   - No table references public.uploads.
--   - Only rows with status = 'expired', expires_at < now(), and age > 7 days
--     are eligible for deletion. Active/unexpired uploads are never touched.
--   - Routine operational logs older than 7 days are pruned while STRICTLY
--     preserving:
--       * ALL n8n_razorpay billing/payment logs
--       * ALL security/auth/refund/contact audit events
--   - NEVER touches transactions, subscriptions, credit_ledger,
--     razorpay_webhook_events, api_keys, credits, or users.
create or replace function public.purge_expired_metadata(
  p_upload_retention_days integer default 7,
  p_log_retention_days integer default 7,
  p_batch_size integer default 500
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_upload_days integer := coalesce(p_upload_retention_days, 7);
  v_log_days integer := coalesce(p_log_retention_days, 7);
  v_limit integer := least(2000, greatest(1, coalesce(p_batch_size, 500)));
  v_uploads_deleted integer := 0;
  v_logs_deleted integer := 0;
  v_upload_cutoff timestamptz;
  v_log_cutoff timestamptz;
begin
  -- Enforce minimum 7-day floor to prevent accidental aggressive purges
  if v_upload_days < 7 or v_log_days < 7 then
    return jsonb_build_object(
      'ok', false,
      'reason', 'retention_days_below_minimum_7'
    );
  end if;

  v_upload_cutoff := now() - make_interval(days => v_upload_days);
  v_log_cutoff := now() - make_interval(days => v_log_days);

  -- Delete only already-expired upload metadata older than retention window
  with doomed_uploads as (
    select ctid
    from public.uploads
    where status = 'expired'
      and expires_at < now()
      and created_at < v_upload_cutoff
    order by created_at asc
    limit v_limit
    for update skip locked
  )
  delete from public.uploads u
  using doomed_uploads d
  where u.ctid = d.ctid;

  get diagnostics v_uploads_deleted = row_count;

  -- Delete only routine operational logs older than retention window;
  -- preserve billing, payment, security, refund, and contact audit logs.
  with doomed_logs as (
    select ctid
    from public.logs
    where created_at < v_log_cutoff
      and source in ('frontend', 'n8n_process', 'n8n_cleanup', 'public_api')
      and event not in (
        'contact_submission',
        'auth_failed',
        'user_id_mismatch',
        'user_id_forbidden',
        'credit_refunded',
        'missing_api_key',
        'api_key_inactive',
        'invalid_api_key',
        'pro_plan_required',
        'account_suspended'
      )
    order by created_at asc
    limit v_limit
    for update skip locked
  )
  delete from public.logs l
  using doomed_logs d
  where l.ctid = d.ctid;

  get diagnostics v_logs_deleted = row_count;

  insert into public.logs (source, level, event, message, metadata)
  values (
    'n8n_cleanup',
    'info',
    'retention_purge_completed',
    format('Purged %s expired upload records and %s routine logs.', v_uploads_deleted, v_logs_deleted),
    jsonb_build_object(
      'workflow', '04-cleanup-24h',
      'uploads_deleted', v_uploads_deleted,
      'logs_deleted', v_logs_deleted,
      'upload_retention_days', v_upload_days,
      'log_retention_days', v_log_days,
      'batch_size', v_limit
    )
  );

  return jsonb_build_object(
    'ok', true,
    'uploads_deleted', v_uploads_deleted,
    'logs_deleted', v_logs_deleted,
    'upload_retention_days', v_upload_days,
    'log_retention_days', v_log_days,
    'executed_at', now()
  );
end;
$$;

-- Least-privilege EXECUTE permissions
revoke all on function public.mark_upload_cleanup_result(uuid, text, text) from public, anon, authenticated;
grant execute on function public.mark_upload_cleanup_result(uuid, text, text) to service_role;

revoke all on function public.purge_expired_metadata(integer, integer, integer) from public, anon, authenticated;
grant execute on function public.purge_expired_metadata(integer, integer, integer) to service_role;

commit;
