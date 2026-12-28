# SnapCut AI — API Keys & Credentials Checklist

> **Audit Scope:** Strictly verified against actual project code (`src/`, `scripts/`, `n8n/01`–`06`, `supabase/`, `index.html`, `vercel.json`, `netlify.toml`, `.env.example`, `.env`, `.env.local`). No secret values are displayed and no fake keys are included.

## Quick Summary

- **Required core platforms:** **4** (Supabase, Cloudinary [storage + built-in AI `e_background_removal`], n8n Cloud, Razorpay) + **1** hosting platform for deployment (Vercel *or* Netlify) *(Note: remove.bg shut down 1 Dec 2026; replaced by Cloudinary built-in AI — zero extra API key required.)*
- **Optional platforms:** **2** (Google Cloud OAuth, SMTP / Email Provider)
- **Public CDN (no API key needed):** Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`)
- **Frontend `VITE_*` variables in code:** `13` (`8` required by `scripts/verify-env.mjs`, `5` optional/metadata)
  - Currently `CONFIGURED`: **`7`** (`VITE_APP_NAME`, `VITE_APP_URL`, `VITE_SUPPORT_EMAIL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`)
  - Currently `PLACEHOLDER`: **`6`** (`4` required + `2` optional)
  - Obsolete in local `.env` (`NOT REQUIRED`): **`1`** (`VITE_VERCEL_ANALYTICS_ENABLED` — already removed from code & `.env.example`)
- **Server-only n8n env vars (`$env.*`):** `12` (`11` required across workflows `01`–`06`, `1` optional `CONTACT_HASH_SALT`) + `NODE_FUNCTION_ALLOW_BUILTIN=crypto` (self-hosted n8n only)
- **n8n Credentials UI entries:** `3` (Razorpay Basic Auth, Cloudinary Basic Auth, SMTP)
- **Supabase-dashboard-only OAuth credentials:** `2` optional (Google Client ID + Client Secret)

---

## 1. Master Credentials Table

| Credential / Variable | Platform | Purpose | Required or Optional | Where to Obtain | Where It Lives | Public / Secret | Free Plan? | Test Mode? | Current Status |
|---|---|---|---|---|---|---|---|---|---|
| `VITE_SUPABASE_URL` | Supabase | Database & Auth API endpoint | Required | Project Settings → API | `.env` / Hosting Env | Public | Yes | N/A (use staging project) | `CONFIGURED` (live DB `0005`–`0008` pending) |
| `VITE_SUPABASE_ANON_KEY` | Supabase | Browser-safe anon/publishable key (RLS-gated) | Required | Project Settings → API | `.env` / Hosting Env | Public | Yes | N/A (use staging project) | `CONFIGURED` (`sb_publishable_...`) |
| `SUPABASE_URL` | Supabase | REST/RPC/Auth endpoint for n8n | Required | Project Settings → API | **n8n Cloud Env** | Public | Yes | N/A | `MISSING` (external) |
| `SUPABASE_ANON_KEY` | Supabase | `apikey` header for JWT verification (`01`–`03`) | Required | Project Settings → API | **n8n Cloud Env** | Public | Yes | N/A | `MISSING` (external) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase | Admin REST & RPC access inside n8n (`01`–`06`) | Required | Project Settings → API | **n8n Cloud Env ONLY** | **SECRET** | Yes | N/A | `MISSING` (external) |
| `VITE_CLOUDINARY_CLOUD_NAME` | Cloudinary | Direct browser upload & image URLs | Required | Cloudinary Console Dashboard | `.env` / Hosting Env | Public | Yes | Separate dev cloud | `CONFIGURED` (`vmu0fuch`) |
| `VITE_CLOUDINARY_UPLOAD_PRESET` | Cloudinary | Unsigned preset (`snapcut_temp_unsigned`) | Required | Settings → Upload → Presets | `.env` / Hosting Env | Public | Yes | Separate dev cloud | `CONFIGURED` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary | Cutout upload (`01`, `05`) & cleanup (`04`) | Required | Cloudinary Console Dashboard | **n8n Cloud Env** | Public | Yes | Separate dev cloud | `MISSING` (external) |
| `CLOUDINARY_UPLOAD_PRESET` | Cloudinary | Unsigned preset for cutout uploads (`01`, `05`) | Required | Settings → Upload → Presets | **n8n Cloud Env** | Public | Yes | Separate dev cloud | `MISSING` (external) |
| Cloudinary API Key + Secret | Cloudinary | Admin API asset deletion (`04`) | Required | Cloudinary Console → API Keys | **n8n Basic Auth UI ONLY** | **SECRET** | Yes | Separate dev cloud | `MISSING` (external) |
| `REMOVE_BG_API_KEY` | *(Retired — remove.bg shut down Dec 2026)* | Replaced by Cloudinary built-in `e_background_removal` (`01`, `05`, Guest Mode) | **NOT REQUIRED** | — | — | — | Free (~333/mo via Cloudinary) | Yes | `NOT REQUIRED` |
| `VITE_N8N_PROCESS_WEBHOOK_URL` | n8n Cloud | Triggers Workflow `01` (`/webhook/snapcut-process`) | Required | n8n Workflow `01` → Webhook Node | `.env` / Hosting Env | Public URL | Trial / Self-host free | Yes (test/staging WF) | `PLACEHOLDER` |
| `VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL` | n8n Cloud | Triggers Workflow `02` (`/webhook/snapcut-create-order`) | Required | n8n Workflow `02` → Webhook Node | `.env` / Hosting Env | Public URL | Trial / Self-host free | Yes (staging WF) | `PLACEHOLDER` |
| `VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL` | n8n Cloud | Triggers Workflow `03` client trigger (`/webhook/snapcut-verify-payment`) | Required | n8n Workflow `03` → Client Webhook | `.env` / Hosting Env | Public URL | Trial / Self-host free | Yes (staging WF) | `PLACEHOLDER` |
| `VITE_PUBLIC_API_BASE_URL` | n8n Cloud | Docs display URL for Workflow `05` (`/webhook/v1/remove-bg`) | Optional | n8n Workflow `05` → Webhook Node | `.env` / Hosting Env | Public URL | Trial / Self-host free | Yes (staging WF) | `PLACEHOLDER` |
| `VITE_N8N_CONTACT_WEBHOOK_URL` | n8n Cloud | Triggers Workflow `06` (`/webhook/snapcut-contact`) | Optional | n8n Workflow `06` → Webhook Node | `.env` / Hosting Env | Public URL | Trial / Self-host free | Yes (staging WF) | `PLACEHOLDER` |
| `ALLOWED_ORIGIN` | n8n Cloud | CORS allowlist for browser webhooks (`01`, `02`, `03`, `06`) | Required | Your local/staging/prod frontend URL | **n8n Cloud Env** | Public | N/A | N/A | `MISSING` (external) |
| `NODE_FUNCTION_ALLOW_BUILTIN` | n8n (self-host) | Enables Node `crypto` module in Code nodes | Optional (self-host only) | Set to `crypto` | **Self-hosted n8n Env** | Public flag | N/A | N/A | `OPTIONAL` |
| `VITE_RAZORPAY_KEY_ID` | Razorpay | Browser Checkout Key ID (`rzp_test_...`) | Required | Settings → API Keys (Test Mode) | `.env` / Hosting Env | Public | Yes (Test Mode free) | **YES (`rzp_test_`)** | `PLACEHOLDER` |
| Razorpay Key ID + Secret | Razorpay | Server-side Orders API (`02`) | Required | Settings → API Keys | **n8n Basic Auth UI ONLY** | **SECRET** | Yes (Test Mode free) | **YES** | `MISSING` (external) |
| `RAZORPAY_KEY_SECRET` | Razorpay | Client HMAC-SHA256 verification (`03`) | Required | Settings → API Keys | **n8n Cloud Env ONLY** | **SECRET** | Yes (Test Mode free) | **YES** | `MISSING` (external) |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay | Raw-body S2S webhook HMAC (`03`) | Required | Settings → Webhooks | **n8n Cloud Env ONLY** | **SECRET** | Yes (Test Mode free) | **YES** | `MISSING` (external) |
| Google OAuth Client ID + Secret | Google Cloud | "Continue with Google" login button | Optional | Google Cloud Console → Credentials | **Supabase Dashboard ONLY** | **Client Secret = SECRET** | Yes | Yes (Testing users) | `OPTIONAL` |
| SMTP Host / Port / User / Password | Email / SMTP | Admin alert emails for Workflow `06` | Optional | Resend / Brevo / SendGrid / Gmail SMTP | **n8n SMTP Credential UI ONLY** | **SECRET** | Yes | Yes (sandbox/test inbox) | `OPTIONAL` |
| `CONTACT_ADMIN_EMAIL` | Email / SMTP | Recipient inbox for contact alerts (`06`) | Optional (req. if `06` active) | Your admin email | **n8n Cloud Env** | Internal | N/A | N/A | `MISSING` (external) |
| `CONTACT_FROM_EMAIL` | Email / SMTP | Verified sender address (`06`) | Optional (req. if `06` active) | Your email provider | **n8n Cloud Env** | Internal | N/A | N/A | `MISSING` (external) |
| `CONTACT_HASH_SALT` | n8n Cloud | Salt for SHA-256 IP hashing (`06`) | Optional | Any random string | **n8n Cloud Env** | **SECRET** | N/A | N/A | `OPTIONAL` |
| `VITE_APP_NAME` | App | Display name fallback | Optional | Defaults to `SnapCut AI` | `.env` / Hosting Env | Public | N/A | N/A | `CONFIGURED` |
| `VITE_APP_URL` | App | Redirect base for Auth/OAuth/Reset | Optional | `http://localhost:5173` / prod URL | `.env` / `.env.local` | Public | N/A | N/A | `CONFIGURED` |
| `VITE_SUPPORT_EMAIL` | App | Displayed on Contact page | Optional | Your support email | `.env` / Hosting Env | Public | N/A | N/A | `CONFIGURED` |
| `VITE_VERCEL_ANALYTICS_ENABLED` | *(Obsolete)* | Unused in code (removed from `env.ts` & `.env.example`) | **NOT REQUIRED** | — | Delete from local `.env` | Public | N/A | N/A | `NOT REQUIRED` |

