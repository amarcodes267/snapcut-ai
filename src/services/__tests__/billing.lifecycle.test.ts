import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getRemainingCredits, hasUnlimitedQuota } from '@/stores/authStore';
import type { CreditBalance, SubscriptionRecord } from '@/types/database';

const mockRpc = vi.fn();

vi.mock('@/lib/supabase', () => ({
  requireSupabase: () => ({
    rpc: mockRpc,
  }),
  getSupabaseClient: () => null,
}));

import { cancelOrResumeMySubscription } from '@/services/billing.service';

const baseCredits: CreditBalance = {
  id: 'c1',
  user_id: 'u1',
  daily_quota: 5,
  daily_used: 3,
  pack_credits: 20,
  total_used: 15,
  last_reset_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const activeProSub: SubscriptionRecord = {
  id: 'sub-1',
  user_id: 'u1',
  plan_id: 'pro_monthly',
  status: 'active',
  razorpay_subscription_id: null,
  current_period_start: new Date(Date.now() - 86_400_000).toISOString(),
  current_period_end: new Date(Date.now() + 29 * 86_400_000).toISOString(),
  cancel_at_period_end: false,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('subscription cancellation & expiry lifecycle', () => {
  beforeEach(() => {
    mockRpc.mockReset();
  });

  it('keeps Pro access active when cancel_at_period_end is true before period end', () => {
    const cancellingSub: SubscriptionRecord = {
      ...activeProSub,
      cancel_at_period_end: true,
    };
    expect(hasUnlimitedQuota(cancellingSub)).toBe(true);
    expect(getRemainingCredits(baseCredits, cancellingSub).unlimited).toBe(true);
  });

  it('reverts quota to Free plan immediately after period end expires', () => {
    const expiredSub: SubscriptionRecord = {
      ...activeProSub,
      cancel_at_period_end: true,
      current_period_end: new Date(Date.now() - 60_000).toISOString(),
    };
    expect(hasUnlimitedQuota(expiredSub)).toBe(false);
    const quota = getRemainingCredits(baseCredits, expiredSub);
    expect(quota.unlimited).toBe(false);
    expect(quota.dailyRemaining).toBe(2);
    expect(quota.packRemaining).toBe(20);
  });

  it('reverts quota to Free plan when subscription status is cancelled or expired', () => {
    expect(hasUnlimitedQuota({ ...activeProSub, status: 'cancelled' })).toBe(false);
    expect(hasUnlimitedQuota({ ...activeProSub, status: 'expired' })).toBe(false);
  });

  it('calls cancel_my_subscription RPC with p_cancel=true for cancellation', async () => {
    mockRpc.mockResolvedValueOnce({
      data: {
        ok: true,
        duplicate: false,
        status: 200,
        subscription_id: 'sub-1',
        cancel_at_period_end: true,
        message: 'Pro Monthly pass will end at the close of your current paid period.',
      },
      error: null,
    });

    const res = await cancelOrResumeMySubscription(true);
    expect(mockRpc).toHaveBeenCalledWith('cancel_my_subscription', { p_cancel: true });
    expect(res.ok).toBe(true);
    expect(res.cancel_at_period_end).toBe(true);
  });

  it('handles duplicate cancellation idempotently', async () => {
    mockRpc.mockResolvedValueOnce({
      data: {
        ok: true,
        duplicate: true,
        status: 200,
        cancel_at_period_end: true,
        message: 'Cancellation at period end is already scheduled.',
      },
      error: null,
    });

    const res = await cancelOrResumeMySubscription(true);
    expect(res.ok).toBe(true);
    expect(res.duplicate).toBe(true);
  });

  it('throws on unauthorized or rejected cancellation', async () => {
    mockRpc.mockResolvedValueOnce({
      data: {
        ok: false,
        status: 401,
        reason: 'unauthorized',
        message: 'Authentication required.',
      },
      error: null,
    });

    await expect(cancelOrResumeMySubscription(true)).rejects.toThrow(/Authentication required/i);
  });

  it('supports reverting scheduled cancellation with p_cancel=false', async () => {
    mockRpc.mockResolvedValueOnce({
      data: {
        ok: true,
        duplicate: false,
        status: 200,
        cancel_at_period_end: false,
        message: 'Scheduled cancellation removed.',
      },
      error: null,
    });

    const res = await cancelOrResumeMySubscription(false);
    expect(mockRpc).toHaveBeenCalledWith('cancel_my_subscription', { p_cancel: false });
    expect(res.cancel_at_period_end).toBe(false);
  });
});
