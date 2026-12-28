# SnapCut AI — Platform-by-Platform Setup Guide

> Start with **Free plans and Test/Staging Mode** everywhere. Never put server-side secrets into `.env`, `.env.local`, or Vercel/Netlify `VITE_*` variables.

---

## 1. Supabase (Required — Database & Auth)
- **Website:** https://supabase.com/
- **Free plan sufficient?** **Yes** (Free tier works for dev & early launch).
- **Steps:**
  1. Sign up and click **New Project** (choose a region near your users).
  2. Open **SQL Editor → New Query** and run [`supabase/schema.sql`](../supabase/schema.sql), then run migrations `20261223000002` through `20261223000010` in order. *(Already live-verified on `ttcyisimpdqxqmcrvhup` — `11/11` tables w/ RLS, `20` functions.)*
  3. Open **Project Settings → API** and copy:
     - **Project URL** → `VITE_SUPABASE_URL` (frontend) **and** `SUPABASE_URL` (n8n Cloud)
     - **anon / public key** → `VITE_SUPABASE_ANON_KEY` (frontend) **and** `SUPABASE_ANON_KEY` (n8n Cloud)
     - **service_role secret key** → `SUPABASE_SERVICE_ROLE_KEY` (**n8n Cloud ONLY**)
  4. Open **Authentication → URL Configuration**:
     - **Site URL:** `http://localhost:5173` (local) or your production domain.
     - **Redirect URLs:**
       - `<APP_URL>/dashboard` (Google OAuth)
       - `<APP_URL>/verify-email` (Email confirmation)
       - `<APP_URL>/reset-password` (Password recovery)
  5. Optional verification: run [`supabase/tests/security_hardening_verification.sql`](../supabase/tests/security_hardening_verification.sql) (auto-rolls back).

## 2. Cloudinary (Required — 24h Temporary Image Storage)
- **Website:** https://cloudinary.com/
- **Free plan sufficient?** **Yes** (Free tier includes generous credits for testing/early traffic).
- **Steps:**
  1. Create a free account; copy **Cloud Name** from **Dashboard** → `VITE_CLOUDINARY_CLOUD_NAME` (frontend) **and** `CLOUDINARY_CLOUD_NAME` (n8n Cloud).
  2. Open **Settings → Upload → Upload presets → Add upload preset**:
     - **Preset name:** `snapcut_temp_unsigned`
     - **Signing Mode:** `Unsigned`
     - **Folder:** `snapcut-temp` *(do NOT lock only to `snapcut-temp/inputs`; frontend uploads to `snapcut-temp/inputs` and n8n uploads to `snapcut-temp/outputs`)*
     - **Allowed formats:** `jpg, png, webp`
     - **Max file size:** `10 MB`
  3. Put `snapcut_temp_unsigned` in `VITE_CLOUDINARY_UPLOAD_PRESET` (frontend) and `CLOUDINARY_UPLOAD_PRESET` (n8n Cloud).
  4. Copy **API Key** and **API Secret** from **Dashboard → API Keys** → create an **HTTP Basic Auth** credential strictly inside **n8n Cloud** for Workflow `04` (`Delete Assets from Cloudinary`).

## 3. AI Background Removal (No Extra Account Needed!)
- **Status:** `remove.bg` shut down its standalone website and self-serve API on **1 December 2026**.
- **Active provider:** Built-in **Cloudinary AI `e_background_removal`** (already active on `vmu0fuch` — `75 tx` / `0.075` credits per image, **~333 free cutouts/month** on the 25-credit free tier, **zero extra API key required**).
- **Optional future swap:** Photoroom (`photoroom.com/api`) or ClipDrop (`clipdrop.co/apis`) can be swapped into n8n Workflows `01` & `05` without touching the frontend.

## 4. Razorpay (Required — Payments, Test Mode First)
- **Website:** https://razorpay.com/
- **Free / Test Mode?** **Yes** — toggle dashboard to **Test Mode** (`rzp_test_...`). Do **not** switch to Live Mode until staging passes.
- **Steps:**
  1. Open **Account & Settings → API Keys → Generate Test Key**:
     - **Key ID (`rzp_test_...`)** → `VITE_RAZORPAY_KEY_ID` (frontend `.env`).
     - **Key Secret** → `RAZORPAY_KEY_SECRET` (n8n Cloud Env) **AND** create **HTTP Basic Auth** credential in n8n (username = Key ID, password = Key Secret) for Workflow `02` (`Razorpay Orders API`).
  2. After importing n8n Workflow `03`, open **Account & Settings → Webhooks → Add New Webhook**:
     - **Webhook URL:** real Production URL of Workflow `03` `/webhook/snapcut-razorpay-events`
     - **Secret:** generate a strong random secret → store in n8n Cloud as `RAZORPAY_WEBHOOK_SECRET`
     - **Events:** `payment.captured`, `payment.failed`

