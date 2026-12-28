import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import type { CreditBalance, SubscriptionRecord, UserProfile } from '@/types/database';

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  credits: CreditBalance | null;
  subscription: SubscriptionRecord | null;
  isInitialized: boolean;
  isAccountLoading: boolean;
  setSession: (session: Session | null) => void;
  setAccountData: (data: {
    profile: UserProfile | null;
    credits: CreditBalance | null;
    subscription: SubscriptionRecord | null;
  }) => void;
  setInitialized: (value: boolean) => void;
  setAccountLoading: (loading: boolean) => void;
  reset: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  profile: null,
  credits: null,
  subscription: null,
  isInitialized: false,
  isAccountLoading: false,
  setSession: (session) =>
    set((state) => {
      const nextUserId = session?.user?.id ?? null;
      const prevUserId = state.user?.id ?? null;
      const changedUser = nextUserId !== prevUserId;
      return {
        session,
        user: session?.user ?? null,
        // Clear stale account data immediately whenever the authenticated user changes
        ...(changedUser
          ? {
              profile: null,
              credits: null,
              subscription: null,
            }
          : {}),
      };
    }),
  setAccountData: ({ profile, credits, subscription }) =>
    set({
      profile,
      credits,
      subscription,
    }),
  setInitialized: (isInitialized) => set({ isInitialized }),
  setAccountLoading: (isAccountLoading) => set({ isAccountLoading }),
  reset: () =>
    set({
      session: null,
      user: null,
      profile: null,
      credits: null,
      subscription: null,
      isAccountLoading: false,
    }),
}));

export function hasUnlimitedQuota(subscription: SubscriptionRecord | null): boolean {
  if (!subscription) return false;
  if (subscription.plan_id !== 'pro_monthly') return false;
  if (subscription.status !== 'active') return false;
  if (!subscription.current_period_end) return true;
  return new Date(subscription.current_period_end).getTime() > Date.now();
}

export function getRemainingCredits(
  credits: CreditBalance | null,
  subscription: SubscriptionRecord | null,
): { unlimited: boolean; dailyRemaining: number; packRemaining: number; totalRemaining: number } {
  if (hasUnlimitedQuota(subscription)) {
    return {
      unlimited: true,
      dailyRemaining: Number.POSITIVE_INFINITY,
      packRemaining: credits?.pack_credits ?? 0,
      totalRemaining: Number.POSITIVE_INFINITY,
    };
  }
  const dailyRemaining = Math.max(0, (credits?.daily_quota ?? 5) - (credits?.daily_used ?? 0));
  const packRemaining = Math.max(0, credits?.pack_credits ?? 0);
  return {
    unlimited: false,
    dailyRemaining,
    packRemaining,
    totalRemaining: dailyRemaining + packRemaining,
  };
}
