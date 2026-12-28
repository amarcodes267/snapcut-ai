import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { User } from '@supabase/supabase-js';
import { useAuthStore } from '@/stores/authStore';

const mockFetchUsers = vi.fn();
const mockFetchLogs = vi.fn();
const mockFetchPayments = vi.fn();

vi.mock('@/services/admin.service', () => ({
  fetchAdminUsersPage: (...args: unknown[]) => mockFetchUsers(...args),
  fetchAdminLogsPage: (...args: unknown[]) => mockFetchLogs(...args),
  fetchAdminPaymentsPage: (...args: unknown[]) => mockFetchPayments(...args),
  updateUserRole: vi.fn(),
  updateUserActiveStatus: vi.fn(),
}));

import { AdminUsersPage } from '@/pages/admin/AdminUsersPage';
import { AdminLogsPage } from '@/pages/admin/AdminLogsPage';
import { AdminPaymentsPage } from '@/pages/admin/AdminPaymentsPage';

function withProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Admin pages interactions & error states', () => {
  beforeEach(() => {
    mockFetchUsers.mockReset();
    mockFetchLogs.mockReset();
    mockFetchPayments.mockReset();
    useAuthStore.setState({
      user: { id: 'admin-1', email: 'admin@example.com' } as User,
      isInitialized: true,
      isAccountLoading: false,
    });
  });

  it('AdminUsersPage disables self-demotion and self-suspension controls', async () => {
    mockFetchUsers.mockResolvedValueOnce({
      rows: [
        {
          id: 'admin-1',
          email: 'admin@example.com',
          full_name: 'Owner Admin',
          avatar_url: null,
          role: 'admin',
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: 'user-2',
          email: 'bob@example.com',
          full_name: 'Bob',
          avatar_url: null,
          role: 'user',
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ],
      total: 2,
    });

    withProviders(<AdminUsersPage />);
    expect(await screen.findByText('Owner Admin')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getByText('Protected')).toBeInTheDocument();
    expect(
      screen.getByRole('switch', { name: /Toggle active status for admin@example\.com/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole('switch', { name: /Toggle active status for bob@example\.com/i }),
    ).not.toBeDisabled();
  });

  it('AdminLogsPage opens metadata modal for inspecting JSON log payloads', async () => {
    mockFetchLogs.mockResolvedValueOnce({
      rows: [
        {
          id: 'log-1',
          user_id: null,
          source: 'n8n_cleanup',
          level: 'info',
          event: 'cleanup_24h_executed',
          message: 'Cleanup success',
          metadata: { assets_deleted: 4, uploads_purged: 2 },
          ip_address: null,
          created_at: new Date().toISOString(),
        },
      ],
      total: 1,
    });

    withProviders(<AdminLogsPage />);
    expect(await screen.findByText('cleanup_24h_executed')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Inspect log cleanup_24h_executed/i }));
    expect(await screen.findByText(/"assets_deleted": 4/)).toBeInTheDocument();
  });

  it('AdminPaymentsPage shows QueryErrorState and dashes instead of fake zeros on failure', async () => {
    mockFetchPayments.mockRejectedValueOnce(new Error('Payments query failed'));
    withProviders(<AdminPaymentsPage />);
    expect(await screen.findByText(/Payments query failed/i)).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3);
  });
});
