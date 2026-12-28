-- ============================================================================
-- SnapCut AI — Migration 20261223000001: Supabase Database Security Hardening
-- ============================================================================
-- Safe, non-destructive, idempotent upgrade for databases initialized with
-- supabase/schema.sql. Wrapped in a single transaction so partial state cannot
-- be left behind if a precondition (such as duplicate active Pro rows) fails.
--
-- Pre-flight check if you suspect existing duplicate active Pro subscriptions:
--   select user_id, count(*)
--   from public.subscriptions
--   where plan_id = 'pro_monthly' and status = 'active'
--   group by user_id
--   having count(*) > 1;
-- ============================================================================

begin;

-- ============================================================================
-- 1. CREDIT LEDGER TABLE (Immutable audit trail + idempotency enforcement)
-- ============================================================================
create table if not exists public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  entry_type text not null check (entry_type in ('consume', 'refund', 'pack_purchase', 'admin_adjustment')),
  source text not null check (source in ('daily_quota', 'pack_credits', 'pro_monthly', 'razorpay_pack', 'admin')),
  amount integer not null check (amount <> 0),
  reference_id text not null check (char_length(btrim(reference_id)) between 1 and 200),
  reason text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

-- Physically prevents duplicate consumes, refunds, or pack top-ups per reference_id
create unique index if not exists idx_credit_ledger_unique_event
  on public.credit_ledger (entry_type, reference_id);

create index if not exists idx_credit_ledger_user_created
  on public.credit_ledger (user_id, created_at desc);

alter table public.credit_ledger enable row level security;

drop policy if exists "credit_ledger_select_own_or_admin" on public.credit_ledger;
create policy "credit_ledger_select_own_or_admin" on public.credit_ledger
  for select using (user_id = auth.uid() or public.is_admin());

-- Writes must happen exclusively via SECURITY DEFINER RPCs / service_role
revoke insert, update, delete on public.credit_ledger from anon, authenticated;

-- ============================================================================
-- 2. API KEYS RATE-LIMIT WINDOW COLUMNS (non-destructive additive columns)
-- ============================================================================
alter table public.api_keys
  add column if not exists window_started_at timestamptz not null default now();

alter table public.api_keys
  add column if not exists window_request_count integer not null default 0
  check (window_request_count >= 0);

-- ============================================================================
-- 3. ACTIVE PRO SUBSCRIPTION PARTIAL UNIQUE INDEX (preserves history)
-- ============================================================================
-- Prevents duplicate active 'pro_monthly' subscriptions for the same user while
-- keeping all historical 'cancelled', 'expired', and 'past_due' rows intact.
-- Does not conflict with the default 'free' subscription row created on signup.
create unique index if not exists idx_subscriptions_unique_active_pro
  on public.subscriptions (user_id)
  where plan_id = 'pro_monthly' and status = 'active';

-- ============================================================================
-- 4. HARDENED SECURITY DEFINER HELPER FUNCTIONS
-- ============================================================================
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and role = 'admin' and is_active = true
  );
$$;

-- For RLS policies & authenticated callers: checks current JWT user only
create or replace function public.is_pro_user()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.subscriptions s
    join public.users u on u.id = s.user_id
    where s.user_id = auth.uid()
      and u.is_active = true
      and s.plan_id = 'pro_monthly'
      and s.status = 'active'
      and (s.current_period_end is null or s.current_period_end > now())
  );
$$;

-- Backend-only helper (service_role) to check any user's active Pro eligibility
create or replace function public.has_active_pro_subscription(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.subscriptions s
    join public.users u on u.id = s.user_id
    where s.user_id = p_user_id
      and u.is_active = true
      and s.plan_id = 'pro_monthly'
      and s.status = 'active'
      and (s.current_period_end is null or s.current_period_end > now())
  );
$$;

