-- ============================================================================
-- SnapCut AI — Sample Seed / Verification SQL
-- Run AFTER schema.sql and AFTER signing up your first admin user in Auth.
-- ============================================================================

-- 1. Promote your own account to admin (replace email before executing):
-- update public.users set role = 'admin' where email = 'you@yourdomain.com';

-- 2. Optional operational health log entries so Admin Logs & Overview verify cleanly:
insert into public.logs (source, level, event, message, metadata)
values
  (
    'n8n_process',
    'info',
    'workflow_initialized',
    'Background removal workflow registered with 24h Cloudinary TTL.',
    '{"provider": "remove.bg", "max_size_mb": 10, "max_dimension": 5000}'::jsonb
  ),
  (
    'n8n_cleanup',
    'info',
    'cron_registered',
    'Hourly Cloudinary expiration cleanup schedule active.',
    '{"interval": "1h", "folder": "snapcut-temp/"}'::jsonb
  ),
  (
    'n8n_razorpay',
    'info',
    'webhook_ready',
    'Razorpay HMAC-SHA256 verification listener configured.',
    '{"currency": "INR", "plans": ["pro_monthly", "pack_100", "pack_500", "pack_2000"]}'::jsonb
  );
