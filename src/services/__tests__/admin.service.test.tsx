import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryErrorState } from '@/components/shared/QueryErrorState';
import { PaginationControls } from '@/components/shared/PaginationControls';

const mockFrom = vi.fn();
const mockRpc = vi.fn();

vi.mock('@/lib/supabase', () => ({
  requireSupabase: () => ({
    from: mockFrom,
    rpc: mockRpc,
  }),
  getSupabaseClient: () => null,
}));

import {
  fetchAdminOverview,
  sanitizeSearchTerm,
  updateUserActiveStatus,
  updateUserRole,
} from '@/services/admin.service';

function makeChain(result: unknown) {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn(self);
  chain.eq = vi.fn(self);
  chain.or = vi.fn(self);
  chain.not = vi.fn(self);
  chain.order = vi.fn(self);
  chain.limit = vi.fn(self);
  chain.update = vi.fn(self);
  chain.then = (resolve: (v: unknown) => void) => resolve(result);
  return chain;
}

describe('admin.service hardening', () => {
  beforeEach(() => {
    mockFrom.mockReset();
    mockRpc.mockReset();
    mockRpc.mockResolvedValue({
      data: { total_revenue_paise: 124800, paid_count: 2 },
      error: null,
    });
  });

  it('sanitizes PostgREST wildcard and filter injection characters in search input', () => {
    expect(sanitizeSearchTerm('  alice%_\\(admin),bob  ')).toBe('aliceadminbob');
  });

  it('prevents an admin from demoting or suspending their own account', async () => {
    await expect(updateUserRole('admin-1', 'user', 'admin-1')).rejects.toThrow(
      /cannot demote your own/i,
    );
    await expect(updateUserActiveStatus('admin-1', false, 'admin-1')).rejects.toThrow(
      /cannot suspend your own/i,
    );
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('uses exact count queries for totalUploads instead of capping at 200', async () => {
    const responses = [
      { count: 42, data: null, error: null }, // totalUsers
      { count: 40, data: null, error: null }, // activeUsers
      { count: 7, data: null, error: null }, // activeProSubscriptions
      { count: 1523, data: null, error: null }, // totalUploads (beyond 200!)
      { count: 1500, data: null, error: null }, // completedUploads
      { count: 23, data: null, error: null }, // failedUploads
      { count: 19, data: null, error: null }, // totalTransactions
      { count: null, data: [], error: null }, // recentUploads
      { count: null, data: [{ processing_time_ms: 2000 }, { processing_time_ms: 4000 }], error: null }, // timings
      { count: null, data: [], error: null }, // logs
    ];
    let idx = 0;
    mockFrom.mockImplementation(() => makeChain(responses[idx++]));

    const overview = await fetchAdminOverview();
    expect(overview.totalUploads).toBe(1523);
    expect(overview.totalUsers).toBe(42);
    expect(overview.activeUsers).toBe(40);
    expect(overview.activeProSubscriptions).toBe(7);
    expect(overview.completedUploads).toBe(1500);
    expect(overview.failedUploads).toBe(23);
    expect(overview.totalRevenuePaise).toBe(124800);
    expect(overview.avgProcessingMs).toBe(3000);
    expect(mockRpc).toHaveBeenCalledWith('get_admin_revenue_summary');
  });

  it('throws on Supabase query errors instead of returning silent zeros', async () => {
    const responses = [
      { count: null, data: null, error: { message: 'permission denied' } },
      { count: 0, data: null, error: null },
      { count: 0, data: null, error: null },
      { count: 0, data: null, error: null },
      { count: 0, data: null, error: null },
      { count: 0, data: null, error: null },
      { count: 0, data: null, error: null },
      { count: null, data: [], error: null },
      { count: null, data: [], error: null },
      { count: null, data: [], error: null },
    ];
    let idx = 0;
    mockFrom.mockImplementation(() => makeChain(responses[idx++]));

    await expect(fetchAdminOverview()).rejects.toThrow(/permission denied/i);
  });
});

describe('QueryErrorState & PaginationControls', () => {
  it('renders error message and invokes retry handler', () => {
    const onRetry = vi.fn();
    render(<QueryErrorState message="Database offline" onRetry={onRetry} />);
    expect(screen.getByText('Database offline')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('handles pagination bounds and calls onPageChange', () => {
    const onPageChange = vi.fn();
    render(
      <PaginationControls page={1} pageSize={20} total={55} onPageChange={onPageChange} />,
    );
    expect(screen.getByRole('button', { name: /previous page/i })).toBeDisabled();
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /next page/i }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});