-- Harden signup trigger (safe search_path + idempotent free subscription insert)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.users (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  insert into public.credits (user_id, daily_quota, daily_used, pack_credits)
  values (new.id, 5, 0, 0)
  on conflict (user_id) do nothing;

  if not exists (
    select 1 from public.subscriptions
    where user_id = new.id and plan_id = 'free' and status = 'active'
  ) then
    insert into public.subscriptions (user_id, plan_id, status)
    values (new.id, 'free', 'active');
  end if;

  return new;
end;
$$;

-- ============================================================================
-- 5. RPC: ATOMIC DOWNLOAD COUNT INCREMENT (Authenticated Owner Only)
-- ============================================================================
create or replace function public.increment_download_count(p_upload_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_row record;
  v_status text;
  v_expires_at timestamptz;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'unauthorized');
  end if;

  if p_upload_id is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid_upload_id');
  end if;

  if not exists (
    select 1 from public.users where id = v_user_id and is_active = true
  ) then
    return jsonb_build_object('ok', false, 'reason', 'account_suspended');
  end if;

  update public.uploads
  set download_count = download_count + 1,
      last_downloaded_at = now()
  where id = p_upload_id
    and user_id = v_user_id
    and status = 'completed'
    and expires_at > now()
  returning id, download_count, last_downloaded_at
  into v_row;

  if found then
    return jsonb_build_object(
      'ok', true,
      'upload_id', v_row.id,
      'download_count', v_row.download_count,
      'last_downloaded_at', v_row.last_downloaded_at
    );
  end if;

  -- Check ownership without revealing whether another user owns this UUID
  select status, expires_at
  into v_status, v_expires_at
  from public.uploads
  where id = p_upload_id and user_id = v_user_id;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found_or_forbidden');
  end if;

  if v_status = 'expired' or v_expires_at <= now() then
    return jsonb_build_object('ok', false, 'reason', 'upload_expired');
  end if;

  return jsonb_build_object('ok', false, 'reason', 'upload_not_completed', 'status', v_status);
end;
$$;

-- ============================================================================
-- 6. RPC: ATOMIC CREDIT CONSUMPTION (service_role only, ledger-backed)
-- ============================================================================
-- Drop legacy 1-arg signature to prevent ambiguous PostgREST overloading.
-- Calling with only { p_user_id } still works via default parameter.
drop function if exists public.consume_user_credit(uuid);

create or replace function public.consume_user_credit(
  p_user_id uuid,
  p_reference_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ref text;
  v_is_pro boolean;
  v_is_active boolean;
  v_credits record;
  v_ledger_id uuid;
  v_source text;
  v_remaining integer;
begin
  if p_user_id is null then
    return jsonb_build_object('allowed', false, 'reason', 'invalid_user_id');
  end if;

  v_ref := coalesce(nullif(btrim(p_reference_id), ''), gen_random_uuid()::text);
  if char_length(v_ref) > 200 then
    return jsonb_build_object('allowed', false, 'reason', 'invalid_reference_id');
  end if;

  select is_active into v_is_active from public.users where id = p_user_id;
  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'user_not_found');
  end if;
  if not v_is_active then
    return jsonb_build_object('allowed', false, 'reason', 'account_suspended');
  end if;

  -- Lock credit row first to serialize concurrent credit operations for this user
  select * into v_credits from public.credits where user_id = p_user_id for update;
  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'credits_record_missing');
  end if;

  -- Idempotency check: reject duplicate consume for the same reference_id
  if exists (
    select 1 from public.credit_ledger
    where entry_type = 'consume' and reference_id = v_ref
  ) then
    return jsonb_build_object('allowed', false, 'duplicate', true, 'reason', 'duplicate_request', 'reference_id', v_ref);
  end if;

  v_is_pro := public.has_active_pro_subscription(p_user_id);

  -- Reset daily usage if 24h passed since last reset
  if v_credits.last_reset_at < now() - interval '24 hours' then
    update public.credits
    set daily_used = 0, last_reset_at = now(), updated_at = now()
    where user_id = p_user_id;
    v_credits.daily_used := 0;
  end if;

  if v_is_pro then
    v_source := 'pro_monthly';
    insert into public.credit_ledger (user_id, entry_type, source, amount, reference_id, reason)
    values (p_user_id, 'consume', v_source, -1, v_ref, 'ai_background_removal')
    on conflict (entry_type, reference_id) do nothing
    returning id into v_ledger_id;

    if v_ledger_id is null then
      return jsonb_build_object('allowed', false, 'duplicate', true, 'reason', 'duplicate_request', 'reference_id', v_ref);
    end if;

    update public.credits
    set total_used = total_used + 1, updated_at = now()
    where user_id = p_user_id;

    return jsonb_build_object(
      'allowed', true,
      'plan', 'pro_monthly',
      'source', v_source,
      'unlimited', true,
      'reference_id', v_ref,
      'ledger_id', v_ledger_id
    );
  end if;

  if v_credits.daily_used < v_credits.daily_quota then
    v_source := 'daily_quota';
    v_remaining := (v_credits.daily_quota - v_credits.daily_used - 1) + v_credits.pack_credits;

    insert into public.credit_ledger (user_id, entry_type, source, amount, reference_id, reason)
    values (p_user_id, 'consume', v_source, -1, v_ref, 'ai_background_removal')
    on conflict (entry_type, reference_id) do nothing
    returning id into v_ledger_id;

    if v_ledger_id is null then
      return jsonb_build_object('allowed', false, 'duplicate', true, 'reason', 'duplicate_request', 'reference_id', v_ref);
    end if;

    update public.credits
    set daily_used = daily_used + 1, total_used = total_used + 1, updated_at = now()
    where user_id = p_user_id;

    return jsonb_build_object(
      'allowed', true,
      'source', v_source,
      'remaining', v_remaining,
      'reference_id', v_ref,
      'ledger_id', v_ledger_id
    );
  end if;

  if v_credits.pack_credits > 0 then
    v_source := 'pack_credits';
    v_remaining := v_credits.pack_credits - 1;

    insert into public.credit_ledger (user_id, entry_type, source, amount, reference_id, reason)
    values (p_user_id, 'consume', v_source, -1, v_ref, 'ai_background_removal')
    on conflict (entry_type, reference_id) do nothing
    returning id into v_ledger_id;

    if v_ledger_id is null then
      return jsonb_build_object('allowed', false, 'duplicate', true, 'reason', 'duplicate_request', 'reference_id', v_ref);
    end if;

    update public.credits
    set pack_credits = pack_credits - 1, total_used = total_used + 1, updated_at = now()
    where user_id = p_user_id;

    return jsonb_build_object(
      'allowed', true,
      'source', v_source,
      'remaining', v_remaining,
      'reference_id', v_ref,
      'ledger_id', v_ledger_id
    );
  end if;

  return jsonb_build_object('allowed', false, 'reason', 'quota_exceeded', 'remaining', 0);