## 5. n8n Cloud (Required — Serverless Backend Workflows)
- **Website:** https://n8n.io/cloud/ *(or free self-hosted Docker)*
- **Free plan sufficient?** Free trial on n8n Cloud (14 days); self-hosted Community Edition is free forever.
- **Steps:**
  1. Import all 6 JSON files from [`n8n/cloud/`](../n8n/cloud) *(for n8n Cloud `$vars.*`)* — or [`n8n/`](../n8n) *(for self-hosted Docker `$env.*`)*:
     - `01-background-removal-workflow.json` → copy Production URL to `VITE_N8N_PROCESS_WEBHOOK_URL`
     - `02-razorpay-order-workflow.json` → copy Production URL to `VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL`
     - `03-razorpay-webhook-workflow.json` → copy **client** Production URL (`/webhook/snapcut-verify-payment`) to `VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL` *(and register the S2S trigger `/webhook/snapcut-razorpay-events` in Razorpay)*
     - `04-cleanup-24h-workflow.json` → attach Cloudinary Basic Auth credential (no frontend URL)
     - `05-public-api-workflow.json` → copy Production URL to `VITE_PUBLIC_API_BASE_URL`
     - `06-contact-workflow.json` → attach SMTP credential, copy Production URL to `VITE_N8N_CONTACT_WEBHOOK_URL`
  2. Set all n8n **Global Variables** (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGIN`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `CONTACT_ADMIN_EMAIL`, `CONTACT_FROM_EMAIL`, optional `CONTACT_HASH_SALT`).
  3. If **self-hosting**, also set `NODE_FUNCTION_ALLOW_BUILTIN=crypto`.
  4. **Activate** every workflow.

## 6. Google Cloud OAuth (Optional — "Continue with Google")
- **Website:** https://console.cloud.google.com/
- **Free plan sufficient?** **Yes**.
- **Steps:**
  1. Create a project → **APIs & Services → OAuth consent screen** (External, add your email as test user).
  2. Open **Credentials → Create Credentials → OAuth client ID → Web application**.
  3. Set **Authorized redirect URI** to the callback URL shown in Supabase (**Auth → Providers → Google**, format: `https://<project>.supabase.co/auth/v1/callback`).
  4. Paste **Client ID** and **Client Secret** strictly inside **Supabase → Auth → Providers → Google** (never in `.env` or n8n).

## 7. SMTP / Email Provider (Optional — Admin Contact Alerts in Workflow `06`)
- **Recommended free tiers:** [Resend](https://resend.com/), [Brevo](https://www.brevo.com/), or [SendGrid](https://sendgrid.com/) (or Gmail App Password for testing).
- **Steps:**
  1. Create an SMTP credential / API key and verify your sender address (`CONTACT_FROM_EMAIL`).
  2. In **n8n Cloud → Credentials → New → SMTP**, enter host, port, username, and password/API key; attach to Workflow `06` (`Send Admin Email Notification`).
  3. Set `CONTACT_ADMIN_EMAIL` and `CONTACT_FROM_EMAIL` in n8n Cloud Environment Variables.

## 8. Vercel or Netlify (Required for Production Hosting)
- **Websites:** https://vercel.com/ or https://www.netlify.com/
- **Free plan sufficient?** **Yes** (Hobby / Starter tiers).
- **Steps:**
  1. Import your Git repository (`vercel.json` and `netlify.toml` are already configured with exact CSP, HSTS, COOP, and SPA rewrites).
  2. Enter **only** browser-safe `VITE_*` variables in **Project Settings → Environment Variables**.
  3. Update `public/robots.txt` and `public/sitemap.xml` to match your deployed domain.
  4. If using a self-hosted n8n domain outside `*.n8n.cloud`, add it to `connect-src` in `vercel.json` and `netlify.toml`.
