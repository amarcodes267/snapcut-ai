# SnapCut AI — n8n Hardened Workflows Test Plan (Task 03)

> **Status:** Static validation performed locally (JSON syntax, node/connection integrity, secret/CORS scan). **No live integration tests have been executed yet** because cloud credentials and live n8n/Supabase/Razorpay instances are not yet configured.

## Prerequisites (Staging Only — Never Production)

1. Apply [`supabase/migrations/20261223000001_security_hardening.sql`](../supabase/migrations/20261223000001_security_hardening.sql).
2. Apply [`supabase/migrations/20261223000002_payment_finalization_rpc.sql`](../supabase/migrations/20261223000002_payment_finalization_rpc.sql).
3. Import and activate Workflows `01`, `02`, and `03` in n8n Cloud with env vars:
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET`
   - `RAZORPAY_KEY_SECRET` (Test Mode), `RAZORPAY_WEBHOOK_SECRET`
   - `ALLOWED_ORIGIN` (e.g. `https://staging.snapcut.ai`)
   - `NODE_FUNCTION_ALLOW_BUILTIN=crypto` (required if self-hosted n8n)
4. Create two test users in Supabase Auth: **User A** (`TOKEN_A`, `USER_A_ID`) and **User B** (`TOKEN_B`, `USER_B_ID`).

Set shell variables (staging values only):
- `PROC_URL` = Production URL of Workflow `01` (`/webhook/snapcut-process`)
- `ORDER_URL` = Production URL of Workflow `02` (`/webhook/snapcut-create-order`)
- `VERIFY_URL` = Production URL of Workflow `03` client webhook (`/webhook/snapcut-verify-payment`)
- `RZP_EVT_URL` = Production URL of Workflow `03` S2S webhook (`/webhook/snapcut-razorpay-events`)

---

## Reproducible Test Cases (13 Scenarios)

### 1. Missing JWT (Workflows 01, 02, 03-client)
- **Request:** `POST $PROC_URL` with valid JSON body and **no** `Authorization` header.
- **Expected:** HTTP `401` `{ "code": "unauthorized" }`; `public.logs` contains `event = 'auth_failed'`; no credit deducted.
- Repeat against `$ORDER_URL` and `$VERIFY_URL`.

### 2. Invalid JWT
- **Request:** `POST $PROC_URL` with `Authorization: Bearer invalid.jwt.token`.
- **Expected:** HTTP `401` `{ "code": "unauthorized" }`; `public.logs` records `auth_failed` (token NOT logged).

### 3. Expired JWT
- **Request:** `POST $PROC_URL` (and `$ORDER_URL`) with an expired Supabase access token.
- **Expected:** Supabase `/auth/v1/user` returns non-200 → workflow responds HTTP `401`.

### 4. User ID Spoofing
- **Request:** `POST $PROC_URL` (and `$ORDER_URL`) with `Authorization: Bearer $TOKEN_A` and body `{ "user_id": "$USER_B_ID", ... }`.
- **Expected:** HTTP `401` `{ "code": "user_id_mismatch" }`; `public.logs` records `user_id_mismatch` with `user_id = $USER_A_ID`; User B's credits/orders untouched.
- Also test `POST $VERIFY_URL` with User A's JWT and a valid signature for User B's order: expect HTTP `403` `{ "error": "order_ownership_mismatch" }`.

### 5. Insufficient Credits
- **Setup:** Set User A's `credits` to `daily_used = 5, daily_quota = 5, pack_credits = 0`.
- **Request:** `POST $PROC_URL` with valid `$TOKEN_A` and valid Cloudinary `snapcut-temp/inputs/` URL.
- **Expected:** HTTP `402` `{ "code": "quota_exceeded" }`; AI processing is **not** called.

### 6. Successful Background Removal
- **Setup:** Reset User A quota to `daily_used = 0, pack_credits = 0`. Upload a sample JPG to `snapcut-temp/inputs/` on your Cloudinary cloud.
- **Request:** `POST $PROC_URL` with `$TOKEN_A` and that Cloudinary URL.
- **Expected:** HTTP `200` returning `{ upload_id, result_url, result_public_id, processing_time_ms, ai_provider, expires_at, credits_remaining }`.
- **DB Checks:** `credits.daily_used = 1`, `credit_ledger` has 1 `'consume'` row, `uploads` has 1 `'completed'` row, `logs` has `'background_removed'`.

