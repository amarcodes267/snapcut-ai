import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Session, User } from '@supabase/supabase-js';
import type { UserProfile } from '@/types/database';
import { useAuthStore } from '@/stores/authStore';

const mockSignOut = vi.fn().mockResolvedValue(undefined);
vi.mock('@/services/auth.service', () => ({
  signOutUser: () => mockSignOut(),
  fetchAccountSnapshot: vi.fn(),
}));

import { AdminRoute, ProtectedRoute } from '@/components/auth/ProtectedRoute';

const makeSession = (id: string, email: string): Session =>
  ({
    access_token: 'mock-token',
    refresh_token: 'mock-refresh',
    expires_in: 3600,
    token_type: 'bearer',
    user: { id, email } as User,
  }) as Session;

const makeProfile = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  id: 'u1',
  email: 'user@example.com',
  full_name: 'Test User',
  avatar_url: null,
  role: 'user',
  is_active: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  ...overrides,
});

function renderRoutes(initialEntry: string) {
  return render(
    <MemoryRouter
      initialEntries={[initialEntry]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/contact" element={<div>Contact Page</div>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<div>Dashboard Content</div>} />
          <Route path="/workspace" element={<div>Workspace Content</div>} />
        </Route>
        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<div>Admin Console Content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProtectedRoute & AdminRoute', () => {
  beforeEach(() => {
    mockSignOut.mockClear();
    useAuthStore.setState({
      session: null,
      user: null,
      profile: null,
      credits: null,
      subscription: null,
      isInitialized: true,
      isAccountLoading: false,
    });
  });

  it('redirects unauthenticated users to /login', () => {
    renderRoutes('/dashboard');
    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('renders dashboard for authenticated active user', () => {
    useAuthStore.setState({
      session: makeSession('u1', 'user@example.com'),
      user: { id: 'u1', email: 'user@example.com' } as User,
      profile: makeProfile(),
    });
    renderRoutes('/dashboard');
    expect(screen.getByText('Dashboard Content')).toBeInTheDocument();
  });

  it('blocks suspended users from dashboard and allows sign out', async () => {
    useAuthStore.setState({
      session: makeSession('u1', 'user@example.com'),
      user: { id: 'u1', email: 'user@example.com' } as User,
      profile: makeProfile({ is_active: false }),
    });
    renderRoutes('/dashboard');
    expect(screen.getByText('Account Suspended')).toBeInTheDocument();
    expect(screen.queryByText('Dashboard Content')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
    expect(useAuthStore.getState().session).toBeNull();
    expect(useAuthStore.getState().profile).toBeNull();
  });

  it('blocks suspended users from workspace', () => {
    useAuthStore.setState({
      session: makeSession('u1', 'user@example.com'),
      user: { id: 'u1', email: 'user@example.com' } as User,
      profile: makeProfile({ is_active: false }),
    });
    renderRoutes('/workspace');
    expect(screen.getByText('Account Suspended')).toBeInTheDocument();
    expect(screen.queryByText('Workspace Content')).not.toBeInTheDocument();
  });

  it('allows active admin into admin routes', () => {
    useAuthStore.setState({
      session: makeSession('a1', 'admin@example.com'),
      user: { id: 'a1', email: 'admin@example.com' } as User,
      profile: makeProfile({ id: 'a1', role: 'admin', is_active: true }),
    });
    renderRoutes('/admin');
    expect(screen.getByText('Admin Console Content')).toBeInTheDocument();
  });

  it('blocks normal users from admin routes', () => {
    useAuthStore.setState({
      session: makeSession('u1', 'user@example.com'),
      user: { id: 'u1', email: 'user@example.com' } as User,
      profile: makeProfile({ role: 'user', is_active: true }),
    });
    renderRoutes('/admin');
    expect(screen.getByText('Admin Access Required')).toBeInTheDocument();
  });

  it('shows loading state instead of flashing Admin Access Required while profile loads', () => {
    useAuthStore.setState({
      session: makeSession('a1', 'admin@example.com'),
      user: { id: 'a1', email: 'admin@example.com' } as User,
      profile: null,
      isInitialized: true,
      isAccountLoading: true,
    });
    renderRoutes('/admin');
    expect(screen.getByRole('status', { name: /loading account/i })).toBeInTheDocument();
    expect(screen.queryByText('Admin Access Required')).not.toBeInTheDocument();
  });

  it('clears stale profile data immediately when switching users', () => {
    useAuthStore.setState({
      session: makeSession('a1', 'admin@example.com'),
      user: { id: 'a1', email: 'admin@example.com' } as User,
      profile: makeProfile({ id: 'a1', role: 'admin' }),
    });

    useAuthStore.getState().setSession(makeSession('u2', 'other@example.com'));
    expect(useAuthStore.getState().profile).toBeNull();
    expect(useAuthStore.getState().user?.id).toBe('u2');
  });
});
