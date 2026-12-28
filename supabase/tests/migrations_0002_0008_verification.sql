-- ============================================================================
-- SnapCut AI — Verification Suite for Migrations 0002–0008 & Complete Catalog
-- ============================================================================
-- Non-destructive verification script wrapped in BEGIN ... ROLLBACK so zero
-- test rows are persisted. Run in Supabase SQL Editor AFTER applying:
--   schema.sql (or 0001) + migrations 0002 through 0008.
-- Complements supabase/tests/security_hardening_verification.sql (0001).
-- ============================================================================

begin;

do $$
declare
  v_prev_role text := current_setting('role', true);
  v_admin_user uuid := '00000000-0000-4000-8000-000000000101';
  v_std_user   uuid := '00000000-0000-4000-8000-000000000102';
  v_susp_user  uuid := '00000000-0000-4000-8000-000000000103';
  v_upload_id  uuid := '00000000-0000-4000-8000-000000000110';
  v_table text;
  v_tables text[] := array[
    'users',
    'credits',
    'subscriptions',
    'uploads',
    'transactions',
    'api_keys',
    'credit_ledger',
    'logs',
    'razorpay_webhook_events',
    'contact_inquiries',
    'webhook_rate_limits'
  ];
  v_func text;
  v_funcs text[] := array[
    'is_admin',
    'is_pro_user',
    'is_active_user',
    'has_active_pro_subscription',
    'handle_new_user',
    'increment_download_count',
    'consume_user_credit',
    'refund_user_credit',
    'add_pack_credits',
    'track_api_key_usage',
    'finalize_razorpay_payment',
    'mark_razorpay_payment_failed',
    'mark_upload_cleanup_result',
    'purge_expired_metadata',
    'submit_contact_inquiry',
    'update_contact_email_status',
    'cancel_my_subscription',
    'expire_overdue_subscriptions',
    'check_webhook_rate_limit'
  ];
  v_rls boolean;
  v_res jsonb;
  v_err boolean;
  v_cnt integer;