end;
$$;

-- ============================================================================
-- 7. RPC: ATOMIC IDEMPOTENT CREDIT REFUND (service_role only)
-- ============================================================================
create or replace function public.refund_user_credit(
  p_user_id uuid,
  p_reference_id text,
  p_source text default null,
  p_reason text default 'ai_processing_failed'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ref text;
  v_credits record;
  v_debit record;
  v_refund_ledger_id uuid;
  v_restored_to text;
begin
  if p_user_id is null then
    return jsonb_build_object('ok', false, 'refunded', false, 'reason', 'invalid_user_id');
  end if;

  v_ref := nullif(btrim(coalesce(p_reference_id, '')), '');
  if v_ref is null or char_length(v_ref) > 200 then
    return jsonb_build_object('ok', false, 'refunded', false, 'reason', 'invalid_reference_id');
  end if;

  if p_source is not null and p_source not in ('daily_quota', 'pack_credits', 'pro_monthly') then
    return jsonb_build_object('ok', false, 'refunded', false, 'reason', 'invalid_refund_source');
  end if;

  -- Serialize concurrent refunds/consumes for this user
  select * into v_credits from public.credits where user_id = p_user_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'refunded', false, 'reason', 'credits_record_missing');
  end if;

  -- Validate that a matching original debit exists and belongs to this user
  select * into v_debit
  from public.credit_ledger
  where entry_type = 'consume'
    and reference_id = v_ref;

  if not found then
    return jsonb_build_object('ok', false, 'refunded', false, 'reason', 'original_debit_not_found');
  end if;

  if v_debit.user_id <> p_user_id then
    return jsonb_build_object('ok', false, 'refunded', false, 'reason', 'user_ownership_mismatch');
  end if;

  if p_source is not null and v_debit.source <> p_source then
    return jsonb_build_object('ok', false, 'refunded', false, 'reason', 'refund_source_mismatch');
  end if;

  -- Atomically claim the unique refund slot for this reference_id
  insert into public.credit_ledger (user_id, entry_type, source, amount, reference_id, reason, metadata)
  values (
    p_user_id,
    'refund',
    v_debit.source,
    1,
    v_ref,
    coalesce(nullif(btrim(p_reason), ''), 'ai_processing_failed'),
    jsonb_build_object('original_ledger_id', v_debit.id)
  )
  on conflict (entry_type, reference_id) do nothing
  returning id into v_refund_ledger_id;

  if v_refund_ledger_id is null then
    return jsonb_build_object(
      'ok', false,
      'refunded', false,
      'duplicate', true,
      'reason', 'refund_already_processed',
      'reference_id', v_ref
    );
  end if;

  if v_debit.source = 'daily_quota' then
    -- Only decrement daily_used if the original debit occurred in the current 24h cycle
    if v_debit.created_at >= v_credits.last_reset_at then
      update public.credits
      set daily_used = greatest(0, daily_used - 1),
          total_used = greatest(0, total_used - 1),
          updated_at = now()
      where user_id = p_user_id
      returning * into v_credits;
      v_restored_to := 'daily_quota';
    else
      update public.credits
      set total_used = greatest(0, total_used - 1),
          updated_at = now()
      where user_id = p_user_id
      returning * into v_credits;
      v_restored_to := 'cycle_already_reset';
    end if;
  elsif v_debit.source = 'pack_credits' then
    update public.credits
    set pack_credits = pack_credits + 1,
        total_used = greatest(0, total_used - 1),
        updated_at = now()
    where user_id = p_user_id
    returning * into v_credits;
    v_restored_to := 'pack_credits';
  else
    -- pro_monthly is unlimited; only reverse lifetime usage counter
    update public.credits
    set total_used = greatest(0, total_used - 1),
        updated_at = now()
    where user_id = p_user_id
    returning * into v_credits;
    v_restored_to := 'pro_monthly';
  end if;

  insert into public.logs (user_id, source, level, event, message, metadata)
  values (
    p_user_id,
    'n8n_process',
    'info',
    'credit_refunded',
    format('Refunded 1 %s credit for reference %s', v_debit.source, v_ref),
    jsonb_build_object(
      'reference_id', v_ref,
      'source', v_debit.source,
      'restored_to', v_restored_to,
      'reason', coalesce(nullif(btrim(p_reason), ''), 'ai_processing_failed'),
      'refund_ledger_id', v_refund_ledger_id
    )
  );

  return jsonb_build_object(
    'ok', true,
    'refunded', true,
    'ledger_id', v_refund_ledger_id,
    'reference_id', v_ref,
    'source', v_debit.source,
    'restored_to', v_restored_to,
    'daily_used', v_credits.daily_used,
    'pack_credits', v_credits.pack_credits,
    'total_used', v_credits.total_used
  );
