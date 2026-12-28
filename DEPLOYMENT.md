# SnapCut AI — Cloud Services Setup & Deployment Guide

> **Security Rule:** Every `VITE_*` variable is bundled into public browser JavaScript.
> Private keys (`SUPABASE_SERVICE_ROLE_KEY`, Cloudinary API Secret, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) must **never** be placed in `.env`, `.env.local`, or any `VITE_*` setting. They live strictly in **n8n Cloud** (or another server-side secret store).

> **Note on Config File Location:** Frontend environment parsing and Zod validation live in [`src/lib/env.ts`](./src/lib/env.ts) (there is no `src/config/env.ts`). Type definitions live in [`src/vite-env.d.ts`](./src/vite-env.d.ts).

---

## 1. Environment Variable Matrix

### Frontend (`VITE_*` — Browser-Safe Only)

| Variable | Required | Used In | Notes |
|---|---|---|---|
| `VITE_APP_NAME` | Optional | `src/lib/env.ts` | Defaults to `SnapCut AI` |
| `VITE_APP_URL` | Optional | `src/services/auth.service.ts` | Used for Auth/OAuth/reset redirect URLs; falls back to `window.location.origin` |
| `VITE_SUPPORT_EMAIL` | Optional | `src/pages/public/ContactPage.tsx` | Defaults to `support@snapcut.ai` |
| `VITE_SUPABASE_URL` | **Required** | `src/lib/supabase.ts` | `https://<project>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | **Required** | `src/lib/supabase.ts` | Public anon/publishable key **only** |
| `VITE_CLOUDINARY_CLOUD_NAME` | **Required** | `src/services/upload.service.ts` | Cloud name from Cloudinary dashboard |
| `VITE_CLOUDINARY_UPLOAD_PRESET` | **Required** | `src/services/upload.service.ts` | Must be `snapcut_temp_unsigned` (unsigned) |
| `VITE_N8N_PROCESS_WEBHOOK_URL` | **Required** | `src/services/upload.service.ts` | Production webhook URL for Workflow `01` |
| `VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL` | **Required** | `src/services/billing.service.ts` | Production webhook URL for Workflow `02` |
| `VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL` | **Required** | `src/services/billing.service.ts` | Production webhook URL for Workflow `03` |
| `VITE_N8N_CONTACT_WEBHOOK_URL` | Optional | `src/services/contact.service.ts` | If omitted, falls back to inserting into Supabase `public.logs` |
| `VITE_RAZORPAY_KEY_ID` | **Required** | `src/services/billing.service.ts` | **Test Mode** public Key ID (`rzp_test_...`) |
| `VITE_PUBLIC_API_BASE_URL` | Optional | `src/pages/public/ApiDocsPage.tsx` | Production webhook URL for Workflow `05` |

### Server-Only (n8n Cloud Environment Variables & Credentials)

| Secret / Variable | Used In Workflow(s) | Where to Store |
|---|---|---|
| `SUPABASE_URL` | `01`, `02`, `03`, `04`, `05`, `06` | n8n Cloud Env Vars |
| `SUPABASE_ANON_KEY` | `01`, `02`, `03` | n8n Cloud Env Vars (JWT verification header) |
| `SUPABASE_SERVICE_ROLE_KEY` | `01`, `02`, `03`, `04`, `05`, `06` | n8n Cloud Env Vars (**NEVER frontend**) |
| `ALLOWED_ORIGIN` | `01`, `02`, `03`, `06` | n8n Cloud Env Vars (exact frontend origin, no `*`) |
| `CLOUDINARY_CLOUD_NAME` | `01`, `04`, `05` | n8n Cloud Global Vars |
| `CLOUDINARY_UPLOAD_PRESET` | `01`, `05` | n8n Cloud Global Vars (`snapcut_temp_unsigned`) |
| `RAZORPAY_KEY_SECRET` | `03` | n8n Cloud Env Vars (**Test or Live secret matching frontend Key ID**) |
| `RAZORPAY_WEBHOOK_SECRET` | `03` (S2S webhook `/webhook/snapcut-razorpay-events`) | n8n Cloud Env Vars |
| `CONTACT_ADMIN_EMAIL` | `06` | n8n Cloud Env Vars |
| `CONTACT_FROM_EMAIL` | `06` | n8n Cloud Env Vars |
| `CONTACT_HASH_SALT` | `06` | n8n Cloud Env Vars *(optional salt for IP hashing)* |
| `NODE_FUNCTION_ALLOW_BUILTIN` | `01`, `02`, `03`, `05`, `06` | Self-hosted n8n only: set to `crypto` |
| Razorpay Key ID + Key Secret | `02` (`Razorpay Orders API` node) | n8n HTTP Basic Auth Credential |
| Cloudinary API Key + API Secret | `04` (`Delete Assets from Cloudinary` node) | n8n HTTP Basic Auth Credential |
| SMTP Credentials | `06` (`Send Admin Email Notification` node) | n8n SMTP Credential |

---

## 2. Supabase Setup (Database + Authentication)

1. Create a new project in [Supabase Cloud](https://supabase.com/).
2. **Apply Database Schema:**
   - **Fresh database:** Open **SQL Editor → New Query**, paste [`supabase/schema.sql`](./supabase/schema.sql), execute, and then run migrations `20261223000002` through `20261223000010` in ascending order.
   - **Existing database (created before Task 01):** Run all migrations in `supabase/migrations/` (`20261223000001` through `20261223000010`) in ascending order.
   - **Verify hardening:** Run [`supabase/tests/security_hardening_verification.sql`](./supabase/tests/security_hardening_verification.sql) and [`supabase/tests/migrations_0002_0008_verification.sql`](./supabase/tests/migrations_0002_0008_verification.sql) in SQL Editor (wrapped in `BEGIN ... ROLLBACK;` — leaves zero test data).
3. **Authentication Providers:**
   - Enable **Email** (with email confirmation enabled for production).
   - *(Optional)* Enable **Google OAuth**: configure Google Cloud Console OAuth Client ID & Secret inside Supabase **Auth → Providers → Google**, and set the authorized callback URL to Supabase's provided callback URL (`https://<project>.supabase.co/auth/v1/callback`).
