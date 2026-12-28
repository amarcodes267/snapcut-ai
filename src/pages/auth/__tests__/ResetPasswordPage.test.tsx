import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

type AuthListener = (event: string, session: { user: { id: string } } | null) => void;

let authListener: AuthListener | null = null;
const mockGetSession = vi.fn();
const mockUpdatePassword = vi.fn();

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => ({
    auth: {
      getSession: () => mockGetSession(),
      onAuthStateChange: (cb: AuthListener) => {
        authListener = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  }),
  requireSupabase: vi.fn(),
}));

vi.mock('@/services/auth.service', () => ({
  updatePassword: (pw: string) => mockUpdatePassword(pw),
}));

import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    authListener = null;
    mockGetSession.mockReset();
    mockUpdatePassword.mockReset();
    window.history.replaceState({}, '', '/reset-password');
  });

  it('shows expired/invalid message when URL contains error_code=otp_expired', () => {
    window.history.replaceState(
      {},
      '',
      '/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    );
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ResetPasswordPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Reset link expired or invalid/i)).toBeInTheDocument();
    expect(screen.getByText(/Email link is invalid or has expired/i)).toBeInTheDocument();
  });

  it('shows invalid state when no recovery session exists', async () => {
    mockGetSession.mockResolvedValueOnce({ data: { session: null } });
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ResetPasswordPage />
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(screen.getByText(/Reset link expired or invalid/i)).toBeInTheDocument(),
    );
  });

  it('renders password form on PASSWORD_RECOVERY event and updates password', async () => {
    mockGetSession.mockResolvedValueOnce({ data: { session: null } });
    mockUpdatePassword.mockResolvedValueOnce(undefined);

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ResetPasswordPage />
      </MemoryRouter>,
    );

    act(() => {
      authListener?.('PASSWORD_RECOVERY', { user: { id: 'u1' } });
    });

    const pwInput = await screen.findByLabelText(/^New password$/i);
    const confirmInput = screen.getByLabelText(/Confirm new password/i);
    fireEvent.change(pwInput, { target: { value: 'StrongPass1' } });
    fireEvent.change(confirmInput, { target: { value: 'StrongPass1' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => expect(mockUpdatePassword).toHaveBeenCalledWith('StrongPass1'));
    expect(await screen.findByText(/Password updated/i)).toBeInTheDocument();
  });

  it('waits for PKCE/hash recovery event instead of flashing invalid when code param is present', async () => {
    window.history.replaceState({}, '', '/reset-password?code=pkce_exchange_123');
    mockGetSession.mockResolvedValueOnce({ data: { session: null } });

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ResetPasswordPage />
      </MemoryRouter>,
    );

    // Wait a tick for getSession() to settle and confirm it stays in checking state
    await waitFor(() => expect(mockGetSession).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/Validating your password reset link/i)).toBeInTheDocument();

    act(() => {
      authListener?.('PASSWORD_RECOVERY', { user: { id: 'u1' } });
    });

    expect(await screen.findByLabelText(/^New password$/i)).toBeInTheDocument();
  });
});
