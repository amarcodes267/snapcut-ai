-- ============================================================================
-- SnapCut AI — Supabase Security Hardening Verification Script
-- ============================================================================
-- Non-destructive verification suite wrapped in BEGIN ... ROLLBACK so no test
-- data is ever persisted. Run in a staging Supabase SQL Editor or local psql
-- AFTER applying supabase/migrations/20261223000001_security_hardening.sql.
-- ============================================================================

begin;

-- Setup synthetic fixtures
do $$
declare
  v_free_user uuid := '00000000-0000-4000-8000-000000000001';
  v_pro_user  uuid := '00000000-0000-4000-8000-000000000002';
  v_upload_id uuid := '00000000-0000-4000-8000-000000000010';
  v_pro_key_hash text := repeat('a', 64);
  v_inactive_hash text := repeat('b', 64);
  v_free_key_hash text := repeat('c', 64);
  v_res jsonb;
  v_err boolean;
begin
  -- Insert minimal auth.users rows (triggers handle_new_user)
  insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_free_user, 'test-free@snapcut.local', 'authenticated', 'authenticated', '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_pro_user,  'test-pro@snapcut.local',  'authenticated', 'authenticated', '{}'::jsonb, '{}'::jsonb, now(), now())
  on conflict (id) do nothing;

  -- Give Pro user an active pro_monthly subscription
  insert into public.subscriptions (user_id, plan_id, status, current_period_end)
  values (v_pro_user, 'pro_monthly', 'active', now() + interval '30 days');

  -- Give Free user a completed upload
  insert into public.uploads (
    id, user_id, original_filename, original_url, original_public_id,
    result_url, result_public_id, file_size_bytes, width, height, mime_type,
    status, expires_at
  )
  values (
    v_upload_id, v_free_user, 'shoe.png',
    'https://res.cloudinary.com/demo/image/upload/sample.jpg', 'snapcut-temp/inputs/shoe',
    'https://res.cloudinary.com/demo/image/upload/sample.png', 'snapcut-temp/outputs/shoe',
    102400, 800, 600, 'image/png',
    'completed', now() + interval '24 hours'
  );

  -- Insert test API keys as postgres/service owner
  insert into public.api_keys (user_id, name, key_prefix, key_hash, rate_limit_per_min, is_active)
  values
    (v_pro_user,  'Pro Active Key',   'sc_live_aaaa...aaaa', v_pro_key_hash, 2, true),
    (v_pro_user,  'Pro Inactive Key', 'sc_live_bbbb...bbbb', v_inactive_hash, 2, false),
    (v_free_user, 'Free Legacy Key',  'sc_live_cccc...cccc', v_free_key_hash, 2, true);

  -- --------------------------------------------------------------------------
  -- TEST 10: Duplicate active Pro subscriptions are rejected
  -- --------------------------------------------------------------------------
  v_err := false;
  begin
    insert into public.subscriptions (user_id, plan_id, status, current_period_end)
    values (v_pro_user, 'pro_monthly', 'active', now() + interval '30 days');
  exception when unique_violation then
    v_err := true;
  end;
  assert v_err, 'TEST 10 FAILED: Duplicate active pro_monthly subscription should raise unique_violation';

  -- Confirm historical cancelled/expired rows remain allowed
  insert into public.subscriptions (user_id, plan_id, status, current_period_end)
  values (v_pro_user, 'pro_monthly', 'expired', now() - interval '30 days');

  -- --------------------------------------------------------------------------
  -- TEST 4 & 5: Failed processing refund works once & duplicate refund blocked
  -- --------------------------------------------------------------------------
  -- Exhaust daily quota so consume uses pack_credits or daily_quota predictably
  update public.credits set daily_used = 0, daily_quota = 5, pack_credits = 10, total_used = 0 where user_id = v_free_user;

  v_res := public.consume_user_credit(v_free_user, 'job-fail-001');
  assert (v_res ->> 'allowed')::boolean = true, 'TEST 5 SETUP FAILED: consume_user_credit should allow';
  assert (v_res ->> 'source') = 'daily_quota', 'TEST 5 SETUP FAILED: expected daily_quota source';

  -- Cross-user refund attempt must fail
  v_res := public.refund_user_credit(v_pro_user, 'job-fail-001', 'daily_quota', 'spoof_attempt');
  assert (v_res ->> 'ok')::boolean = false and (v_res ->> 'reason') = 'user_ownership_mismatch',
    'TEST 4/5 FAILED: Cross-user refund must be rejected';

  -- Source mismatch must fail
  v_res := public.refund_user_credit(v_free_user, 'job-fail-001', 'pack_credits', 'wrong_source');
  assert (v_res ->> 'ok')::boolean = false and (v_res ->> 'reason') = 'refund_source_mismatch',
    'TEST 4/5 FAILED: Wrong refund source must be rejected';

  -- Legitimate refund succeeds
  v_res := public.refund_user_credit(v_free_user, 'job-fail-001', 'daily_quota', 'remove_bg_timeout');
  assert (v_res ->> 'ok')::boolean = true and (v_res ->> 'refunded')::boolean = true,
    'TEST 5 FAILED: Legitimate refund should succeed';
  assert (v_res ->> 'daily_used')::integer = 0 and (v_res ->> 'total_used')::integer = 0,
    'TEST 5 FAILED: Balances should be restored after refund';

  -- Duplicate refund must be blocked
  v_res := public.refund_user_credit(v_free_user, 'job-fail-001', 'daily_quota', 'duplicate_retry');
  assert (v_res ->> 'ok')::boolean = false and (v_res ->> 'duplicate')::boolean = true,
    'TEST 4 FAILED: Duplicate refund must be blocked';

  -- --------------------------------------------------------------------------
  -- TEST 6, 7, 8, 9 (backend): API key validation, rate limit, inactive, Pro
  -- --------------------------------------------------------------------------
  v_res := public.track_api_key_usage('not-a-sha256');
  assert (v_res ->> 'status')::integer = 401, 'TEST 6 FAILED: malformed hash should return 401';

  v_res := public.track_api_key_usage(repeat('f', 64));
  assert (v_res ->> 'status')::integer = 401, 'TEST 6 FAILED: unknown key should return 401';

  v_res := public.track_api_key_usage(v_inactive_hash);
  assert (v_res ->> 'status')::integer = 401 and (v_res ->> 'reason') = 'api_key_inactive',
    'TEST 8 FAILED: inactive key should return 401';

  v_res := public.track_api_key_usage(v_free_key_hash);
  assert (v_res ->> 'status')::integer = 403 and (v_res ->> 'reason') = 'pro_plan_required',
    'TEST 9 FAILED: Free user key should return 403';

  -- Rate limit = 2/min: calls 1 and 2 succeed, call 3 returns 429
  v_res := public.track_api_key_usage(v_pro_key_hash);
  assert (v_res ->> 'allowed')::boolean = true and (v_res ->> 'requests_count')::bigint = 1,
    'TEST 6 FAILED: first Pro call should pass';

  v_res := public.track_api_key_usage(v_pro_key_hash);
  assert (v_res ->> 'allowed')::boolean = true and (v_res ->> 'requests_count')::bigint = 2,
    'TEST 7 FAILED: second Pro call should pass';

  v_res := public.track_api_key_usage(v_pro_key_hash);
  assert (v_res ->> 'allowed')::boolean = false and (v_res ->> 'status')::integer = 429,
    'TEST 7 FAILED: third Pro call within 1 min should return 429';

  -- --------------------------------------------------------------------------
  -- TEST 1, 2, 3 & 9 (RLS as authenticated users)
  -- --------------------------------------------------------------------------
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_pro_user, 'role', 'authenticated')::text, true);

  -- TEST 1: User B cannot increment User A's upload
  v_res := public.increment_download_count(v_upload_id);
  assert (v_res ->> 'ok')::boolean = false and (v_res ->> 'reason') = 'not_found_or_forbidden',
    'TEST 1 FAILED: other user must not increment upload download count';

  -- TEST 2: Direct UPDATE on uploads must fail due to revoked privileges
  v_err := false;
  begin
    update public.uploads set status = 'expired' where id = v_upload_id;
  exception when insufficient_privilege then
    v_err := true;
  end;
  assert v_err, 'TEST 2 FAILED: direct UPDATE on public.uploads must be denied for authenticated';

  -- Switch to Free owner
  perform set_config('request.jwt.claims', json_build_object('sub', v_free_user, 'role', 'authenticated')::text, true);

  -- TEST 3: Owner can increment download_count atomically via RPC
  v_res := public.increment_download_count(v_upload_id);
  assert (v_res ->> 'ok')::boolean = true and (v_res ->> 'download_count')::integer = 1,
    'TEST 3 FAILED: owner download increment should return count 1';

  -- TEST 9: Free user cannot insert an API key via RLS
  v_err := false;
  begin
    insert into public.api_keys (user_id, name, key_prefix, key_hash, is_active)
    values (v_free_user, 'Bypass Attempt', 'sc_live_dddd...dddd', repeat('d', 64), true);
  exception when insufficient_privilege then
    v_err := true;
  end;
  assert v_err, 'TEST 9 FAILED: Free user must not insert API keys';

  -- Verify backend RPCs cannot be executed by authenticated users
  v_err := false;
  begin
    perform public.refund_user_credit(v_free_user, 'job-fail-001', 'daily_quota', 'direct_call');
  exception when insufficient_privilege then
    v_err := true;
  end;
  assert v_err, 'SECURITY FAILED: authenticated must not execute refund_user_credit';

  v_err := false;
  begin
    perform public.add_pack_credits(v_free_user, 9999, 'spoof-pack');
  exception when insufficient_privilege then
    v_err := true;
  end;
  assert v_err, 'SECURITY FAILED: authenticated must not execute add_pack_credits';

  -- Verify Pro user cannot tamper with rate_limit_per_min on insert
  perform set_config('request.jwt.claims', json_build_object('sub', v_pro_user, 'role', 'authenticated')::text, true);
  v_err := false;
  begin
    insert into public.api_keys (user_id, name, key_prefix, key_hash, rate_limit_per_min, is_active)
    values (v_pro_user, 'Tampered Limit', 'sc_live_eeee...eeee', repeat('e', 64), 999999, true);
  exception when insufficient_privilege then
    v_err := true;
  end;
  assert v_err, 'SECURITY FAILED: authenticated must not specify rate_limit_per_min on api_keys insert';

  raise notice 'ALL 10 SECURITY HARDENING ASSERTIONS PASSED.';
end;
$$;

rollback;