4. **Redirect URLs (`Auth → URL Configuration`):**
   - **Site URL:** `http://localhost:5173` (local) / `https://your-production-domain.com` (prod).
   - **Additional Redirect URLs** (add both local and production origins matching `src/services/auth.service.ts`):
     - `<APP_URL>/dashboard` (Google OAuth redirect)
     - `<APP_URL>/verify-email` (Email signup & resend verification redirect)
     - `<APP_URL>/reset-password` (Password reset recovery redirect — public route outside `ProtectedRoute`)
5. **Copy Keys:**
   - Paste **Project URL** → `VITE_SUPABASE_URL` (and n8n `SUPABASE_URL`).
   - Paste **Anon / Publishable Key** → `VITE_SUPABASE_ANON_KEY`.
   - Paste **Service Role Key** → n8n Cloud `SUPABASE_SERVICE_ROLE_KEY` **only**.
6. **Promote First Admin & Seed Logs:**
   - Sign up once in the app via Email or Google.
   - Run the admin promotion snippet from [`supabase/seed.sql`](./supabase/seed.sql):
     ```sql
     update public.users set role = 'admin' where email = 'you@yourdomain.com';
     ```
   - Optionally run the rest of `supabase/seed.sql` to populate initial health logs.

---

## 3. Cloudinary Setup (Temporary 24h Storage)

1. Create a Cloudinary account and copy your **Cloud Name** → `VITE_CLOUDINARY_CLOUD_NAME` and n8n `CLOUDINARY_CLOUD_NAME`.
2. Go to **Settings → Upload → Upload presets → Add upload preset**:
   - **Preset name:** `snapcut_temp_unsigned`
   - **Signing Mode:** `Unsigned`
   - **Folder:** `snapcut-temp` *(important: do **not** lock to `snapcut-temp/inputs` alone — the browser sends `folder=snapcut-temp/inputs` in `src/services/upload.service.ts` and n8n Workflow `01` sends `folder=snapcut-temp/outputs`)*
   - **Allowed formats:** `jpg, png, webp`
   - **Max file size:** `10 MB` (matches `UPLOAD_LIMITS.MAX_FILE_SIZE_BYTES`)
   - **Tags / Expiration:** both browser and n8n tag assets with `snapcut_temp,ttl_24h` for auditability and 24-hour deletion via Workflow `04`.
3. Store **Cloudinary API Key + API Secret** strictly inside **n8n Cloud HTTP Basic Auth credentials** for Workflow `04` (Admin API `DELETE /resources/image/upload`). Never put them in `.env` or frontend code.
4. *(Recommended)* As a safety net behind Workflow `04`, configure a Cloudinary auto-delete / Media Library cleanup rule for assets tagged `ttl_24h` older than 24–48 hours.

