# SnapCut AI — Environment Variable Reference

> Every variable below is verified directly against source code (`src/lib/env.ts`, `src/vite-env.d.ts`, `scripts/verify-env.mjs`, `n8n/*.json`).

---

## A. Frontend Variables (`VITE_*` — Bundled Into Browser JS)

| Variable | Referenced In | Validated By | Current `.env` / `.env.local` Status |
|---|---|---|---|
| `VITE_APP_NAME` | `src/lib/env.ts` | Zod default `'SnapCut AI'` | `CONFIGURED` (default value) |
| `VITE_APP_URL` | `src/services/auth.service.ts` | Zod `optionalUrl` + `verify-env.mjs` (optional) | `CONFIGURED` (`.env` + `.env.local` override) |
| `VITE_SUPPORT_EMAIL` | `src/pages/public/ContactPage.tsx` | Zod default `'support@snapcut.ai'` | `CONFIGURED` (default value) |
| `VITE_SUPABASE_URL` | `src/lib/supabase.ts` | Zod `optionalUrl` + `verify-env.mjs` (required) | `CONFIGURED` |
| `VITE_SUPABASE_ANON_KEY` | `src/lib/supabase.ts` | Zod `optionalString` + `verify-env.mjs` (required) | `CONFIGURED` (`sb_publishable_...`) |
| `VITE_CLOUDINARY_CLOUD_NAME` | `src/services/upload.service.ts` | Zod `optionalString` + `verify-env.mjs` (required) | `CONFIGURED` (`vmu0fuch`) |
| `VITE_CLOUDINARY_UPLOAD_PRESET` | `src/services/upload.service.ts` | Zod `optionalString` + `verify-env.mjs` (required) | `CONFIGURED` (`snapcut_temp_unsigned`) |
| `VITE_N8N_PROCESS_WEBHOOK_URL` | `src/services/upload.service.ts` | Zod `optionalUrl` + `verify-env.mjs` (required) | `PLACEHOLDER` |
| `VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL` | `src/services/billing.service.ts` | Zod `optionalUrl` + `verify-env.mjs` (required) | `PLACEHOLDER` |
| `VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL` | `src/services/billing.service.ts` | Zod `optionalUrl` + `verify-env.mjs` (required) | `PLACEHOLDER` |
| `VITE_N8N_CONTACT_WEBHOOK_URL` | `src/services/contact.service.ts` | Zod `optionalUrl` + `verify-env.mjs` (optional) | `PLACEHOLDER` |
| `VITE_RAZORPAY_KEY_ID` | `src/services/billing.service.ts` | Zod `optionalString` + `verify-env.mjs` (required, `rzp_test_` / `rzp_live_`) | `PLACEHOLDER` |
| `VITE_PUBLIC_API_BASE_URL` | `src/pages/public/ApiDocsPage.tsx` | Zod `optionalUrl` + `verify-env.mjs` (optional) | `PLACEHOLDER` |
| `VITE_VERCEL_ANALYTICS_ENABLED` | *(none — removed in Task 14)* | Removed from `env.ts` & `.env.example` | `NOT REQUIRED` (remove stale line from local `.env`) |

---

## B. Server-Only Variables (n8n Cloud **Variables** `$vars.*` / Self-Hosted `$env.*` — NEVER Prefix With `VITE_`)

> **n8n Cloud note:** `amar236.app.n8n.cloud` (v3.8.0 trial) uses **Overview → Variables (`$vars.*`)** rather than `$env.*`. Use [`n8n/cloud/*.json`](../n8n/cloud) when importing into n8n Cloud, and [`n8n/*.json`](../n8n) when self-hosting Docker n8n.

| Variable | Workflows Using It | Secret? | Description |
|---|---|---|---|
| `SUPABASE_URL` | `01`, `02`, `03`, `04`, `05`, `06` | No | Same URL as `VITE_SUPABASE_URL` |
| `SUPABASE_ANON_KEY` | `01`, `02`, `03` | No | Used as `apikey` header for `GET /auth/v1/user` JWT verification |
| `SUPABASE_SERVICE_ROLE_KEY` | `01`, `02`, `03`, `04`, `05`, `06` | **YES** | Elevated PostgreSQL REST/RPC access — bypasses RLS |
| `ALLOWED_ORIGIN` | `01`, `02`, `03`, `06` | No | Exact frontend origin for CORS (e.g. `https://app.yourdomain.com`, no `*`) |
| `CLOUDINARY_CLOUD_NAME` | `01`, `04`, `05` | No | Same as `VITE_CLOUDINARY_CLOUD_NAME` |
| `CLOUDINARY_UPLOAD_PRESET` | `01`, `05` | No | `snapcut_temp_unsigned` |
| `REMOVE_BG_API_KEY` | *(none — retired Dec 2026)* | No | **NOT REQUIRED.** Replaced by built-in Cloudinary `e_background_removal` (zero extra API key). |
| `RAZORPAY_KEY_SECRET` | `03` (client HMAC verify) | **YES** | Matches `VITE_RAZORPAY_KEY_ID` mode (Test or Live) |
| `RAZORPAY_WEBHOOK_SECRET` | `03` (S2S raw-body HMAC) | **YES** | Generated inside Razorpay → Webhooks |
| `CONTACT_ADMIN_EMAIL` | `06` | Internal | Destination inbox for contact form notifications |
| `CONTACT_FROM_EMAIL` | `06` | Internal | Verified sender email address |
| `CONTACT_HASH_SALT` | `06` | **Optional Secret** | Salt for SHA-256 hashing of requester IP |
| `NODE_FUNCTION_ALLOW_BUILTIN` | Self-hosted n8n only | No | Set to `crypto` so Code nodes can run `require('crypto')` |

---

## C. Secrets Stored in Platform Credential Managers (No Env Var Name)

1. **n8n HTTP Basic Auth (Workflow `02` — `Razorpay Orders API`):** Razorpay Key ID + Razorpay Key Secret
2. **n8n HTTP Basic Auth (Workflow `04` — `Delete Assets from Cloudinary`):** Cloudinary API Key + Cloudinary API Secret
3. **n8n SMTP Credential (Workflow `06` — `Send Admin Email Notification`):** SMTP host, port, username, password/API key
4. **Supabase Auth → Google Provider (Optional):** Google OAuth Client ID + Client Secret

---

## D. Precedence & Validation Commands

- Vite loads `.env`, then overrides with `.env.local`. Both files are gitignored (`.gitignore:12`, `.gitignore:13`).
- Validate frontend environment configuration locally at any time:
  ```bash
  npm run verify:env
  ```
  `scripts/verify-env.mjs` merges `.env` + `.env.local`, verifies HTTPS URLs, flags missing/placeholder values, warns on `rzp_live_`, and **exits non-zero if any forbidden secret pattern uses a `VITE_` prefix**.
