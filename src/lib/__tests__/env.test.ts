import { describe, expect, it } from 'vitest';
import { parseEnv } from '@/lib/env';

describe('parseEnv per-field isolation', () => {
  it('preserves valid Supabase and Cloudinary vars even when n8n URLs are placeholders', () => {
    const result = parseEnv({
      VITE_APP_URL: 'http://localhost:5173',
      VITE_SUPABASE_URL: 'https://demo.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_demo_key',
      VITE_CLOUDINARY_CLOUD_NAME: 'vmu0fuch',
      VITE_CLOUDINARY_UPLOAD_PRESET: 'snapcut_temp_unsigned',
      VITE_N8N_PROCESS_WEBHOOK_URL: 'https://YOUR_N8N_INSTANCE.app.n8n.cloud/webhook/snapcut-process',
      VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL: 'not-a-valid-url',
      VITE_RAZORPAY_KEY_ID: 'rzp_test_YOUR_KEY_ID',
    });

    expect(result.VITE_SUPABASE_URL).toBe('https://demo.supabase.co');
    expect(result.VITE_SUPABASE_ANON_KEY).toBe('sb_publishable_demo_key');
    expect(result.VITE_CLOUDINARY_CLOUD_NAME).toBe('vmu0fuch');
    expect(result.VITE_CLOUDINARY_UPLOAD_PRESET).toBe('snapcut_temp_unsigned');
    expect(result.VITE_N8N_PROCESS_WEBHOOK_URL).toBeUndefined();
    expect(result.VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL).toBeUndefined();
    expect(result.VITE_RAZORPAY_KEY_ID).toBeUndefined();
    expect(result.VITE_APP_NAME).toBe('SnapCut AI');
  });
});