end;
$$;

-- ============================================================================
-- 8. RPC: ATOMIC IDEMPOTENT CREDIT PACK TOP-UP (service_role only)
-- ============================================================================
drop function if exists public.add_pack_credits(uuid, integer);

create or replace function public.add_pack_credits(
  p_user_id uuid,
  p_credits integer,
  p_reference_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ref text;
  v_ledger_id uuid;
  v_new_balance integer;
begin
  if p_user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid_user_id');
  end if;

  if p_credits is null or p_credits <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_credit_amount');
  end if;

  v_ref := coalesce(nullif(btrim(p_reference_id), ''), gen_random_uuid()::text);
  if char_length(v_ref) > 200 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_reference_id');
  end if;

  -- Lock user credit row before ledger insert/update
  perform 1 from public.credits where user_id = p_user_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'credits_record_missing');
  end if;

  insert into public.credit_ledger (user_id, entry_type, source, amount, reference_id, reason)
  values (p_user_id, 'pack_purchase', 'razorpay_pack', p_credits, v_ref, 'razorpay_credit_pack')
  on conflict (entry_type, reference_id) do nothing
  returning id into v_ledger_id;

  if v_ledger_id is null then
    return jsonb_build_object(
      'ok', false,
      'duplicate', true,
      'reason', 'credit_pack_already_granted',
      'reference_id', v_ref
    );
  end if;

  update public.credits
  set pack_credits = pack_credits + p_credits,
      updated_at = now()
  where user_id = p_user_id
  returning pack_credits into v_new_balance;

  return jsonb_build_object(
    'ok', true,
    'pack_credits', v_new_balance,
    'ledger_id', v_ledger_id,
    'reference_id', v_ref
  );
end;
$$;

