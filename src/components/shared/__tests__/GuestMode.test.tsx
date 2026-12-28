import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AdminAuthDisabledPage, GuestModeNotice } from '@/components/shared/GuestModeNotice';

const routerFuture = { v7_startTransition: true, v7_relativeSplatPath: true };

describe('GuestModeNotice & AdminAuthDisabledPage', () => {
  it('renders GuestModeNotice with action link when provided', () => {
    render(
      <MemoryRouter future={routerFuture}>
        <GuestModeNotice
          title="Guest AI Active"
          description="Try live cutouts without logging in."
          actionTo="/workspace"
          actionLabel="Open Workspace"
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Guest AI Active');
    expect(screen.getByRole('link', { name: /Open Workspace/i })).toHaveAttribute(
      'href',
      '/workspace',
    );
  });

  it('locks admin console behind security explanation when auth is disabled', () => {
    render(
      <MemoryRouter future={routerFuture}>
        <AdminAuthDisabledPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Admin Console Unavailable/i)).toBeInTheDocument();
    expect(screen.getByText(/never exposed publicly/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open Workspace/i })).toHaveAttribute(
      'href',
      '/workspace',
    );
  });
});
