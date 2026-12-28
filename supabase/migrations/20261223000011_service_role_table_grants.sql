-- ============================================================================
-- SnapCut AI — Migration 20261223000011: Explicit service_role Table Grants
-- ============================================================================
-- Newer Supabase projects do not automatically grant table DML privileges to
-- `service_role` for tables created manually via the SQL Editor.
-- n8n workflows (01–06) authenticate to Supabase REST API using `service_role`,
-- which requires SELECT, INSERT, UPDATE, DELETE across all 11 public tables.
-- Safe, non-destructive, idempotent upgrade.
-- ============================================================================

begin;

grant usage on schema public to service_role;

grant select, insert, update, delete on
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
to service_role;

grant usage, select on all sequences in schema public to service_role;

commit;