-- ============================================================================
-- 9. RPC: ATOMIC API KEY VALIDATION, PRO CHECK & RATE LIMITING (service_role)
-- ============================================================================
create or replace function public.track_api_key_usage(p_key_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_hash text;
  v_key record;
  v_now timestamptz := now();
  v_window_start timestamptz;
  v_window_count integer;
  v_retry_after integer;
  v_new_total bigint;
  v_new_window integer;
begin
  v_hash := lower(btrim(coalesce(p_key_hash, '')));
  if v_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object(
      'ok', false,
      'allowed', false,
      'status', 401,
      'reason', 'invalid_api_key_format'
    );
  end if;

  -- Row-level lock serializes concurrent requests using the same API key,
  -- preventing race conditions from bypassing rate_limit_per_min.
  select * into v_key
  from public.api_keys
  where key_hash = v_hash
  for update;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'allowed', false,
      'status', 401,
      'reason', 'invalid_api_key'
    );
  end if;

  if not v_key.is_active then
    return jsonb_build_object(
      'ok', false,
      'allowed', false,
      'status', 401,
      'reason', 'api_key_inactive'
    );
  end if;

  if not exists (
    select 1 from public.users where id = v_key.user_id and is_active = true
  ) then
    return jsonb_build_object(
      'ok', false,
      'allowed', false,
      'status', 403,
      'reason', 'account_suspended'
    );
  end if;

  if not public.has_active_pro_subscription(v_key.user_id) then
    return jsonb_build_object(
      'ok', false,
      'allowed', false,
      'status', 403,
      'reason', 'pro_plan_required'
    );
  end if;

  -- Fixed 60-second window reset
  if v_key.window_started_at is null or v_key.window_started_at <= v_now - interval '1 minute' then
    v_window_start := v_now;
    v_window_count := 0;
  else
    v_window_start := v_key.window_started_at;
    v_window_count := v_key.window_request_count;
  end if;

  if v_window_count >= v_key.rate_limit_per_min then
    v_retry_after := greatest(
      1,
      ceil(extract(epoch from ((v_window_start + interval '1 minute') - v_now)))::integer
    );
    return jsonb_build_object(
      'ok', false,
      'allowed', false,
      'status', 429,
      'reason', 'rate_limit_exceeded',
      'rate_limit_per_min', v_key.rate_limit_per_min,
      'remaining_in_window', 0,
      'retry_after_seconds', v_retry_after,
      'window_reset_at', v_window_start + interval '1 minute'
    );
  end if;

  update public.api_keys
  set requests_count = requests_count + 1,
      last_used_at = v_now,
      window_started_at = v_window_start,
      window_request_count = v_window_count + 1
  where id = v_key.id
  returning requests_count, window_request_count
  into v_new_total, v_new_window;

  return jsonb_build_object(
    'ok', true,
    'allowed', true,
    'status', 200,
    'api_key_id', v_key.id,
    'user_id', v_key.user_id,
    'rate_limit_per_min', v_key.rate_limit_per_min,
    'requests_count', v_new_total,
    'remaining_in_window', greatest(0, v_key.rate_limit_per_min - v_new_window),
    'window_reset_at', v_window_start + interval '1 minute'
  );
end;
$$;

-- ============================================================================
-- 10. HARDEN ROW LEVEL SECURITY POLICIES & COLUMN-LEVEL PRIVILEGES
-- ============================================================================

-- users: prevent non-admin self-updates from altering role, is_active, or email
drop policy if exists "users_update_own_name" on public.users;
create policy "users_update_own_name" on public.users
  for update using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = (select role from public.users where id = auth.uid())
    and is_active = (select is_active from public.users where id = auth.uid())
    and email = (select email from public.users where id = auth.uid())
  );

-- uploads: remove overly permissive UPDATE policy & block direct user mutations
drop policy if exists "uploads_update_download_count" on public.uploads;
revoke insert, update, delete on public.uploads from anon, authenticated;

-- api_keys: enforce Pro-only key creation & prevent client tampering of limits/counters
drop policy if exists "api_keys_insert_own" on public.api_keys;
drop policy if exists "api_keys_insert_own_pro_only" on public.api_keys;
create policy "api_keys_insert_own_pro_only" on public.api_keys
  for insert with check (
    user_id = auth.uid()
    and public.is_pro_user()
  );

revoke insert, update on public.api_keys from anon, authenticated;
grant insert (user_id, name, key_prefix, key_hash, is_active) on public.api_keys to authenticated;
grant update (name, is_active) on public.api_keys to authenticated;

-- logs: prevent authenticated users from spoofing another user's user_id
drop policy if exists "logs_frontend_insert" on public.logs;
create policy "logs_frontend_insert" on public.logs
  for insert with check (
    source = 'frontend'
    and (user_id is null or user_id = auth.uid())
  );

-- ============================================================================
-- 11. FUNCTION EXECUTE PERMISSIONS (Least Privilege)
-- ============================================================================
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

revoke all on function public.is_pro_user() from public, anon;
grant execute on function public.is_pro_user() to authenticated, service_role;

revoke all on function public.has_active_pro_subscription(uuid) from public, anon, authenticated;
grant execute on function public.has_active_pro_subscription(uuid) to service_role;

revoke all on function public.handle_new_user() from public, anon, authenticated;

revoke all on function public.increment_download_count(uuid) from public, anon;
grant execute on function public.increment_download_count(uuid) to authenticated;

revoke all on function public.consume_user_credit(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_user_credit(uuid, text) to service_role;

revoke all on function public.refund_user_credit(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.refund_user_credit(uuid, text, text, text) to service_role;

revoke all on function public.add_pack_credits(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.add_pack_credits(uuid, integer, text) to service_role;

revoke all on function public.track_api_key_usage(text) from public, anon, authenticated;
grant execute on function public.track_api_key_usage(text) to service_role;

commit;