---

## 4. n8n Cloud Setup

Import the 6 workflow JSON files from [`n8n/cloud/`](./n8n/cloud) *(uses `$vars.*` for n8n Cloud)* or [`n8n/`](./n8n) *(for self-hosted `$env.*`)*. Activate each workflow and copy its **generated Production Webhook URL** into `.env` (never invent URLs):

| File | Trigger / Path | Frontend Env Var | Required n8n Vars / Creds | Current Status / Notes |
|---|---|---|---|---|
| `n8n/cloud/01-background-removal-workflow.json` | `POST /webhook/snapcut-process` | `VITE_N8N_PROCESS_WEBHOOK_URL` | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGIN`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET` | Hardened w/ JWT verify, rate limit, SSRF guard, Cloudinary `e_background_removal`, credit consume/refund, and `logs` writes. |
| `n8n/cloud/02-razorpay-order-workflow.json` | `POST /webhook/snapcut-create-order` | `VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL` | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGIN` + HTTP Basic Auth (`Razorpay Key ID:Secret`) | Hardened w/ JWT verify, server-side pricing catalog, and structured errors. |
| `n8n/cloud/03-razorpay-webhook-workflow.json` | `POST /webhook/snapcut-verify-payment` & `snapcut-razorpay-events` | `VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL` | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGIN`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Hardened w/ `timingSafeEqual`, raw-body S2S webhook, idempotent `finalize_razorpay_payment`. |
| `n8n/cloud/04-cleanup-24h-workflow.json` | Hourly cron (`scheduleTrigger`) | *(none — internal)* | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CLOUDINARY_CLOUD_NAME` + HTTP Basic Auth (`Cloudinary Key:Secret`) | Hardened w/ 404/partial handling, `purge_expired_metadata`, `expire_overdue_subscriptions`, `logs` writes. |
| `n8n/cloud/05-public-api-workflow.json` | `POST /webhook/v1/remove-bg` | `VITE_PUBLIC_API_BASE_URL` | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET` | Hardened 36-node B2B API pipeline: `x-api-key` SHA-256, `track_api_key_usage`, SSRF/HEAD guard, Cloudinary stage + AI, credit consume/refund. |
| `n8n/cloud/06-contact-workflow.json` | `POST /webhook/snapcut-contact` | `VITE_N8N_CONTACT_WEBHOOK_URL` *(optional)* | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CONTACT_ADMIN_EMAIL`, `CONTACT_FROM_EMAIL`, `CONTACT_HASH_SALT` (opt), `ALLOWED_ORIGIN` + n8n SMTP Credential | Ready for staging; stores inquiries in `public.contact_inquiries`, rate-limits & deduplicates, sends HTML-escaped admin email. |

---

## 5. AI Background Removal Setup (Cloudinary AI — No Extra API Key)

> **`remove.bg` retired its standalone website and self-serve API on 1 December 2026.** SnapCut AI uses **Cloudinary's built-in `e_background_removal` transformation** (already active on `vmu0fuch` — ~333 free cutouts/month on the 25-credit free plan, **zero extra API key required**).

1. Workflows `01` & `05` call `GET https://res.cloudinary.com/{{ $vars.CLOUDINARY_CLOUD_NAME }}/image/upload/e_background_removal/f_png/<public_id>.png`.
2. **Error Handling (wired in `01` & `05`):**
   - `423` (processing timeout) / `429` (rate limit) / `400` (`x-cld-error` e.g. `< 64×64px`) / `5xx`: refunds user credit once via `refund_user_credit`, logs error to `public.logs`, and returns structured HTTP status.
3. **Optional alternative providers:** Photoroom (`photoroom.com/api`) or ClipDrop (`clipdrop.co/apis`) can be swapped into `01` & `05` with zero frontend changes.

---

## 6. Razorpay Test Mode Setup

> **Keep Razorpay in TEST MODE (`rzp_test_...`)** until all integration, idempotency, and security checks pass. Do not switch to Live keys yet.

1. Create a Razorpay account and ensure the dashboard toggle is set to **Test Mode**.
2. Under **Account & Settings → API Keys**, generate a **Test Mode** Key Pair:
   - **Key ID (`rzp_test_...`)** → `VITE_RAZORPAY_KEY_ID` (safe for browser Checkout modal in `src/services/billing.service.ts`).
   - **Key Secret** → n8n Cloud `RAZORPAY_KEY_SECRET` **and** n8n HTTP Basic Auth credential on Workflow `02` (username = Key ID, password = Key Secret).
