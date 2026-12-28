-- ============================================================================
-- SnapCut AI — Migration 20261223000009: Explicit Least-Privilege Table Grants
-- ============================================================================
-- Newer Supabase projects omit default SELECT/INSERT/UPDATE/DELETE grants for
-- `authenticated` and leave `TRUNCATE, REFERENCES, TRIGGER` granted on new
-- public tables. This migration:
--   1. Revokes dangerous/unneeded TRUNCATE, REFERENCES, TRIGGER from anon &
--      authenticated across all 11 public tables (TRUNCATE bypasses RLS).
--   2. Grants ONLY the exact minimum table/column privileges required by
--      SnapCut AI's frontend and RLS policies.
-- Safe, non-destructive, idempotent upgrade.
-- ============================================================================

begin;

-- 1. Strip unneeded/dangerous default privileges from browser roles
revoke truncate, references, trigger on
  public.users,
  public.credits,
  public.subscriptions,
  public.uploads,
  public.transactions,
  public.api_keys,
  public.credit_ledger,
  public.logs,
  public.razorpay_webhook_events,
  public.contact_inquiries,
  public.webhook_rate_limits
from anon, authenticated;

-- 2. Explicit least-privilege grants matching RLS policies
-- users: owners read/update own full_name (RLS protects role/is_active/email);
--        admins manage other users (RLS 0007 prevents self-lockout).
grant select, update on public.users to authenticated;

-- read-only tables for browser clients (writes strictly via SECURITY DEFINER RPC / service_role)
grant select on public.credits to authenticated;
grant select on public.subscriptions to authenticated;
grant select on public.uploads to authenticated;
grant select on public.transactions to authenticated;
grant select on public.credit_ledger to authenticated;
grant select on public.razorpay_webhook_events to authenticated; -- RLS limits SELECT to admins

-- api_keys: owner/admin SELECT, owner DELETE, column-scoped INSERT/UPDATE (Pro-only via RLS)
grant select, delete on public.api_keys to authenticated;
grant insert (user_id, name, key_prefix, key_hash, is_active) on public.api_keys to authenticated;
grant update (name, is_active) on public.api_keys to authenticated;

-- logs: admins SELECT all; authenticated clients INSERT frontend logs only (via RLS)
grant select, insert on public.logs to authenticated;

-- contact_inquiries: admins SELECT/UPDATE; anon & authenticated write-only 4-column fallback INSERT
grant select, update on public.contact_inquiries to authenticated;
grant insert (name, email, subject, message) on public.contact_inquiries to anon, authenticated;

-- webhook_rate_limits: service_role only (zero grants to anon/authenticated)
revoke all on public.webhook_rate_limits from anon, authenticated;

commit;
