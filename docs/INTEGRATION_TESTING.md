# SnapCut AI — Integration & E2E Testing Guide (Task 11)

> **Never run integration or E2E tests against production data.** Use a dedicated staging Supabase project, Cloudinary test folder, Razorpay **Test Mode**, and staging n8n Cloud instance.

## 1. Existing Reproducible Integration Guides

| Domain | Reference |
|---|---|
| Supabase RLS, `uploads` protection, credit refund idempotency, API key rate limits, active Pro unique index | [`supabase/tests/security_hardening_verification.sql`](../supabase/tests/security_hardening_verification.sql) *(transactional `BEGIN ... ROLLBACK`)* |
| n8n Workflows `01`–`03` (JWT auth, spoofing, Cloudinary AI refunds, Razorpay HMAC & replay idempotency) | [`n8n/TESTING.md`](../n8n/TESTING.md) *(13 scenarios)* |
| B2B Public API Workflow `05` (`x-api-key`, SSRF, `401`/`402`/`403`/`409`/`413`/`415`/`429`, concurrency) | [`n8n/PUBLIC_API_TESTING.md`](../n8n/PUBLIC_API_TESTING.md) *(15 scenarios)* |

## 2. Playwright E2E Setup (Recommended Next Step for Staging CI)

Playwright is **not yet installed** in `package.json` to avoid pulling large Chromium binaries inside the offline sandbox. When ready to run E2E in CI or locally:

```bash
npm install -D @playwright/test
npx playwright install chromium
```

### Target Main User Journey (11 Happy-Path Steps)
1. Register a new test user account (`/register` → `/verify-email` or auto-confirm in staging).
2. Log in (`/login`) and confirm redirect to `/dashboard`.
3. Verify dashboard displays `5` daily free credits.
4. Upload a valid PNG/JPG in `/workspace` (intercept or use staging Cloudinary + n8n).
5. Verify `ProcessingPipeline` advances `validating → uploading → processing → saving → completed`.
6. Verify `BeforeAfterSlider` renders both original and transparent PNG layers.
7. Click **Download PNG** and confirm download triggers.
8. Verify `uploads.download_count` incremented atomically via `increment_download_count` RPC.
9. Verify remaining credit balance decremented from `5` → `4`.
10. Complete a Razorpay **Test Mode** checkout on `/billing` or `/credits` and verify account upgrade / pack balance.
11. Log out and verify protected routes redirect back to `/login`.

### Failure Scenarios (5 Negative Paths)
1. **Invalid login** → clear error toast, stays on `/login`.
2. **Insufficient credits** (`0` remaining) → `/workspace` shows quota banner, n8n returns `402`.
3. **Invalid upload** (`.txt` or `>10 MB` or `>5000px`) → client rejects before upload.
4. **Processing failure** (mocked `502` or `< 64×64` image) → `ProcessingPipeline` marks `processing` red (earlier stages stay green), credit refunded once.
5. **Unauthorized access** (unauthenticated → `/login`, normal user → `Admin Access Required`, suspended user → `Account Suspended`).

## 3. Additional Staging Verification Checks
- **Migration order:** Apply `20261223000001` through `20261223000007` sequentially in staging Supabase SQL Editor.
- **Contact Workflow `06`:** Valid submit, missing/invalid fields, honeypot silent drop, `contact_inquiries` row creation, admin SMTP email delivery, forced SMTP failure (`email_notified = false` still saved), and duplicate suppression.
- **Cleanup Workflow `04`:** Expired temp Cloudinary assets deleted, `404`/`not_found` marked expired safely, `external:*` skipped, `cleanup_24h_executed` audit log written, overdue Pro subscriptions reverted to Free, and 7-day purge preserves `transactions`/`subscriptions`/`n8n_razorpay` logs.
