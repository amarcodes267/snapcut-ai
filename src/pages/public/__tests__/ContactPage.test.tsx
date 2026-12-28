import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockSubmitContact = vi.fn();
vi.mock('@/services/contact.service', () => ({
  submitContactInquiry: (...args: unknown[]) => mockSubmitContact(...args),
}));

import { ContactPage } from '@/pages/public/ContactPage';

describe('ContactPage', () => {
  beforeEach(() => {
    mockSubmitContact.mockReset();
  });

  it('validates invalid email and short message before submitting', async () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ContactPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: 'not-an-email' } });
    fireEvent.change(screen.getByLabelText(/^Subject$/i), { target: { value: 'Hi!' } });
    fireEvent.change(screen.getByLabelText(/^Message$/i), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: /Send Message/i }));

    expect(await screen.findByText(/valid email/i)).toBeInTheDocument();
    expect(screen.getByText(/at least 10 characters/i)).toBeInTheDocument();
    expect(mockSubmitContact).not.toHaveBeenCalled();
  });

  it('submits valid inquiry and shows confirmation screen', async () => {
    mockSubmitContact.mockResolvedValueOnce({ success: true, email_sent: true });

    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ContactPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'Ada Lovelace' } });
    fireEvent.change(screen.getByLabelText(/^Email$/i), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText(/^Subject$/i), { target: { value: 'API Access' } });
    fireEvent.change(screen.getByLabelText(/^Message$/i), {
      target: { value: 'I would like to integrate the SnapCut AI Public API.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send Message/i }));

    await waitFor(() => expect(mockSubmitContact).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Message received/i)).toBeInTheDocument();
  });
});