3. Under **Account & Settings → Webhooks**, create a webhook (once Workflow `03` is hardened for server-to-server payloads):
   - **Webhook URL:** your real n8n Workflow `03` Production URL (do not guess).
   - **Secret:** generate a strong random secret → store strictly in n8n Cloud as `RAZORPAY_WEBHOOK_SECRET`.
   - **Events:** `payment.captured`, `payment.failed` (and subscription events if recurring billing is enabled).
4. Confirm pricing catalog in Workflow `02` matches [`src/lib/constants.ts`](./src/lib/constants.ts):
   - `pro_monthly`: `99900` paise (₹999/mo)
   - `pack_100`: `24900` paise (₹249)
   - `pack_500`: `89900` paise (₹899)
   - `pack_2000`: `299900` paise (₹2,999)

---

## 7. Environment File Management & Security Precautions

1. Copy `.env.example` to `.env` (or run `npm run setup`) and fill real credentials locally. Use `.env.local` for local-only overrides such as `VITE_APP_URL=http://localhost:5173`.
2. Confirm Git never tracks secret files (`.gitignore` already ignores `.env`, `.env.local`, `*.local`):
   ```bash
   git ls-files .env .env.local
   ```
   This must return **no output**.
3. Run validation (loads `.env` + `.env.local`, checks URL format, detects placeholder values, and blocks forbidden `VITE_*` secret names):
   ```bash
   npm run verify:env
   ```
4. **Hosting (Vercel / Netlify):**
   - Add all `VITE_*` variables from `.env.example` in **Project Settings → Environment Variables** (never add server-only secrets there).
   - **Vercel:** [`vercel.json`](./vercel.json) configures SPA rewrites, HSTS, and Content Security Policy (if you use a custom domain or non-`*.n8n.cloud` self-hosted n8n instance, add its origin to `connect-src`).
   - **Netlify:** [`netlify.toml`](./netlify.toml) configures SPA rewrites and security headers — copy the CSP header from `vercel.json` into `netlify.toml` before deploying to Netlify.

---

## 8. Integration Verification Checklist

Run these checks in order after entering real credentials:

1. **Environment:** `npm run verify:env` exits `0` with zero secret-leak warnings and confirms `rzp_test_...`.
2. **Build:** `npm run typecheck && npm run lint && npm test && npm run build` passes cleanly.
3. **Supabase DB:** `supabase/tests/security_hardening_verification.sql` prints `ALL 10 SECURITY HARDENING ASSERTIONS PASSED.`
4. **Supabase Auth:** Email signup → verify email redirect (`/verify-email`) → login → Google OAuth (`/dashboard`) → sign out → password reset email.
5. **Cloudinary:** Upload a valid JPG/PNG/WEBP (< 10 MB, ≤ 5000×5000) in `/workspace`; confirm asset appears in `snapcut-temp/inputs` with tags `snapcut_temp,ttl_24h`.
6. **n8n `01` + Cloudinary AI:** Confirm cutout returns transparent PNG saved in `snapcut-temp/outputs`, credit decrements by 1, metadata row saved in `public.uploads`, slider renders before/after, and download increments `download_count` via `increment_download_count` RPC.
7. **Razorpay Test Mode (`02` + `03`):** Complete a Test Mode order for a credit pack and `pro_monthly`; verify `transactions.status = 'paid'`, `credits.pack_credits` updated, and active Pro subscription created (no duplicate rows).
8. **Cleanup (`04`):** Execute Workflow `04` manually against a test row with `expires_at` in the past; confirm Cloudinary assets are deleted and `uploads.status` becomes `'expired'`.
9. **Public API (`05`):** *(After Workflow `05` stub is completed)* Call `POST /webhook/v1/remove-bg` with a valid Pro key (`200`), inactive/invalid key (`401`), Free-tier key (`403`), and burst over `rate_limit_per_min` (`429`).
10. **Contact Form (`06`):** Apply migration `20261223000004_contact_inquiries.sql`, import `06-contact-workflow.json`, attach SMTP credentials (Resend/Brevo/SendGrid/Gmail SMTP), set `CONTACT_ADMIN_EMAIL` & `CONTACT_FROM_EMAIL` in n8n Cloud, submit `/contact`, and confirm row in `public.contact_inquiries` (`email_notified = true`) plus admin email received. *(When `VITE_N8N_CONTACT_WEBHOOK_URL` is unset, `contact.service.ts` falls back to write-only insert into `public.contact_inquiries`.)*

