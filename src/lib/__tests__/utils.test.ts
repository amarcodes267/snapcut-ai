import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatCurrency,
  formatDuration,
  generateApiKey,
  sanitizeFilename,
  sha256Hex,
  timeUntil,
} from '@/lib/utils';

describe('utils', () => {
  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(-10)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1024 * 1024 * 2.5)).toBe('2.5 MB');
  });

  it('formats INR paise into readable currency', () => {
    expect(formatCurrency(99900, 'INR')).toContain('999');
    expect(formatCurrency(0, 'INR')).toContain('0');
  });

  it('formats durations in ms and seconds', () => {
    expect(formatDuration(450)).toBe('450ms');
    expect(formatDuration(2410)).toBe('2.41s');
  });

  it('sanitizes unsafe filenames and caps length', () => {
    expect(sanitizeFilename('my photo (1)!.png')).toBe('my_photo__1__.png');
    expect(sanitizeFilename(`${'a'.repeat(150)}.png`).length).toBeLessThanOrEqual(100);
  });

  it('generates prefixed API keys with unique values', () => {
    const a = generateApiKey();
    const b = generateApiKey();
    expect(a.rawKey.startsWith('sc_live_')).toBe(true);
    expect(a.rawKey).not.toBe(b.rawKey);
    expect(a.prefix).toContain('...');
  });

  it('computes deterministic SHA-256 hex digest', async () => {
    const digest = await sha256Hex('snapcut');
    expect(digest).toHaveLength(64);
    expect(digest).toBe(await sha256Hex('snapcut'));
  });

  it('returns Expired for past dates and remaining time for future dates', () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    expect(timeUntil(past)).toBe('Expired');

    const future = new Date(Date.now() + 2 * 3_600_000 + 10 * 60_000).toISOString();
    expect(timeUntil(future)).toMatch(/2h \d+m left/);
  });
});
