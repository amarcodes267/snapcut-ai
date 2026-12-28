-- ============================================================================
-- SnapCut AI — Migration 20261223000008: Atomic Webhook Rate Limiting
-- ============================================================================
-- Adds a concurrency-safe, PostgreSQL-backed fixed-window rate limiter for
-- authenticated n8n webhooks:
--   - Workflow 01 (background removal): 20 req / 60s per verified user
--   - Workflow 02 (Razorpay order):     10 req / 60s per verified user
--   - Workflow 03 (client verify):      15 req / 60s per verified user
-- Uses single-statement INSERT ... ON CONFLICT DO UPDATE (row-level atomic).
-- Safe, non-destructive, idempotent upgrade.
-- ============================================================================

begin;

create table if not exists public.webhook_rate_limits (
  bucket_key text primary key check (char_length(btrim(bucket_key)) between 3 and 200),
  window_started_at timestamptz not null default now(),
  request_count integer not null default 1 check (request_count >= 0),
  updated_at timestamptz not null default now()
);

alter table public.webhook_rate_limits enable row level security;

-- Completely inaccessible to browser clients; n8n calls via service_role RPC only
revoke select, insert, update, delete on public.webhook_rate_limits from anon, authenticated;

create or replace function public.check_webhook_rate_limit(
  p_bucket_key text,
  p_max_requests integer default 20,
  p_window_seconds integer default 60
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text := btrim(coalesce(p_bucket_key, ''));
  v_max integer := greatest(1, least(1000, coalesce(p_max_requests, 20)));
  v_win integer := greatest(1, least(3600, coalesce(p_window_seconds, 60)));
  v_now timestamptz := now();
  v_row record;
  v_retry_after integer;
begin
  if char_length(v_key) < 3 or char_length(v_key) > 200 then
    return jsonb_build_object('allowed', false, 'status', 400, 'reason', 'invalid_bucket_key');
  end if;

  -- Atomic upsert + fixed-window reset under PostgreSQL row lock
  insert into public.webhook_rate_limits (bucket_key, window_started_at, request_count, updated_at)
  values (v_key, v_now, 1, v_now)
  on conflict (bucket_key) do update
    set window_started_at = case
          when public.webhook_rate_limits.window_started_at <= v_now - make_interval(secs => v_win)
            then v_now
          else public.webhook_rate_limits.window_started_at
        end,
        request_count = case
          when public.webhook_rate_limits.window_started_at <= v_now - make_interval(secs => v_win)
            then 1
          else public.webhook_rate_limits.request_count + 1
        end,
        updated_at = v_now
  returning window_started_at, request_count
  into v_row;

  if v_row.request_count > v_max then
    v_retry_after := greatest(
      1,
      ceil(extract(epoch from ((v_row.window_started_at + make_interval(secs => v_win)) - v_now)))::integer
    );
    return jsonb_build_object(
      'allowed', false,
      'status', 429,
      'reason', 'rate_limit_exceeded',
      'limit', v_max,
      'remaining', 0,
      'retry_after_seconds', v_retry_after,
      'window_reset_at', v_row.window_started_at + make_interval(secs => v_win)
    );
  end if;

  return jsonb_build_object(
    'allowed', true,
    'status', 200,
    'limit', v_max,
    'remaining', greatest(0, v_max - v_row.request_count),
    'window_reset_at', v_row.window_started_at + make_interval(secs => v_win)
  );
end;
$$;

revoke all on function public.check_webhook_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_webhook_rate_limit(text, integer, integer) to service_role;

commit;
