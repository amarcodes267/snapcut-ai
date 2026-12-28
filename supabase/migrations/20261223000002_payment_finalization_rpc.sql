-- ============================================================================
-- SnapCut AI — Migration 20261223000002: Atomic Payment Finalization & Webhook Dedup
-- ============================================================================
-- Supports hardened n8n Workflow 03 (client verification + Razorpay S2S webhooks).
-- Safe, non-destructive, idempotent upgrade. Depends on 20261223000001.
-- ============================================================================

begin;

-- ============================================================================
-- 1. RAZORPAY WEBHOOK EVENT DEDUPLICATION TABLE (service_role writes only)
-- ============================================================================
create table if not exists public.razorpay_webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique check (char_length(btrim(event_id)) between 1 and 200),
  event_type text not null,
  razorpay_order_id text,
  razorpay_payment_id text,
  status text not null default 'received' check (status in ('received', 'processed', 'ignored', 'failed')),
  details jsonb,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_razorpay_events_order on public.razorpay_webhook_events(razorpay_order_id);

alter table public.razorpay_webhook_events enable row level security;

drop policy if exists "razorpay_events_admin_select" on public.razorpay_webhook_events;
create policy "razorpay_events_admin_select" on public.razorpay_webhook_events
  for select using (public.is_admin());

revoke insert, update, delete on public.razorpay_webhook_events from anon, authenticated;

