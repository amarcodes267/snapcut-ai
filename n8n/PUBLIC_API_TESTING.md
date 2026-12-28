# SnapCut AI — B2B Public API Test Plan (Task 04)

> **Status:** Static checks performed locally (JSON syntax, node/connection integrity, TypeScript, ESLint, Vitest). **No live integration tests have been executed yet** because n8n workflows are not yet imported/published.

## Prerequisites (Staging Only)

1. Apply migrations [`20261223000001_security_hardening.sql`](../supabase/migrations/20261223000001_security_hardening.sql) and [`20261223000002_payment_finalization_rpc.sql`](../supabase/migrations/20261223000002_payment_finalization_rpc.sql).
2. Import and activate [`05-public-api-workflow.json`](./05-public-api-workflow.json) in n8n Cloud.
3. Ensure n8n Cloud Global Variables are set: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET` (and `NODE_FUNCTION_ALLOW_BUILTIN=crypto` if self-hosted).
4. Set `API_URL` to the real Production webhook URL of `/webhook/v1/remove-bg`.
5. Prepare:
   - `PRO_KEY`: active API key owned by an active `pro_monthly` user (set `rate_limit_per_min = 3` in staging for easy burst testing).
   - `REVOKED_KEY`: API key with `is_active = false`.
   - `FREE_KEY`: API key inserted via SQL for a Free-tier user (to verify backend bypass protection).

---

## 15 Reproducible Test Scenarios

1. **Valid API Key** — `POST $API_URL` with `x-api-key: $PRO_KEY` and valid public HTTPS JPG URL → HTTP `200`, `success: true`, `requests_count` incremented, `last_used_at` updated.
2. **Invalid API Key** — `x-api-key: sc_live_000000000000000000000000000000000000000000000000` → HTTP `401` `{ "success": false, "code": "invalid_api_key" }`. Missing header → HTTP `401` `{ "code": "missing_api_key" }`. Raw key never appears in `public.logs`.
3. **Revoked / Inactive API Key** — `x-api-key: $REVOKED_KEY` → HTTP `401` `{ "success": false, "code": "api_key_inactive" }`.
4. **Free User Trying to Access Pro-Only API** — `x-api-key: $FREE_KEY` → HTTP `403` `{ "success": false, "code": "pro_plan_required" }`. Also verify Free user cannot insert into `public.api_keys` directly via Supabase RLS.
5. **Rate Limit Exceeded** — Fire 4 requests in <60s with `rate_limit_per_min = 3` → first 3 succeed (`200`), 4th returns HTTP `429` `{ "success": false, "code": "rate_limit_exceeded", "retry_after_seconds": >0 }`.
6. **Invalid / Unsafe Image URL (SSRF)** — Test:
   - `http://example.com/a.jpg` → HTTP `400` (`https_required`)
   - `https://127.0.0.1/a.png` → HTTP `400` (`unsafe_image_url`)
   - `https://169.254.169.254/latest/meta-data/` → HTTP `400` (`unsafe_image_url`)
   - `https://localhost:8080/a.png` → HTTP `400` (`invalid_port` / `unsafe_image_url`)
   - `https://httpbin.org/redirect-to?url=https://127.0.0.1` → HTTP `400` (`redirect_not_allowed`)
7. **Unsupported Image Format** — Test URL ending in `.svg` / `.pdf` or returning `Content-Type: image/gif` → HTTP `415` `{ "code": "unsupported_media_type" }`.
8. **File Size Exceeded** — Test URL returning `Content-Length: 12000000` (or `file_size_bytes: 12000000`) → HTTP `413` `{ "code": "file_too_large" }`.
9. **Insufficient Credits** — Temporarily test `consume_user_credit` returning `quota_exceeded` (e.g. non-Pro test scenario or suspended account check) → HTTP `402` (`quota_exceeded`) / `403` (`account_suspended`); Cloudinary AI is not called.
10. **Successful Background Removal** — Valid `$PRO_KEY` + public HTTPS sneaker JPG → HTTP `200`, transparent PNG hosted at `result_url` under `snapcut-temp/outputs/` with tag `public_api`.
11. **AI Failure & Refund** — Supply an unprocessable/tiny (<64×64) image → HTTP `400`/`502`, `{ "success": false, "refunded": true }`, matching `'consume'` + `'refund'` entries in `public.credit_ledger`, `public.logs` records `api_processing_failed` (no secret leaked).
12. **Cloudinary Upload Failure & Refund** — Temporarily set invalid `CLOUDINARY_UPLOAD_PRESET` → HTTP `500`, `{ "success": false, "code": "cloudinary_upload_failed", "refunded": true }`, matching refund entry in `public.credit_ledger`.
13. **Successful Upload Record Creation** — Verify `public.uploads` contains row with `user_id` = API key owner, `original_public_id` starting with `snapcut-temp/inputs/`, `status = 'completed'`, `ai_provider = 'cloudinary_ai'`, valid `file_size_bytes`/`width`/`height`, and `expires_at` = +24h.
14. **Correct API Response Shape** — Verify HTTP `200` JSON contains exact keys: `success`, `upload_id`, `result_url`, `processing_time_ms`, `ai_provider`, `credits_remaining`, `unlimited`, `expires_at`.
15. **Concurrent Requests & Credit/Rate-Limit Consistency** — Fire 10 parallel requests with the same `$PRO_KEY` (`rate_limit_per_min = 3`) → DB row lock in `track_api_key_usage()` allows **exactly 3** requests (`200`) and rejects **7** (`429`); `requests_count` increases by **exactly 3**. Also fire 2 parallel requests sharing the same `x-idempotency-key` → 1 proceeds, 1 returns HTTP `409` (`duplicate_request`), and only 1 `'consume'` ledger row exists.
