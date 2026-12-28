import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockSignInWithPassword = vi.fn();
const mockSignUp = vi.fn();
const mockResetPasswordForEmail = vi.fn();
const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockFrom = vi.fn();
let mockSupabaseConfigured = true;

vi.mock('@/lib/supabase', () => ({
  requireSupabase: () => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      signUp: mockSignUp,
      resetPasswordForEmail: mockResetPasswordForEmail,
    },
    from: mockFrom,
  }),
  getSupabaseClient: () =>
    mockSupabaseConfigured
      ? {
          from: mockFrom,
        }
      : null,
}));

vi.mock('@/lib/env', () => ({
  env: {
    VITE_N8N_CONTACT_WEBHOOK_URL: undefined,
  },
}));

import {
  fetchAccountSnapshot,
  sendPasswordReset,
  signInWithEmail,
  signUpWithEmail,
} from '@/services/auth.service';
import { createApiKey, deleteApiKey, toggleApiKeyStatus } from '@/services/apikeys.service';
import { submitContactInquiry } from '@/services/contact.service';

describe('auth, apikeys & contact services', () => {
  beforeEach(() => {
    mockSupabaseConfigured = true;
    mockSignInWithPassword.mockReset();
    mockSignUp.mockReset();
    mockResetPasswordForEmail.mockReset();
    mockInsert.mockReset();
    mockUpdate.mockReset();
    mockDelete.mockReset();
    mockFrom.mockReset();
  });

  it('signs in with email and propagates Supabase errors', async () => {
    mockSignInWithPassword.mockResolvedValueOnce({ data: { session: {} }, error: null });
    await expect(signInWithEmail({ email: 'a@b.com', password: 'Password1' })).resolves.toBeTruthy();

    mockSignInWithPassword.mockResolvedValueOnce({
      data: null,
      error: { message: 'Invalid login credentials' },
    });
    await expect(signInWithEmail({ email: 'a@b.com', password: 'wrong' })).rejects.toThrow(
      /Invalid login credentials/i,
    );
  });

  it('uses /verify-email redirect on signup and /reset-password on password reset', async () => {
    mockSignUp.mockResolvedValueOnce({ data: {}, error: null });
    await signUpWithEmail({ email: 'a@b.com', password: 'Password1', fullName: 'Ada' });
    expect(mockSignUp.mock.calls[0][0].options.emailRedirectTo).toContain('/verify-email');

    mockResetPasswordForEmail.mockResolvedValueOnce({ error: null });
    await sendPasswordReset('a@b.com');
    expect(mockResetPasswordForEmail.mock.calls[0][1].redirectTo).toContain('/reset-password');
  });

  it('returns null account snapshot cleanly when Supabase is unconfigured', async () => {
    mockSupabaseConfigured = false;
    const snap = await fetchAccountSnapshot('u1');
    expect(snap).toEqual({ profile: null, credits: null, subscription: null });
  });

  it('creates SHA-256 hashed API key without client-supplied rate_limit_per_min', async () => {
    mockFrom.mockReturnValueOnce({
      insert: (payload: Record<string, unknown>) => {
        mockInsert(payload);
        return {
          select: () => ({
            single: async () => ({
              data: { id: 'k1', ...payload },
              error: null,
            }),
          }),
        };
      },
    });

    const { rawKey, record } = await createApiKey({ userId: 'u1', name: 'Shopify Sync' });
    expect(rawKey.startsWith('sc_live_')).toBe(true);
    expect(record.id).toBe('k1');
    const inserted = mockInsert.mock.calls[0][0] as Record<string, unknown>;
    expect(inserted).not.toHaveProperty('rate_limit_per_min');
    expect(String(inserted.key_hash)).toHaveLength(64);
  });

  it('toggles and deletes API keys and propagates RLS errors', async () => {
    mockFrom.mockReturnValueOnce({
      update: () => ({
        eq: () => ({
          eq: async () => ({ error: null }),
        }),
      }),
    });
    await expect(toggleApiKeyStatus('k1', 'u1', false)).resolves.toBeUndefined();

    mockFrom.mockReturnValueOnce({
      delete: () => ({
        eq: () => ({
          eq: async () => ({ error: { message: 'row level security violation' } }),
        }),
      }),
    });
    await expect(deleteApiKey('k1', 'u1')).rejects.toThrow(/row level security/i);
  });

  it('validates contact fields before network or database calls', async () => {
    await expect(
      submitContactInquiry({ name: 'A', email: 'a@b.com', subject: 'Hello', message: 'Long enough message' }),
    ).rejects.toThrow(/Name must be between 2 and 120/i);

    await expect(
      submitContactInquiry({ name: 'Ada', email: 'bad-email', subject: 'Hello', message: 'Long enough message' }),
    ).rejects.toThrow(/valid email/i);

    await expect(
      submitContactInquiry({
        name: 'Ada',
        email: 'ada@b.com',
        subject: 'Hello',
        message: 'x'.repeat(5001),
      }),
    ).rejects.toThrow(/Message must be between 10 and 5000/i);
  });

  it('falls back to dedicated contact_inquiries table when webhook URL is unset', async () => {
    mockFrom.mockImplementation((table: string) => {
      expect(table).toBe('contact_inquiries');
      return {
        insert: async (payload: Record<string, unknown>) => {
          mockInsert(payload);
          return { error: null };
        },
      };
    });

    const result = await submitContactInquiry({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      subject: 'Enterprise pricing',
      message: 'We need high-volume API access.',
    });

    expect(result.success).toBe(true);
    expect(result.email_sent).toBe(false);
    expect(mockInsert).toHaveBeenCalledWith({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      subject: 'Enterprise pricing',
      message: 'We need high-volume API access.',
    });
  });
});
