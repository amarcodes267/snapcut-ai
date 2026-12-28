/**
 * Temporary Authentication Mode Flag
 *
 * Set `AUTH_ENABLED = false` to expose the public-facing guest experience
 * without login/signup UI or route redirects while keeping ALL existing
 * authentication pages, Supabase tables, RLS policies, triggers, and n8n
 * JWT checks intact for seamless restoration later.
 *
 * See `docs/TEMPORARY_AUTH_REMOVAL.md` for full restoration instructions.
 */
export const AUTH_ENABLED = true;
