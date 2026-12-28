/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_NAME?: string;
  readonly VITE_APP_URL?: string;
  readonly VITE_SUPPORT_EMAIL?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_CLOUDINARY_CLOUD_NAME?: string;
  readonly VITE_CLOUDINARY_UPLOAD_PRESET?: string;
  readonly VITE_N8N_PROCESS_WEBHOOK_URL?: string;
  readonly VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL?: string;
  readonly VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL?: string;
  readonly VITE_N8N_CONTACT_WEBHOOK_URL?: string;
  readonly VITE_RAZORPAY_KEY_ID?: string;
  readonly VITE_PUBLIC_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
