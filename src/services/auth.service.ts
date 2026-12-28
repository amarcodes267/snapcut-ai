import { requireSupabase, getSupabaseClient } from '@/lib/supabase';
import { env } from '@/lib/env';
import type { CreditBalance, SubscriptionRecord, UserProfile } from '@/types/database';

export async function signUpWithEmail(params: {
  email: string;
  password: string;
  fullName: string;
}) {
  const supabase = requireSupabase();
  const redirectTo = `${env.VITE_APP_URL ?? window.location.origin}/verify-email`;
  const { data, error } = await supabase.auth.signUp({
    email: params.email,
    password: params.password,
    options: {
      emailRedirectTo: redirectTo,
      data: {
        full_name: params.fullName,
      },
    },
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function signInWithEmail(params: { email: string; password: string }) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: params.email,
    password: params.password,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function signInWithGoogle() {
  const supabase = requireSupabase();
  const redirectTo = `${env.VITE_APP_URL ?? window.location.origin}/dashboard`;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        access_type: 'offline',
        prompt: 'consent',
      },
    },
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function signOutUser() {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

export async function sendPasswordReset(email: string) {
  const supabase = requireSupabase();
  const redirectTo = `${env.VITE_APP_URL ?? window.location.origin}/reset-password`;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw new Error(error.message);
}

export async function resendVerificationEmail(email: string) {
  const supabase = requireSupabase();
  const redirectTo = `${env.VITE_APP_URL ?? window.location.origin}/verify-email`;
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: redirectTo },
  });
  if (error) throw new Error(error.message);
}

export async function updatePassword(newPassword: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw new Error(error.message);
}

export async function updateProfileName(userId: string, fullName: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('users')
    .update({ full_name: fullName, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as UserProfile;
}

export async function fetchAccountSnapshot(userId: string): Promise<{
  profile: UserProfile | null;
  credits: CreditBalance | null;
  subscription: SubscriptionRecord | null;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { profile: null, credits: null, subscription: null };
  }

  const [profileRes, creditsRes, subRes] = await Promise.all([
    supabase.from('users').select('*').eq('id', userId).maybeSingle(),
    supabase.from('credits').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('subscriptions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (profileRes.error) {
    console.error('Failed to fetch user profile:', profileRes.error.message);
  }
  if (creditsRes.error) {
    console.error('Failed to fetch credits:', creditsRes.error.message);
  }
  if (subRes.error) {
    console.error('Failed to fetch subscription:', subRes.error.message);
  }

  return {
    profile: (profileRes.data as UserProfile | null) ?? null,
    credits: (creditsRes.data as CreditBalance | null) ?? null,
    subscription: (subRes.data as SubscriptionRecord | null) ?? null,
  };
}