-- ============================================================================
-- 2. RPC: ATOMIC RAZORPAY PAYMENT FINALIZATION (service_role only)
-- ============================================================================
-- Guarantees single-transaction atomicity across:
--   - webhook event deduplication (x-razorpay-event-id)
--   - optional verified user ownership check (client callback path)
--   - transaction status transition ('created' -> 'paid')
--   - idempotent credit pack grant (via credit_ledger) OR clean Pro subscription
--     transition (expiring prior active row so history is preserved and the
--     partial unique index idx_subscriptions_unique_active_pro is respected)
--   - sanitized audit logging into public.logs (no secrets or full signatures)
create or replace function public.finalize_razorpay_payment(
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_razorpay_signature text default null,
  p_verified_user_id uuid default null,
  p_event_id text default null,
  p_event_source text default 'client_callback',
  p_expected_amount_paise integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tx record;
  v_event_row_id uuid;
  v_existing_pro record;
  v_new_period_start timestamptz := now();
  v_new_period_end timestamptz;
  v_credit_res jsonb;
  v_sub_id uuid;
  v_sanitized_sig_hash text;
begin
  if nullif(btrim(coalesce(p_razorpay_order_id, '')), '') is null then
    return jsonb_build_object('ok', false, 'status', 400, 'reason', 'missing_order_id');
  end if;

  if nullif(btrim(coalesce(p_razorpay_payment_id, '')), '') is null then
    return jsonb_build_object('ok', false, 'status', 400, 'reason', 'missing_payment_id');
  end if;

  -- Deduplicate Razorpay webhook event IDs atomically
  if nullif(btrim(coalesce(p_event_id, '')), '') is not null then
    insert into public.razorpay_webhook_events (
      event_id, event_type, razorpay_order_id, razorpay_payment_id, status
    )
    values (
      btrim(p_event_id),
      'payment.captured',
      btrim(p_razorpay_order_id),
      btrim(p_razorpay_payment_id),
      'received'
    )
    on conflict (event_id) do nothing
    returning id into v_event_row_id;

    if v_event_row_id is null then
      return jsonb_build_object(
        'ok', true,
        'verified', true,
        'duplicate', true,
        'status', 200,
        'message', 'Duplicate webhook event already processed.'
      );
    end if;
  end if;

  -- Lock the transaction row to serialize concurrent callback + webhook deliveries
  select * into v_tx
  from public.transactions
  where razorpay_order_id = btrim(p_razorpay_order_id)
  for update;

  if not found then
    if v_event_row_id is not null then
      update public.razorpay_webhook_events
      set status = 'ignored', processed_at = now(), details = jsonb_build_object('reason', 'order_not_found')
      where id = v_event_row_id;
    end if;
    return jsonb_build_object('ok', false, 'status', 404, 'reason', 'transaction_not_found');
  end if;

  -- Browser callback must match the authenticated user who owns the order
  if p_verified_user_id is not null and v_tx.user_id <> p_verified_user_id then
    if v_event_row_id is not null then
      update public.razorpay_webhook_events
      set status = 'failed', processed_at = now(), details = jsonb_build_object('reason', 'user_ownership_mismatch')
      where id = v_event_row_id;
    end if;
    return jsonb_build_object('ok', false, 'status', 403, 'reason', 'order_ownership_mismatch');
  end if;

  -- Optional server-to-server amount validation (Razorpay webhook payload amount)
  if p_expected_amount_paise is not null and v_tx.amount_paise <> p_expected_amount_paise then
    insert into public.logs (user_id, source, level, event, message, metadata)
    values (
      v_tx.user_id,
      'n8n_razorpay',
      'error',
      'payment_amount_mismatch',
      format('Amount mismatch for order %s', v_tx.razorpay_order_id),
      jsonb_build_object(
        'order_id', v_tx.razorpay_order_id,
        'expected_paise', v_tx.amount_paise,
        'received_paise', p_expected_amount_paise,
        'event_source', p_event_source
      )
    );
    if v_event_row_id is not null then
      update public.razorpay_webhook_events
      set status = 'failed', processed_at = now(), details = jsonb_build_object('reason', 'amount_mismatch')
      where id = v_event_row_id;
    end if;
    return jsonb_build_object('ok', false, 'status', 400, 'reason', 'amount_mismatch');
  end if;

  -- Idempotency: if already marked paid, return success without granting twice
  if v_tx.status = 'paid' then
    if v_tx.razorpay_payment_id is not null and v_tx.razorpay_payment_id <> btrim(p_razorpay_payment_id) then
      return jsonb_build_object('ok', false, 'status', 409, 'reason', 'payment_id_conflict');
    end if;

    if v_event_row_id is not null then
      update public.razorpay_webhook_events
      set status = 'ignored', processed_at = now(), details = jsonb_build_object('reason', 'transaction_already_paid')
      where id = v_event_row_id;
    end if;

    return jsonb_build_object(
      'ok', true,
      'verified', true,
      'duplicate', true,
      'status', 200,
      'message', 'Payment already verified and fulfilled.'
    );
  end if;

  -- Reject invalid state transitions (e.g. refunded)
  if v_tx.status not in ('created', 'failed') then
    return jsonb_build_object('ok', false, 'status', 409, 'reason', 'invalid_transaction_state', 'current_state', v_tx.status);
  end if;

  -- Store SHA-256 fingerprint instead of raw HMAC signature when provided
  if nullif(btrim(coalesce(p_razorpay_signature, '')), '') is not null then
    v_sanitized_sig_hash := encode(sha256(convert_to(btrim(p_razorpay_signature), 'UTF8')), 'hex');
  end if;

  update public.transactions
  set status = 'paid',
      razorpay_payment_id = btrim(p_razorpay_payment_id),
      razorpay_signature = coalesce(v_sanitized_sig_hash, razorpay_signature),
      updated_at = now()
  where id = v_tx.id;

  -- Grant purchased entitlement atomically
  if v_tx.type = 'subscription' and v_tx.plan_or_pack_id = 'pro_monthly' then
    -- Preserve historical subscriptions: expire any currently active pro_monthly row
    -- and extend from its current_period_end if still in the future.
    select * into v_existing_pro
    from public.subscriptions
    where user_id = v_tx.user_id
      and plan_id = 'pro_monthly'
      and status = 'active'
    for update;

    if found then
      if v_existing_pro.current_period_end is not null and v_existing_pro.current_period_end > now() then
        v_new_period_end := v_existing_pro.current_period_end + interval '30 days';
      else
        v_new_period_end := v_new_period_start + interval '30 days';
      end if;

      update public.subscriptions
      set status = 'expired',
          updated_at = now()
      where id = v_existing_pro.id;
    else
      v_new_period_end := v_new_period_start + interval '30 days';
    end if;

    -- Transition existing active 'free' row to 'cancelled' to keep active status unambiguous
    update public.subscriptions
    set status = 'cancelled',
        updated_at = now()
    where user_id = v_tx.user_id
      and plan_id = 'free'
      and status = 'active';

    insert into public.subscriptions (
      user_id, plan_id, status, current_period_start, current_period_end, cancel_at_period_end
    )
    values (
      v_tx.user_id, 'pro_monthly', 'active', v_new_period_start, v_new_period_end, false
    )
    returning id into v_sub_id;

    insert into public.logs (user_id, source, level, event, message, metadata)
    values (
      v_tx.user_id,
      'n8n_razorpay',
      'info',
      'subscription_activated',
      format('Pro Monthly activated for order %s', v_tx.razorpay_order_id),
      jsonb_build_object(
        'workflow', '03-razorpay-webhook',
        'event_source', p_event_source,
        'order_id', v_tx.razorpay_order_id,
        'payment_id', btrim(p_razorpay_payment_id),
        'subscription_id', v_sub_id,
        'period_end', v_new_period_end
      )
    );
  elsif v_tx.type = 'credit_pack' then
    -- Use razorpay_order_id as ledger reference_id for extra DB-level idempotency
    v_credit_res := public.add_pack_credits(
      v_tx.user_id,
      v_tx.credits_added,
      'razorpay_order:' || v_tx.razorpay_order_id
    );

    if not coalesce((v_credit_res ->> 'ok')::boolean, false) and not coalesce((v_credit_res ->> 'duplicate')::boolean, false) then
      raise exception 'add_pack_credits failed: %', coalesce(v_credit_res ->> 'reason', 'unknown');
    end if;

    insert into public.logs (user_id, source, level, event, message, metadata)
    values (
      v_tx.user_id,
      'n8n_razorpay',
      'info',
      'credit_pack_granted',
      format('Granted %s pack credits for order %s', v_tx.credits_added, v_tx.razorpay_order_id),
      jsonb_build_object(
        'workflow', '03-razorpay-webhook',
        'event_source', p_event_source,
        'order_id', v_tx.razorpay_order_id,
        'payment_id', btrim(p_razorpay_payment_id),
        'credits_added', v_tx.credits_added,
        'pack_credits_balance', v_credit_res -> 'pack_credits'
      )
    );
  else
    return jsonb_build_object('ok', false, 'status', 400, 'reason', 'unsupported_transaction_type');
  end if;

  if v_event_row_id is not null then
    update public.razorpay_webhook_events
    set status = 'processed', processed_at = now(), details = jsonb_build_object('transaction_id', v_tx.id)
    where id = v_event_row_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'verified', true,
    'duplicate', false,
    'status', 200,
    'message', 'Payment verified and account updated.',
    'transaction_id', v_tx.id,
    'type', v_tx.type,
    'subscription_id', v_sub_id,
    'credits_result', v_credit_res
  );
