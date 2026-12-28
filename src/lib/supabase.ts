import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env, integrationStatus } from '@/lib/env';

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!integrationStatus.supabase || !env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) {
    return null;
  }
  if (!client) {
    client = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}

export function requireSupabase(): SupabaseClient {
  const sb = getSupabaseClient();
  if (!sb) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.',
    );
  }
  return sb;
}
