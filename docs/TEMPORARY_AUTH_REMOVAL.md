# Temporary Authentication Removal & Restoration Guide — SnapCut AI

> **Date:** 2026-12-23  
> **Feature Flag:** [`src/lib/authMode.ts`](../src/lib/authMode.ts) → `AUTH_ENABLED = false`  
> **Goal:** Provide a public-facing guest experience without login/signup UI or route redirects **while preserving all authentication files, Supabase tables, SQL migrations, RLS policies, triggers, payments, API keys, and n8n JWT security intact.**

---

## 1. Files Created
- `src/lib/authMode.ts` — Single boolean toggle (`AUTH_ENABLED = false`).
- `src/components/shared/GuestModeNotice.tsx` — Reusable `GuestModeNotice` banner and `AdminAuthDisabledPage` security lock screen.
- `docs/TEMPORARY_AUTH_REMOVAL.md` — This restoration guide.

## 2. Files Modified
| File | Change Summary |
|---|---|
| `src/App.tsx` | Conditionally skips mounting `AuthProvider`; redirects `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` to `/workspace`; opens user app routes directly under `DashboardLayout`; locks `/admin/*` behind `AdminAuthDisabledPage` (never exposes admin data publicly). |
| `src/layouts/PublicLayout.tsx` | Replaces Login / Start Free navbar buttons with direct navigation (`Home`, `Features`, `Pricing`, `Workspace`, `API Docs`, `Contact`) and `Open Workspace` CTA. |
| `src/layouts/DashboardLayout.tsx` | Shows `Guest Mode` badge and `Back to Home` link when `!AUTH_ENABLED && !user`; hides Sign Out / account avatar dropdown, Admin Panel link, and fake quota counters. |
| `src/pages/public/LandingPage.tsx` | Replaces `/register` CTAs and OAuth copy with direct `/workspace` and `/billing` links. |
| `src/pages/public/FeaturesPage.tsx` | Replaces `Create Free Account` (`/register`) with `Open Workspace` (`/workspace`). |
| `src/pages/public/PricingPage.tsx` | Replaces `/register` CTAs with `/billing` and `/credits`. |
| `src/pages/user/UploadWorkspacePage.tsx` | Allows drag/drop/paste validation, direct temporary Cloudinary upload (`snapcut-temp/inputs`), and live Cloudinary `e_background_removal` cutouts in Guest Mode. `n8n/01` remains JWT-protected for authenticated credit/history workflows. |
| `src/pages/user/DashboardPage.tsx` | Displays guest overview cards + `GuestModeNotice` (no fake user, no failing Supabase query). |
| `src/pages/user/DownloadsPage.tsx` | Displays `GuestModeNotice` for private 7-day download history. |
| `src/pages/user/PreviewPage.tsx` | Displays `GuestModeNotice` for private per-user saved previews. |
| `src/pages/user/CreditsPage.tsx` | Keeps pack pricing visible; hides personal balances and disables `Buy Credits` buttons. |
| `src/pages/user/BillingPage.tsx` | Keeps plan details visible; hides personal subscription/transaction cards and disables Razorpay checkout buttons. |
| `src/pages/user/ApiKeysPage.tsx` | Keeps API docs link visible; shows `GuestModeNotice` for Pro-only API key generation. |
| `src/pages/user/SettingsPage.tsx` | Displays `GuestModeNotice` instead of profile/password mutation forms. |

## 3. Preserved Intact (NOT Deleted or Weakened)
- **All auth UI & logic files:** `src/pages/auth/*` (`LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `VerifyEmailPage`), `src/components/auth/*` (`AuthProvider`, `ProtectedRoute`, `AdminRoute`), `src/layouts/AuthLayout.tsx`, `src/services/auth.service.ts`, `src/stores/authStore.ts`.
- **All auth & security tests:** `ProtectedRoute.test.tsx`, `ResetPasswordPage.test.tsx`, `authStore.test.ts`, `auth.apikeys.contact.test.ts`.
- **Database & backend security:** All `11` Supabase tables, migrations `0001`–`0008`, RLS policies, `handle_new_user()` trigger, credit ledger, Razorpay payment/webhook workflows (`02`, `03`), cleanup workflow (`04`), B2B Public API (`05`), and contact workflow (`06`).
- **n8n AI pipeline (`01`):** JWT verification, `ALLOWED_ORIGIN` CORS, Cloudinary URL guard, and atomic credit deduction/refund remain **100% enabled**.

## 4. Secure Guest AI Background Removal Design (If Needed Later)
`n8n/01-background-removal-workflow.json` intentionally rejects unauthenticated requests (`HTTP 401`) so authenticated credit/upload tracking cannot be abused. **Do not remove JWT checks from Workflow `01`.**

If you later want visitors to execute real AI cutouts without registering, create a **separate** guest endpoint (e.g. `n8n/07-guest-background-removal.json`) with:
1. Strict **IP-based rate limit** via `check_webhook_rate_limit('guest:' || ip_hash, 3, 86400)` (e.g., max `3` cutouts/day per IP).
2. **Cloudflare Turnstile / hCaptcha** server-side token verification to block bots.
3. Strict file-size (`<= 5 MB`), dimension (`<= 2500px`), and Cloudinary `snapcut-temp/inputs/` folder checks.
4. Separate daily global AI quota cap in PostgreSQL (e.g., max `50` guest cutouts/day total).
5. Server-side Cloudinary credentials only — never exposed in frontend.

## 5. Exact Steps to Restore Full Authentication Later
1. Open [`src/lib/authMode.ts`](../src/lib/authMode.ts) and change:
   ```ts
   export const AUTH_ENABLED = true;
   ```
2. Complete Supabase setup (`0005`–`0008` migrations, Auth Redirect URLs `/dashboard`, `/verify-email`, `/reset-password`, optional Google OAuth provider, and promote your own user UUID to `role = 'admin'`).
3. Run:
   ```bash
   npm run typecheck && npm run lint && npm test && npm run build
   ```
4. Verify in browser: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/dashboard` (ProtectedRoute), `/admin` (AdminRoute), and live AI background removal through Workflow `01`.
