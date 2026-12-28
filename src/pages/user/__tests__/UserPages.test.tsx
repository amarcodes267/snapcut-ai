import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { User } from '@supabase/supabase-js';
import type { SubscriptionRecord, UserProfile } from '@/types/database';
import { useAuthStore } from '@/stores/authStore';

const mockFetchUserApiKeys = vi.fn();
const mockFetchUserTransactions = vi.fn();
const mockCancelOrResume = vi.fn();
const mockUpdateProfileName = vi.fn();
const mockFetchAccountSnapshot = vi.fn();

vi.mock('@/lib/env', async () => {
  const actual = await vi.importActual<typeof import('@/lib/env')>('@/lib/env');
  return {
    ...actual,
    integrationStatus: {
      supabase: true,
      cloudinary: false,
      n8nProcess: false,
      razorpay: false,
      publicApi: false,
    },
    missingIntegrations: ['cloudinary', 'n8nProcess', 'razorpay', 'publicApi'],
  };
});

vi.mock('@/services/apikeys.service', () => ({
  fetchUserApiKeys: (...args: unknown[]) => mockFetchUserApiKeys(...args),
  createApiKey: vi.fn(),
  toggleApiKeyStatus: vi.fn(),
  deleteApiKey: vi.fn(),
}));

vi.mock('@/services/billing.service', () => ({
  fetchUserTransactions: (...args: unknown[]) => mockFetchUserTransactions(...args),
  cancelOrResumeMySubscription: (...args: unknown[]) => mockCancelOrResume(...args),
  createRazorpayOrder: vi.fn(),
  openRazorpayCheckout: vi.fn(),
  verifyRazorpayPayment: vi.fn(),
}));

vi.mock('@/services/auth.service', () => ({
  updateProfileName: (...args: unknown[]) => mockUpdateProfileName(...args),
  updatePassword: vi.fn(),
  fetchAccountSnapshot: (...args: unknown[]) => mockFetchAccountSnapshot(...args),
}));

import { ApiKeysPage } from '@/pages/user/ApiKeysPage';
import { CreditsPage } from '@/pages/user/CreditsPage';
import { SettingsPage } from '@/pages/user/SettingsPage';
import { BillingPage } from '@/pages/user/BillingPage';

function withProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const baseProfile: UserProfile = {
  id: 'u1',
  email: 'user@example.com',
  full_name: 'Priya Sharma',
  avatar_url: null,
  role: 'user',
  is_active: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const activePro: SubscriptionRecord = {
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

describe('User pages integration & error states', () => {
  beforeEach(() => {
    mockFetchUserApiKeys.mockReset();
    mockFetchUserTransactions.mockReset();
    mockCancelOrResume.mockReset();
    mockUpdateProfileName.mockReset();
    mockFetchAccountSnapshot.mockReset();
    useAuthStore.setState({
      session: null,
      user: { id: 'u1', email: 'user@example.com' } as User,
      profile: baseProfile,
      credits: null,
      subscription: null,
      isInitialized: true,
      isAccountLoading: false,
    });
  });

  it('ApiKeysPage restricts Free users and enables creation for Pro users', async () => {
    mockFetchUserApiKeys.mockResolvedValue([]);
    const { unmount } = withProviders(<ApiKeysPage />);
    expect(screen.getByText(/B2B Public API access is a/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create API Key/i })).toBeDisabled();
    unmount();

    useAuthStore.setState({ subscription: activePro });
    withProviders(<ApiKeysPage />);
    expect(await screen.findByRole('button', { name: /Create API Key/i })).not.toBeDisabled();
  });

  it('ApiKeysPage displays retryable error state when loading fails', async () => {
    mockFetchUserApiKeys.mockRejectedValueOnce(new Error('DB unreachable'));
    useAuthStore.setState({ subscription: activePro });
    withProviders(<ApiKeysPage />);
    expect(await screen.findByText(/DB unreachable/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
  });

  it('CreditsPage shows Razorpay config notice and disables Buy buttons when unconfigured', () => {
    withProviders(<CreditsPage />);
    expect(screen.getByText(/Environment configuration required/i)).toBeInTheDocument();
    const buyButtons = screen.getAllByRole('button', { name: /Buy \d+ Credits/i });
    expect(buyButtons.length).toBe(3);
    for (const btn of buyButtons) {
      expect(btn).toBeDisabled();
    }
  });

  it('SettingsPage hydrates fullName when profile arrives asynchronously', async () => {
    useAuthStore.setState({ profile: null, isAccountLoading: true });
    const { rerender } = withProviders(<SettingsPage />);
    const nameInput = screen.getByLabelText(/Full Name/i) as HTMLInputElement;
    expect(nameInput.value).toBe('');

    act(() => {
      useAuthStore.setState({ profile: baseProfile, isAccountLoading: false });
    });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <SettingsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await waitFor(() => expect((screen.getByLabelText(/Full Name/i) as HTMLInputElement).value).toBe('Priya Sharma'));
  });

  it('BillingPage renders cancellation dialog and invokes cancelOrResumeMySubscription(true)', async () => {
    mockFetchUserTransactions.mockResolvedValue([]);
    mockCancelOrResume.mockResolvedValueOnce({
      ok: true,
      duplicate: false,
      status: 200,
      message: 'Pro Monthly pass will end at the close of your current paid period.',
    });
    mockFetchAccountSnapshot.mockResolvedValueOnce({
      profile: baseProfile,
      credits: null,
      subscription: { ...activePro, cancel_at_period_end: true },
    });

    useAuthStore.setState({ subscription: activePro });
    withProviders(<BillingPage />);

    fireEvent.click(screen.getByRole('button', { name: /Cancel at Period End/i }));
    expect(await screen.findByText(/Cancel Pro Monthly Pass\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Cancellation/i }));

    await waitFor(() => expect(mockCancelOrResume).toHaveBeenCalledWith(true));
  });
});