---

## 9. Environment Separation & Razorpay Live-Mode Preparation

> **Do NOT switch to Razorpay Live Mode until all staging checks pass end-to-end.**

### Environment Separation Matrix

| Setting | Development (Local) | Staging (QA) | Production (Live) |
|---|---|---|---|
| Frontend origin (`VITE_APP_URL` / `ALLOWED_ORIGIN`) | `http://localhost:5173` | Dedicated staging URL | Production custom domain (`https://...`) |
| Supabase project | Staging/dev project | Dedicated staging project | Isolated production project |
| Cloudinary folder/preset | `snapcut_temp_unsigned` (dev cloud) | Staging cloud | Production cloud |
| n8n Cloud instance | Staging workflows | Staging workflows | Separate production workspace/workflows |
| Razorpay Mode | **Test Mode (`rzp_test_...`)** | **Test Mode (`rzp_test_...`)** | **Live Mode (`rzp_live_...`)** |
| Env files | `.env` + `.env.local` (gitignored) | Hosting Preview Env Vars | Hosting Production Env Vars |

### Avoiding Test/Live Mixing
- Never pair `rzp_live_...` Key ID in the frontend with a Test Mode `RAZORPAY_KEY_SECRET` (or vice versa) — HMAC verification will fail and orders will reject.
- Maintain **separate n8n workspaces** (or distinct workflow names + secrets) for Staging vs Production.
- `npm run verify:env` warns whenever `rzp_live_` is detected and fails immediately if any private secret uses a `VITE_*` prefix.

### Production Payment Activation Checklist (Execute ONLY After Staging Sign-Off)
1. [ ] Complete Razorpay KYC and activate **Live Mode** in Razorpay Dashboard.
2. [ ] Generate **Live API Keys** (`rzp_live_...` Key ID + Key Secret).
3. [ ] In **Production n8n Cloud**:
   - Update Workflow `02` HTTP Basic Auth credential with Live Key ID + Live Key Secret.
   - Update `RAZORPAY_KEY_SECRET` with Live Key Secret.
   - Generate a **new unique** `RAZORPAY_WEBHOOK_SECRET` (different from staging) and store in n8n Cloud.
   - Set `ALLOWED_ORIGIN` to the exact HTTPS production frontend origin (no trailing slash, no `*`).
4. [ ] Register production webhook in **Razorpay Live Mode → Webhooks**:
   - URL: real Production URL of Workflow `03` `/webhook/snapcut-razorpay-events`.
   - Secret: exact `RAZORPAY_WEBHOOK_SECRET`.
   - Events: `payment.captured`, `payment.failed`.
5. [ ] In **Vercel / Netlify Production Environment Variables**:
   - Set `VITE_RAZORPAY_KEY_ID` to the **Live Key ID** (`rzp_live_...`).
   - Confirm **zero** private secrets (`SERVICE_ROLE`, `KEY_SECRET`, `WEBHOOK_SECRET`, `CLOUDINARY_API_SECRET`) exist in frontend env vars.
6. [ ] Verify `public/robots.txt` and `public/sitemap.xml` match the final production domain.
7. [ ] Redeploy frontend, run `npm run verify:env` against production config (confirming only intended `rzp_live_` warning), and execute a single low-value smoke test purchase + refund verification.

### Credential Rotation Guidance
Rotate credentials immediately if any secret is accidentally committed, logged, or shared:
- **Supabase Service Role Key:** Rotate in **Supabase → Project Settings → API**, update n8n `SUPABASE_SERVICE_ROLE_KEY`.
- **Razorpay Key Secret:** Regenerate in **Razorpay → API Keys**, update n8n Workflow `02` Basic Auth + `RAZORPAY_KEY_SECRET` (and `VITE_RAZORPAY_KEY_ID` if Key ID changes).
- **Razorpay Webhook Secret:** Regenerate in **Razorpay → Webhooks** and update n8n `RAZORPAY_WEBHOOK_SECRET`.
- **Cloudinary API Secret:** Regenerate in Cloudinary Security settings, update n8n Workflow `04` Basic Auth.
- **SMTP Password / API Key:** Revoke in email provider dashboard, update n8n Workflow `06` SMTP credential.
