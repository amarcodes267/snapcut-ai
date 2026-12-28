-- ============================================================================
-- SnapCut AI — Migration 20261223000005: Subscription Cancellation & Expiry
-- ============================================================================
-- Current billing architecture: One-time 30-day Pro Monthly pass via Razorpay
-- Orders API (NOT recurring Razorpay Subscriptions API).
--
-- This migration provides:
--   1. cancel_my_subscription(p_cancel boolean): authenticated owner can
--      schedule cancellation at period end (or undo before expiry) without
--      losing paid time early and without exposing any Razorpay secret.
--   2. expire_overdue_subscriptions(): service_role scheduled RPC (called by
--      n8n hourly cron) that transitions overdue active 'pro_monthly' rows to
--      'expired' or 'cancelled', preserves all historical rows, and reverts
--      the user to an active 'free' subscription record.
--
-- Safe, non-destructive, idempotent upgrade. Depends on 20261223000001.
-- ============================================================================

begin;

-- ============================================================================
-- 1. RPC: CANCEL OR RESUME OWN PRO SUBSCRIPTION AT PERIOD END (authenticated)
-- ============================================================================
create or replace function public.cancel_my_subscription(p_cancel boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_active boolean;
  v_sub record;
  v_target boolean := coalesce(p_cancel, true);
begin
  if v_user_id is null then
    return jsonb_build_object(
      'ok', false,
      'status', 401,
      'reason', 'unauthorized',
      'message', 'Authentication required.'
    );
  end if;

  select is_active into v_is_active from public.users where id = v_user_id;
  if not found or not v_is_active then
    return jsonb_build_object(
      'ok', false,
      'status', 403,
      'reason', 'account_suspended',
      'message', 'Your account is not active.'
    );
  end if;

  -- Lock the authenticated owner's active non-expired Pro row (prevents races)
  select * into v_sub
  from public.subscriptions
  where user_id = v_user_id
    and plan_id = 'pro_monthly'
    and status = 'active'
    and (current_period_end is null or current_period_end > now())
  for update;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'status', 404,
      'reason', 'no_active_pro_subscription',
      'message', 'No active Pro Monthly pass was found for your account.'
    );
  end if;

  -- Idempotency: prevent duplicate cancellation or duplicate resume writes
  if v_sub.cancel_at_period_end = v_target then
    return jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'status', 200,
      'subscription_id', v_sub.id,
      'cancel_at_period_end', v_sub.cancel_at_period_end,
      'current_period_start', v_sub.current_period_start,
      'current_period_end', v_sub.current_period_end,
      'message', case
        when v_target then 'Cancellation at period end is already scheduled.'
        else 'Your Pro Monthly pass is already set to remain active.'
      end
    );
  end if;

  update public.subscriptions
  set cancel_at_period_end = v_target,
      updated_at = now()
  where id = v_sub.id
  returning * into v_sub;

  insert into public.logs (user_id, source, level, event, message, metadata)
  values (
    v_user_id,
    'n8n_razorpay',
    'info',
    case when v_target then 'subscription_cancel_scheduled' else 'subscription_cancel_reverted' end,
    case
      when v_target then 'User scheduled Pro Monthly pass cancellation at period end.'
      else 'User reverted scheduled cancellation of Pro Monthly pass.'
    end,
    jsonb_build_object(
      'subscription_id', v_sub.id,
      'cancel_at_period_end', v_sub.cancel_at_period_end,
      'current_period_end', v_sub.current_period_end
    )
  );

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'status', 200,
    'subscription_id', v_sub.id,
    'cancel_at_period_end', v_sub.cancel_at_period_end,
    'current_period_start', v_sub.current_period_start,
    'current_period_end', v_sub.current_period_end,
    'message', case
      when v_target then 'Pro Monthly pass will end at the close of your current paid period.'
      else 'Scheduled cancellation removed. Your Pro Monthly pass remains active.'
    end
  );
end;
$$;

-- ============================================================================
-- 2. RPC: EXPIRE OVERDUE SUBSCRIPTIONS & REVERT TO FREE (service_role only)
-- ============================================================================
-- Preserves all historical subscription rows and never removes benefits before
-- current_period_end has actually passed.
create or replace function public.expire_overdue_subscriptions()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sub record;
  v_expired_count integer := 0;
  v_cancelled_count integer := 0;
  v_reverted_count integer := 0;
  v_new_status text;
begin
  for v_sub in
    select *
    from public.subscriptions
    where plan_id = 'pro_monthly'
      and status = 'active'
      and current_period_end is not null
      and current_period_end <= now()
    for update skip locked
  loop
    v_new_status := case when v_sub.cancel_at_period_end then 'cancelled' else 'expired' end;

    update public.subscriptions
    set status = v_new_status,
        updated_at = now()
    where id = v_sub.id;

    if v_new_status = 'cancelled' then
      v_cancelled_count := v_cancelled_count + 1;
    else
      v_expired_count := v_expired_count + 1;
    end if;

    -- Ensure user cleanly reverts to an active 'free' plan row
    if not exists (
      select 1 from public.subscriptions
      where user_id = v_sub.user_id
        and plan_id = 'free'
        and status = 'active'
    ) then
      insert into public.subscriptions (user_id, plan_id, status, current_period_start, cancel_at_period_end)
      values (v_sub.user_id, 'free', 'active', now(), false);
      v_reverted_count := v_reverted_count + 1;
    end if;

    insert into public.logs (user_id, source, level, event, message, metadata)
    values (
      v_sub.user_id,
      'n8n_cleanup',
      'info',
      case when v_new_status = 'cancelled' then 'subscription_cancelled_at_period_end' else 'subscription_expired' end,
      format('Pro Monthly subscription %s moved to %s and reverted to Free.', v_sub.id, v_new_status),
      jsonb_build_object(
        'subscription_id', v_sub.id,
        'previous_period_end', v_sub.current_period_end,
        'final_status', v_new_status
      )
    );
  end loop;

  return jsonb_build_object(
    'ok', true,
    'expired_count', v_expired_count,
    'cancelled_count', v_cancelled_count,
    'reverted_to_free_count', v_reverted_count,
    'executed_at', now()
  );
end;
$$;

-- Least-privilege EXECUTE permissions
revoke all on function public.cancel_my_subscription(boolean) from public, anon;
grant execute on function public.cancel_my_subscription(boolean) to authenticated;

revoke all on function public.expire_overdue_subscriptions() from public, anon, authenticated;
grant execute on function public.expire_overdue_subscriptions() to service_role;

commit;