---

## 2. Security Verification Summary

- **Supabase Service Role Key in frontend?** **NO** (0 references in `src/` or `dist/`).
- **Razorpay Secret / Webhook Secret in frontend?** **NO** (only `VITE_RAZORPAY_KEY_ID` public key).
- **Remove.bg API Key?** **NOT REQUIRED** (shut down 1 Dec 2026; replaced by Cloudinary `e_background_removal` with zero extra secrets).
- **Cloudinary API Secret in frontend?** **NO** (browser uses unsigned preset `snapcut_temp_unsigned`; secret lives in n8n `04` Basic Auth).
- **SMTP passwords in repo?** **NO** (bound to n8n SMTP Credential UI in `06`).
- **Google OAuth Client Secret in repo?** **NO** (entered strictly inside Supabase Auth provider settings).
- **Secrets committed to Git / Git history?** **NO** (`.env` and `.env.local` are gitignored; `0` secret matches across `113` tracked files, full history, and `dist/assets/*.js`).

## 3. Configure First Order

1. **Supabase** (`0001`–`0010` **LIVE VERIFIED** on `ttcyisimpdqxqmcrvhup`!)
2. **Cloudinary** (`snapcut_temp_unsigned` + `e_background_removal` **LIVE VERIFIED** on `vmu0fuch`!)
3. **n8n Cloud** (`https://amar236.app.n8n.cloud`, import `n8n/cloud/01`–`06` using `$vars.*`, add `SUPABASE_SERVICE_ROLE_KEY` & Cloudinary Basic Auth)
4. **Razorpay Test Mode** (`rzp_test_...` + Key Secret + Webhook Secret)
6. **SMTP / Email Provider** (for Workflow `06` alerts)
7. **Vercel or Netlify** (production hosting with `VITE_*` env vars)
