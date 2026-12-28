import { z } from 'zod';

const optionalUrl = z
  .string()
  .optional()
  .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined))
  .refine(
    (v) => {
      if (!v) return true;
      try {
        new URL(v);
        return !v.includes('YOUR_');
      } catch {
        return false;
      }
    },
    { message: 'Invalid URL or placeholder detected' },
  )
  .catch(undefined);

const optionalString = z
  .string()
  .optional()
  .transform((v) => {
    if (!v || !v.trim() || v.includes('YOUR_')) return undefined;
    return v.trim();
  })
  .catch(undefined);

const envSchema = z.object({
  VITE_APP_NAME: z.string().default('SnapCut AI').catch('SnapCut AI'),
  VITE_APP_URL: optionalUrl,
  VITE_SUPPORT_EMAIL: z.string().default('support@snapcut.ai').catch('support@snapcut.ai'),
  VITE_SUPABASE_URL: optionalUrl,
  VITE_SUPABASE_ANON_KEY: optionalString,
  VITE_CLOUDINARY_CLOUD_NAME: optionalString,
  VITE_CLOUDINARY_UPLOAD_PRESET: optionalString,
  VITE_N8N_PROCESS_WEBHOOK_URL: optionalUrl,
  VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL: optionalUrl,
  VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL: optionalUrl,
  VITE_N8N_CONTACT_WEBHOOK_URL: optionalUrl,
  VITE_RAZORPAY_KEY_ID: optionalString,
  VITE_PUBLIC_API_BASE_URL: optionalUrl,
});

export function parseEnv(raw: Record<string, string | undefined>) {
  const parsed = envSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  return {
    VITE_APP_NAME: 'SnapCut AI',
    VITE_APP_URL: undefined,
    VITE_SUPPORT_EMAIL: 'support@snapcut.ai',
    VITE_SUPABASE_URL: undefined,
    VITE_SUPABASE_ANON_KEY: undefined,
    VITE_CLOUDINARY_CLOUD_NAME: undefined,
    VITE_CLOUDINARY_UPLOAD_PRESET: undefined,
    VITE_N8N_PROCESS_WEBHOOK_URL: undefined,
    VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL: undefined,
    VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL: undefined,
    VITE_N8N_CONTACT_WEBHOOK_URL: undefined,
    VITE_RAZORPAY_KEY_ID: undefined,
    VITE_PUBLIC_API_BASE_URL: undefined,
  };
}

const rawEnv = {
  VITE_APP_NAME: import.meta.env.VITE_APP_NAME,
  VITE_APP_URL: import.meta.env.VITE_APP_URL,
  VITE_SUPPORT_EMAIL: import.meta.env.VITE_SUPPORT_EMAIL,
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  VITE_CLOUDINARY_CLOUD_NAME: import.meta.env.VITE_CLOUDINARY_CLOUD_NAME,
  VITE_CLOUDINARY_UPLOAD_PRESET: import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET,
  VITE_N8N_PROCESS_WEBHOOK_URL: import.meta.env.VITE_N8N_PROCESS_WEBHOOK_URL,
  VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL: import.meta.env.VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL,
  VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL: import.meta.env.VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL,
  VITE_N8N_CONTACT_WEBHOOK_URL: import.meta.env.VITE_N8N_CONTACT_WEBHOOK_URL,
  VITE_RAZORPAY_KEY_ID: import.meta.env.VITE_RAZORPAY_KEY_ID,
  VITE_PUBLIC_API_BASE_URL: import.meta.env.VITE_PUBLIC_API_BASE_URL,
};

export const env = parseEnv(rawEnv);

export const integrationStatus = {
  supabase: Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY),
  cloudinary: Boolean(env.VITE_CLOUDINARY_CLOUD_NAME && env.VITE_CLOUDINARY_UPLOAD_PRESET),
  n8nProcess: Boolean(env.VITE_N8N_PROCESS_WEBHOOK_URL),
  razorpay: Boolean(
    env.VITE_RAZORPAY_KEY_ID &&
      env.VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL &&
      env.VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL,
  ),
  publicApi: Boolean(env.VITE_PUBLIC_API_BASE_URL),
};

export const missingIntegrations = Object.entries(integrationStatus)
  .filter(([, ok]) => !ok)
  .map(([key]) => key);