begin
  -- --------------------------------------------------------------------------
  -- 1. CATALOG CHECK: All 11 tables exist with RLS enabled
  -- --------------------------------------------------------------------------
  foreach v_table in array v_tables loop
    select rowsecurity into v_rls
    from pg_tables
    where schemaname = 'public' and tablename = v_table;

    assert found, format('TABLE MISSING: public.%s', v_table);
    assert v_rls = true, format('RLS DISABLED: public.%s', v_table);
  end loop;

  -- --------------------------------------------------------------------------
  -- 2. CATALOG CHECK: All 19 expected functions exist in public
  -- --------------------------------------------------------------------------
  foreach v_func in array v_funcs loop
    assert exists (
      select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = v_func
    ), format('FUNCTION MISSING: public.%s', v_func);
  end loop;

  -- --------------------------------------------------------------------------
  -- 3. FIXTURES (rolled back at end)
  -- --------------------------------------------------------------------------
  insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_admin_user, 'verify-admin@snapcut.local', 'authenticated', 'authenticated', '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_std_user,   'verify-user@snapcut.local',  'authenticated', 'authenticated', '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_susp_user,  'verify-susp@snapcut.local',  'authenticated', 'authenticated', '{}'::jsonb, '{}'::jsonb, now(), now())
  on conflict (id) do nothing;

  update public.users set role = 'admin', is_active = true where id = v_admin_user;
  update public.users set role = 'user', is_active = false where id = v_susp_user;

  -- --------------------------------------------------------------------------
  -- 4. MIGRATION 0002: Atomic payment finalization & webhook dedup
  -- --------------------------------------------------------------------------
  insert into public.transactions (
    user_id, type, plan_or_pack_id, credits_added, amount_paise, currency, razorpay_order_id, status
  )
  values (
    v_std_user, 'credit_pack', 'pack_100', 100, 24900, 'INR', 'order_verify_pack_001', 'created'
  );

  v_res := public.finalize_razorpay_payment(
    'order_verify_pack_001', 'pay_verify_001', 'sig_dummy_value', v_std_user, 'evt_verify_001', 'razorpay_webhook', 99999
  );
  assert (v_res ->> 'ok')::boolean = false and (v_res ->> 'reason') = 'amount_mismatch',
    '0002 FAILED: amount mismatch must be rejected';

  v_res := public.finalize_razorpay_payment(
    'order_verify_pack_001', 'pay_verify_001', 'sig_dummy_value', v_std_user, 'evt_verify_002', 'razorpay_webhook', 24900
  );
  assert (v_res ->> 'ok')::boolean = true and coalesce((v_res ->> 'duplicate')::boolean, false) = false,
    '0002 FAILED: valid payment finalization should succeed';

  v_res := public.finalize_razorpay_payment(
    'order_verify_pack_001', 'pay_verify_001', 'sig_dummy_value', v_std_user, 'evt_verify_002', 'razorpay_webhook', 24900
  );
  assert (v_res ->> 'ok')::boolean = true and (v_res ->> 'duplicate')::boolean = true,
    '0002 FAILED: duplicate webhook event must be deduplicated';

  -- Ensure credit balance was granted exactly once (100, not 200)
  select pack_credits into v_cnt from public.credits where user_id = v_std_user;
  assert v_cnt = 100, format('0002 FAILED: expected pack_credits=100, got %s', v_cnt);

  -- --------------------------------------------------------------------------
  -- 5. MIGRATION 0003: Cleanup columns & 7-day retention floor
  -- --------------------------------------------------------------------------
  assert exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'uploads' and column_name in ('cleanup_attempts', 'cleanup_last_error', 'cleaned_at')
    having count(*) = 3
  ), '0003 FAILED: uploads cleanup tracking columns missing';

  v_res := public.purge_expired_metadata(3, 7, 100);
  assert (v_res ->> 'ok')::boolean = false and (v_res ->> 'reason') = 'retention_days_below_minimum_7',
    '0003 FAILED: retention floor below 7 days must be rejected';

  insert into public.uploads (
    id, user_id, original_filename, original_url, original_public_id,
    result_url, result_public_id, file_size_bytes, width, height, mime_type,
    status, expires_at
  )
  values (
    v_upload_id, v_susp_user, 'old.png',
    'https://res.cloudinary.com/demo/image/upload/snapcut-temp/inputs/old.png', 'snapcut-temp/inputs/old',
    'https://res.cloudinary.com/demo/image/upload/snapcut-temp/outputs/old.png', 'snapcut-temp/outputs/old',
    4096, 200, 200, 'image/png',
    'completed', now() - interval '2 hours'
  );

  v_res := public.mark_upload_cleanup_result(v_upload_id, 'retry', 'temporary_timeout');
  assert (v_res ->> 'ok')::boolean = true and (v_res ->> 'cleanup_attempts')::integer = 1,
    '0003 FAILED: cleanup retry counter should increment';

  -- --------------------------------------------------------------------------
  -- 6. MIGRATION 0004: Contact inquiries dedupe & rate limit
  -- --------------------------------------------------------------------------
  v_res := public.submit_contact_inquiry(
    'Priya Test', 'priya@example.com', 'Hello Support', 'Testing contact inquiry submission flow.',
    repeat('a', 64), 'dedupe-verify-001'
  );
  assert (v_res ->> 'ok')::boolean = true and (v_res ->> 'duplicate')::boolean = false,
    '0004 FAILED: initial contact inquiry should succeed';

  v_res := public.submit_contact_inquiry(
    'Priya Test', 'priya@example.com', 'Hello Support', 'Testing contact inquiry submission flow.',
    repeat('a', 64), 'dedupe-verify-001'
  );
  assert (v_res ->> 'ok')::boolean = true and (v_res ->> 'duplicate')::boolean = true,
    '0004 FAILED: duplicate contact inquiry should be deduplicated';

  -- --------------------------------------------------------------------------
  -- 7. MIGRATION 0005: Overdue Pro expiry reverts to Free & preserves history
  -- --------------------------------------------------------------------------
  insert into public.subscriptions (user_id, plan_id, status, current_period_start, current_period_end, cancel_at_period_end)
  values (v_std_user, 'pro_monthly', 'active', now() - interval '31 days', now() - interval '1 hour', true);

  v_res := public.expire_overdue_subscriptions();
  assert (v_res ->> 'ok')::boolean = true and (v_res ->> 'cancelled_count')::integer >= 1,
    '0005 FAILED: overdue cancel_at_period_end subscription should transition to cancelled';

  assert exists (
    select 1 from public.subscriptions
    where user_id = v_std_user and plan_id = 'free' and status = 'active'
  ), '0005 FAILED: user must have active free subscription after expiry';

  -- --------------------------------------------------------------------------
  -- 8. MIGRATION 0008: Atomic webhook rate limiter
  -- --------------------------------------------------------------------------
  v_res := public.check_webhook_rate_limit('verify_bucket:user1', 2, 60);
  assert (v_res ->> 'allowed')::boolean = true, '0008 FAILED: call 1 should be allowed';
  v_res := public.check_webhook_rate_limit('verify_bucket:user1', 2, 60);
  assert (v_res ->> 'allowed')::boolean = true, '0008 FAILED: call 2 should be allowed';
  v_res := public.check_webhook_rate_limit('verify_bucket:user1', 2, 60);
  assert (v_res ->> 'allowed')::boolean = false and (v_res ->> 'status')::integer = 429,
    '0008 FAILED: call 3 should return 429';

  -- --------------------------------------------------------------------------
  -- 9. MIGRATION 0006: Suspended user blocked from reading uploads via RLS
  -- --------------------------------------------------------------------------
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_susp_user, 'role', 'authenticated')::text, true);

  select count(*) into v_cnt from public.uploads where id = v_upload_id;
  assert v_cnt = 0, '0006 FAILED: suspended user must not read uploads via REST';

  -- Contact inquiries must not be readable by ordinary authenticated users
  select count(*) into v_cnt from public.contact_inquiries;
  assert v_cnt = 0, '0004 FAILED: non-admin must not read contact_inquiries';

  -- --------------------------------------------------------------------------
  -- 10. MIGRATION 0007: Admin self-lockout RLS guard
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin_user, 'role', 'authenticated')::text, true);

  v_err := false;
  begin
    update public.users set role = 'user' where id = v_admin_user;
  exception when insufficient_privilege then
    v_err := true;
  end;
  assert v_err, '0007 FAILED: admin must not be able to demote themselves';

  v_err := false;
  begin
    update public.users set is_active = false where id = v_admin_user;
  exception when insufficient_privilege then
    v_err := true;
  end;
  assert v_err, '0007 FAILED: admin must not be able to suspend themselves';

  -- Admin CAN update another user's active flag
  update public.users set is_active = false where id = v_std_user;
  get diagnostics v_cnt = row_count;
  assert v_cnt = 1, '0007 FAILED: admin must still be able to manage other users';

  -- Backend-only RPC must remain revoked from authenticated
  v_err := false;
  begin
    perform public.check_webhook_rate_limit('verify_bucket:bypass', 10, 60);
  exception when insufficient_privilege then
    v_err := true;
  end;
  assert v_err, '0008 FAILED: authenticated must not execute check_webhook_rate_limit';

  perform set_config('role', coalesce(nullif(v_prev_role, ''), 'postgres'), true);
  raise notice 'ALL 11 TABLES, 19 FUNCTIONS & MIGRATIONS 0002-0008 ASSERTIONS PASSED.';
end;
$$;

rollback;
