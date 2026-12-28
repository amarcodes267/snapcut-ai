-- ============================================================================
-- SnapCut AI — Migration 20261223000004: Dedicated Contact Inquiries Table
-- ============================================================================
-- Replaces storing contact form submissions inside public.logs with a private,
-- RLS-protected public.contact_inquiries table plus atomic rate-limiting,
-- duplicate detection, and email delivery status tracking RPCs.
-- Safe, non-destructive, idempotent upgrade. Depends on 20261223000001.
-- ============================================================================

begin;

-- ============================================================================
-- 1. CONTACT INQUIRIES TABLE (private — admin SELECT/UPDATE only)
-- ============================================================================
create table if not exists public.contact_inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  email text not null check (char_length(btrim(email)) between 5 and 254),
  subject text not null check (char_length(btrim(subject)) between 3 and 200),
  message text not null check (char_length(btrim(message)) between 10 and 5000),
  status text not null default 'new' check (status in ('new', 'read', 'replied', 'archived', 'spam')),
  source text not null default 'web_contact_form',
  client_hash text,
  dedupe_key text,
  email_notified boolean not null default false,
  email_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_contact_inquiries_status_created
  on public.contact_inquiries (status, created_at desc);

create index if not exists idx_contact_inquiries_dedupe_created
  on public.contact_inquiries (dedupe_key, created_at desc)
  where dedupe_key is not null;

create index if not exists idx_contact_inquiries_client_created
  on public.contact_inquiries (client_hash, created_at desc)
  where client_hash is not null;

alter table public.contact_inquiries enable row level security;

-- Lock down all direct access first
revoke select, insert, update, delete on public.contact_inquiries from anon, authenticated;

-- Admin-only read and status management
drop policy if exists "contact_inquiries_admin_select" on public.contact_inquiries;
create policy "contact_inquiries_admin_select" on public.contact_inquiries
  for select using (public.is_admin());

drop policy if exists "contact_inquiries_admin_update" on public.contact_inquiries;
create policy "contact_inquiries_admin_update" on public.contact_inquiries
  for update using (public.is_admin())
  with check (public.is_admin());

grant select, update on public.contact_inquiries to authenticated;

-- Write-only fallback INSERT for when VITE_N8N_CONTACT_WEBHOOK_URL is unset:
-- callers can ONLY supply name, email, subject, message and can NEVER read
-- inquiries back or modify status/email_notified/email_error.
drop policy if exists "contact_inquiries_public_insert" on public.contact_inquiries;
create policy "contact_inquiries_public_insert" on public.contact_inquiries
  for insert with check (
    status = 'new'
    and source = 'web_contact_form'
    and email_notified = false
    and email_error is null
  );

grant insert (name, email, subject, message) on public.contact_inquiries to anon, authenticated;

-- ============================================================================
-- 2. RPC: SUBMIT CONTACT INQUIRY (service_role only, rate-limited & deduped)
-- ============================================================================
create or replace function public.submit_contact_inquiry(
  p_name text,
  p_email text,
  p_subject text,
  p_message text,
  p_client_hash text default null,
  p_dedupe_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_subject text := btrim(coalesce(p_subject, ''));
  v_message text := btrim(coalesce(p_message, ''));
  v_client_hash text := nullif(btrim(coalesce(p_client_hash, '')), '');
  v_dedupe_key text := nullif(btrim(coalesce(p_dedupe_key, '')), '');
  v_existing_id uuid;
  v_recent_by_client integer := 0;
  v_recent_by_email integer := 0;
  v_row record;
begin
  -- Validate field bounds matching ContactPage.tsx + safe max lengths
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    return jsonb_build_object('ok', false, 'status', 400, 'reason', 'invalid_name');
  end if;
  if char_length(v_email) < 5 or char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return jsonb_build_object('ok', false, 'status', 400, 'reason', 'invalid_email');
  end if;
  if char_length(v_subject) < 3 or char_length(v_subject) > 200 then
    return jsonb_build_object('ok', false, 'status', 400, 'reason', 'invalid_subject');
  end if;
  if char_length(v_message) < 10 or char_length(v_message) > 5000 then
    return jsonb_build_object('ok', false, 'status', 400, 'reason', 'invalid_message');
  end if;

  -- Serialize concurrent submissions from the same dedupe/email key using advisory txn lock
  perform pg_advisory_xact_lock(hashtext('contact:' || coalesce(v_dedupe_key, v_email)));

  -- Duplicate detection within 10-minute window
  if v_dedupe_key is not null then
    select id into v_existing_id
    from public.contact_inquiries
    where dedupe_key = v_dedupe_key
      and created_at >= now() - interval '10 minutes'
    order by created_at desc
    limit 1;

    if found then
      return jsonb_build_object(
        'ok', true,
        'duplicate', true,
        'status', 200,
        'inquiry_id', v_existing_id,
        'message', 'We already received this inquiry. Our team will follow up shortly.'
      );
    end if;
  end if;

  -- Rate limiting: max 5 inquiries per hashed client per 10 min
  if v_client_hash is not null then
    select count(*) into v_recent_by_client
    from public.contact_inquiries
    where client_hash = v_client_hash
      and created_at >= now() - interval '10 minutes';

    if v_recent_by_client >= 5 then
      return jsonb_build_object(
        'ok', false,
        'status', 429,
        'reason', 'rate_limit_exceeded'
      );
    end if;
  end if;

  -- Rate limiting: max 3 inquiries per email address per 10 min
  select count(*) into v_recent_by_email
  from public.contact_inquiries
  where lower(email) = v_email
    and created_at >= now() - interval '10 minutes';

  if v_recent_by_email >= 3 then
    return jsonb_build_object(
      'ok', false,
      'status', 429,
      'reason', 'rate_limit_exceeded'
    );
  end if;

  insert into public.contact_inquiries (
    name, email, subject, message, status, source, client_hash, dedupe_key
  )
  values (
    v_name, v_email, v_subject, v_message, 'new', 'web_contact_form', v_client_hash, v_dedupe_key
  )
  returning id, created_at
  into v_row;

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'status', 201,
    'inquiry_id', v_row.id,
    'created_at', v_row.created_at
  );
end;
$$;

-- ============================================================================
-- 3. RPC: RECORD EMAIL NOTIFICATION STATUS (service_role only)
-- ============================================================================
create or replace function public.update_contact_email_status(
  p_inquiry_id uuid,
  p_sent boolean,
  p_error text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_inquiry_id is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid_inquiry_id');
  end if;

  update public.contact_inquiries
  set email_notified = coalesce(p_sent, false),
      email_error = case
        when coalesce(p_sent, false) then null
        else left(coalesce(nullif(btrim(p_error), ''), 'email_delivery_failed'), 240)
      end,
      updated_at = now()
  where id = p_inquiry_id;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'inquiry_not_found');
  end if;

  return jsonb_build_object('ok', true, 'inquiry_id', p_inquiry_id, 'email_notified', coalesce(p_sent, false));
end;
$$;

revoke all on function public.submit_contact_inquiry(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_contact_inquiry(text, text, text, text, text, text) to service_role;

revoke all on function public.update_contact_email_status(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.update_contact_email_status(uuid, boolean, text) to service_role;

commit;