### 7. Cloudinary AI Failure & Exactly-Once Credit Refund
- **Setup:** Temporarily supply an image smaller than 64×64px or invalid `public_id`.
- **Request:** `POST $PROC_URL` with valid `$TOKEN_A`.
- **Expected:** HTTP `502` (or `400` / `429` matching upstream status) with `{ "refunded": true }`.
- **DB Checks:** `daily_used` restored to pre-request value; `credit_ledger` has 1 `'consume'` + 1 matching `'refund'` row; `uploads` has 1 `'failed'` row with `error_message`; `logs` has `'processing_failed'` and `'credit_refunded'` (no API key logged).

### 8. Cloudinary Output Upload Failure & Credit Refund
- **Setup:** Temporarily set an invalid `CLOUDINARY_UPLOAD_PRESET` in n8n (keeping a valid image).
- **Request:** `POST $PROC_URL` with valid `$TOKEN_A`.
- **Expected:** HTTP `500` with `{ "code": "cloudinary_upload_failed", "refunded": true }`.
- **DB Checks:** `credits` restored, `credit_ledger` has matching `'refund'` row, `uploads` records `'failed'`, `logs` records `'processing_failed'`.

### 9. Invalid Razorpay Signature (Client & S2S)
- **Client:** `POST $VERIFY_URL` with `$TOKEN_A`, valid `order_...`, `pay_...`, and forged 64-hex `razorpay_signature`.
  - **Expected:** HTTP `401` `{ "verified": false, "code": "invalid_signature" }`; `transactions.status` stays `'created'`.
- **S2S:** `POST $RZP_EVT_URL` with raw JSON body and forged `x-razorpay-signature` header.
  - **Expected:** HTTP `401` `{ "received": false, "code": "invalid_webhook_signature" }`; logged in `public.logs`.

### 10. Duplicate Payment Verification (Client Replay)
- **Setup:** Complete a Test Mode order (`pack_100`) and verify via `$VERIFY_URL` once.
- **Request:** Replay the exact same `POST $VERIFY_URL` payload 2–3 times (or concurrently).
- **Expected:** First call returns HTTP `200` `{ "verified": true, "duplicate": false }`; replays return HTTP `200` `{ "verified": true, "duplicate": true }`.
- **DB Checks:** `credits.pack_credits` increased by **exactly 100** (not 200 or 300); `credit_ledger` has exactly 1 `'pack_purchase'` row for `razorpay_order:<order_id>`.

### 11. Duplicate Razorpay Webhook Delivery (S2S)
- **Setup:** Compute valid `HMAC-SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)` for a `payment.captured` event with header `x-razorpay-event-id: evt_test_001`.
- **Request:** `POST $RZP_EVT_URL` twice with the same raw body, signature, and `x-razorpay-event-id`.
- **Expected:** First call processes; second call returns HTTP `200` `{ "received": true, "duplicate": true }`.
- **DB Checks:** `razorpay_webhook_events` has exactly 1 row for `evt_test_001`; no duplicate credits or subscriptions.

### 12. Valid Payment Granting Credits Exactly Once (Client + S2S Race)
- **Setup:** Create a `pack_500` order via `$ORDER_URL` (also verify tampering `amount_paise: 1` in request body is ignored — returned order amount must still be `89900`!).
- **Request:** Fire valid `$VERIFY_URL` and valid `$RZP_EVT_URL` (`payment.captured`) **concurrently**.
- **Expected:** Both return HTTP `200`; exactly one sets `duplicate: false` and the other `duplicate: true`.
- **DB Checks:** `credits.pack_credits` increases by **exactly 500**; `transactions.status = 'paid'`; `razorpay_signature` stores SHA-256 fingerprint (not raw HMAC).

### 13. Subscription Transition Consistency
- **Setup:** User A has default active `'free'` subscription. Purchase `pro_monthly` via Test Mode (`order_1`), then purchase a second `pro_monthly` (`order_2`) to simulate renewal.
- **Expected after `order_1`:** Original `'free'` row becomes `'cancelled'`; 1 new `'pro_monthly'` row is `'active'` with `current_period_end = now() + 30d`.
- **Expected after `order_2`:** First `'pro_monthly'` row becomes `'expired'` (history preserved!); 1 new `'pro_monthly'` row is `'active'` with `current_period_end` extended by +30d from prior end date. At no point do 2 active `'pro_monthly'` rows exist (`idx_subscriptions_unique_active_pro`).
