import { describe, expect, it } from 'vitest';
import { getRemainingCredits, hasUnlimitedQuota } from '@/stores/authStore';
import type { CreditBalance, SubscriptionRecord } from '@/types/database';

const baseCredits: CreditBalance = {
  id: 'c1',
  user_id: 'u1',
  daily_quota: 5,
  daily_used: 2,
  pack_credits: 100,
  total_used: 12,
  last_reset_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const activePro: SubscriptionRecord = {
  id: 's1',
  user_id: 'u1',
  plan_id: 'pro_monthly',
  status: 'active',
  razorpay_subscription_id: 'sub_123',
  current_period_start: new Date().toISOString(),
  current_period_end: new Date(Date.now() + 86_400_000).toISOString(),
  cancel_at_period_end: false,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('authStore quota helpers', () => {
  it('grants unlimited quota for active non-expired pro_monthly subscription', () => {
    expect(hasUnlimitedQuota(activePro)).toBe(true);
    const quota = getRemainingCredits(baseCredits, activePro);
    expect(quota.unlimited).toBe(true);
    expect(quota.totalRemaining).toBe(Number.POSITIVE_INFINITY);
  });

  it('denies unlimited quota for expired pro_monthly subscription', () => {
    const expired: SubscriptionRecord = {
      ...activePro,
      current_period_end: new Date(Date.now() - 86_400_000).toISOString(),
    };
    expect(hasUnlimitedQuota(expired)).toBe(false);
  });

  it('calculates remaining daily and pack credits accurately on Free tier', () => {
    const quota = getRemainingCredits(baseCredits, null);
    expect(quota.unlimited).toBe(false);
    expect(quota.dailyRemaining).toBe(3);
    expect(quota.packRemaining).toBe(100);
    expect(quota.totalRemaining).toBe(103);
  });

  it('clamps dailyRemaining to 0 when daily_used exceeds daily_quota', () => {
    const exhausted: CreditBalance = { ...baseCredits, daily_used: 9, pack_credits: 0 };
    const quota = getRemainingCredits(exhausted, null);
    expect(quota.dailyRemaining).toBe(0);
    expect(quota.totalRemaining).toBe(0);
  });
});