end;
$$;

-- ============================================================================
-- 3. RPC: MARK RAZORPAY PAYMENT FAILED (service_role only, never overwrites paid)
-- ============================================================================
create or replace function public.mark_razorpay_payment_failed(
  p_razorpay_order_id text,
  p_razorpay_payment_id text default null,
  p_event_id text default null,
  p_error_reason text default 'payment_failed'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tx record;
  v_event_row_id uuid;
begin
  if nullif(btrim(coalesce(p_razorpay_order_id, '')), '') is null then
    return jsonb_build_object('ok', false, 'status', 400, 'reason', 'missing_order_id');
  end if;

  if nullif(btrim(coalesce(p_event_id, '')), '') is not null then
    insert into public.razorpay_webhook_events (
      event_id, event_type, razorpay_order_id, razorpay_payment_id, status
    )
    values (
      btrim(p_event_id),
      'payment.failed',
      btrim(p_razorpay_order_id),
      nullif(btrim(coalesce(p_razorpay_payment_id, '')), ''),
      'received'
    )
    on conflict (event_id) do nothing
    returning id into v_event_row_id;

    if v_event_row_id is null then
      return jsonb_build_object('ok', true, 'duplicate', true, 'status', 200);
    end if;
  end if;

  select * into v_tx
  from public.transactions
  where razorpay_order_id = btrim(p_razorpay_order_id)
  for update;

  if not found then
    if v_event_row_id is not null then
      update public.razorpay_webhook_events
      set status = 'ignored', processed_at = now(), details = jsonb_build_object('reason', 'order_not_found')
      where id = v_event_row_id;
    end if;
    return jsonb_build_object('ok', true, 'ignored', true, 'status', 200);
  end if;

  -- Never downgrade a paid or refunded transaction
  if v_tx.status = 'created' then
    update public.transactions
    set status = 'failed',
        razorpay_payment_id = coalesce(nullif(btrim(coalesce(p_razorpay_payment_id, '')), ''), razorpay_payment_id),
        updated_at = now()
    where id = v_tx.id;

    insert into public.logs (user_id, source, level, event, message, metadata)
    values (
      v_tx.user_id,
      'n8n_razorpay',
      'warn',
      'payment_failed',
      format('Payment failed for order %s', v_tx.razorpay_order_id),
      jsonb_build_object(
        'workflow', '03-razorpay-webhook',
        'order_id', v_tx.razorpay_order_id,
        'payment_id', nullif(btrim(coalesce(p_razorpay_payment_id, '')), ''),
        'reason', left(coalesce(p_error_reason, 'payment_failed'), 200)
      )
    );
  end if;

  if v_event_row_id is not null then
    update public.razorpay_webhook_events
    set status = 'processed', processed_at = now()
    where id = v_event_row_id;
  end if;

  return jsonb_build_object('ok', true, 'status', 200, 'transaction_id', v_tx.id);
end;
$$;

-- Least-privilege EXECUTE grants
revoke all on function public.finalize_razorpay_payment(text, text, text, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.finalize_razorpay_payment(text, text, text, uuid, text, text, integer) to service_role;

revoke all on function public.mark_razorpay_payment_failed(text, text, text, text) from public, anon, authenticated;
grant execute on function public.mark_razorpay_payment_failed(text, text, text, text) to service_role;

commit;
