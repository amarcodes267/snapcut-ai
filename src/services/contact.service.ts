import { httpClient, normalizeError } from '@/lib/axios';
import { env } from '@/lib/env';
import { getSupabaseClient } from '@/lib/supabase';

export interface ContactSubmission {
  name: string;
  email: string;
  subject: string;
  message: string;
  website?: string; // optional honeypot field
}

export interface ContactSubmissionResult {
  success: boolean;
  duplicate?: boolean;
  email_sent?: boolean;
  inquiry_id?: string;
  message?: string;
}

const MAX_LENGTHS = {
  name: 120,
  email: 254,
  subject: 200,
  message: 5000,
} as const;

let inFlightSubmission = false;

function validateClientPayload(payload: ContactSubmission): ContactSubmission {
  const name = payload.name.trim();
  const email = payload.email.trim().toLowerCase();
  const subject = payload.subject.trim();
  const message = payload.message.trim();

  if (name.length < 2 || name.length > MAX_LENGTHS.name) {
    throw new Error('Name must be between 2 and 120 characters.');
  }
  if (email.length < 5 || email.length > MAX_LENGTHS.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new Error('Enter a valid email address.');
  }
  if (subject.length < 3 || subject.length > MAX_LENGTHS.subject) {
    throw new Error('Subject must be between 3 and 200 characters.');
  }
  if (message.length < 10 || message.length > MAX_LENGTHS.message) {
    throw new Error('Message must be between 10 and 5000 characters.');
  }

  return {
    name,
    email,
    subject,
    message,
    website: payload.website?.trim() || undefined,
  };
}

export async function submitContactInquiry(
  payload: ContactSubmission,
): Promise<ContactSubmissionResult> {
  if (inFlightSubmission) {
    throw new Error('Your message is already being submitted. Please wait.');
  }

  const sanitized = validateClientPayload(payload);
  inFlightSubmission = true;

  try {
    if (env.VITE_N8N_CONTACT_WEBHOOK_URL) {
      const response = await httpClient.post<ContactSubmissionResult>(
        env.VITE_N8N_CONTACT_WEBHOOK_URL,
        {
          ...sanitized,
          submitted_at: new Date().toISOString(),
        },
        { timeout: 15_000 },
      );

      const data = response.data;
      if (!data || data.success === false) {
        throw new Error(data?.message || 'Unable to submit inquiry. Please try again.');
      }

      return data;
    }

    // Fallback when n8n contact webhook is unset: write-only insert into dedicated table
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from('contact_inquiries').insert({
        name: sanitized.name,
        email: sanitized.email,
        subject: sanitized.subject,
        message: sanitized.message,
      });
      if (error) throw new Error(error.message);
      return {
        success: true,
        email_sent: false,
        message: 'Your inquiry has been saved. Our team will follow up shortly.',
      };
    }

    throw new Error(
      'Contact delivery is not configured yet. Set VITE_N8N_CONTACT_WEBHOOK_URL or Supabase credentials in your .env file.',
    );
  } catch (err) {
    const normalized = normalizeError(err);
    if (normalized.status === 429) {
      throw new Error('Too many inquiries submitted. Please wait a few minutes before retrying.');
    }
    throw new Error(normalized.message);
  } finally {
    inFlightSubmission = false;
  }
}
