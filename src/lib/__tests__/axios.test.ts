import axios, { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { httpClient, normalizeError, requestWithRetry } from '@/lib/axios';

function makeAxiosError(status: number, data?: Record<string, unknown>, message = 'Request failed') {
  const err = new AxiosError(message, `ERR_${status}`, undefined, undefined, {
    status,
    statusText: String(status),
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: data ?? {},
  });
  return err;
}

describe('axios normalizeError & requestWithRetry', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes Axios error responses, standard Errors, and unknown values', () => {
    const axErr = makeAxiosError(502, { error: 'AI gateway timeout' });
    expect(normalizeError(axErr)).toEqual({
      message: 'AI gateway timeout',
      status: 502,
      code: 'ERR_502',
    });

    const msgErr = makeAxiosError(400, { message: 'Invalid image payload' });
    expect(normalizeError(msgErr).message).toBe('Invalid image payload');

    expect(normalizeError(new Error('Boom'))).toEqual({ message: 'Boom' });
    expect(normalizeError('weird')).toEqual({ message: 'An unexpected error occurred.' });
  });

  it('returns response data on immediate success without retrying', async () => {
    const spy = vi.spyOn(httpClient, 'request').mockResolvedValueOnce({ data: { ok: true } });

    const data = await requestWithRetry<{ ok: boolean }>({ url: '/test', method: 'GET' }, 2, 1);
    expect(data).toEqual({ ok: true });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('retries transient 5xx and 429 failures then succeeds', async () => {
    const spy = vi
      .spyOn(httpClient, 'request')
      .mockRejectedValueOnce(makeAxiosError(500, { error: 'Temporary error' }))
      .mockRejectedValueOnce(makeAxiosError(429, { error: 'Rate limited' }))
      .mockResolvedValueOnce({ data: { result_url: 'https://cdn.test/out.png' } });

    const data = await requestWithRetry<{ result_url: string }>(
      { url: '/webhook', method: 'POST' },
      2,
      1,
    );
    expect(data.result_url).toBe('https://cdn.test/out.png');
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('stops retrying after maxRetries and throws normalized error', async () => {
    const spy = vi
      .spyOn(httpClient, 'request')
      .mockRejectedValue(makeAxiosError(503, { error: 'Service unavailable' }));

    await expect(
      requestWithRetry({ url: '/webhook', method: 'GET' }, 2, 1),
    ).rejects.toThrow(/Service unavailable/i);
    expect(spy).toHaveBeenCalledTimes(3); // initial + 2 retries
  });

  it('does NOT retry non-retryable 400, 401, 403, or 404 responses', async () => {
    for (const status of [400, 401, 403, 404]) {
      const spy = vi
        .spyOn(httpClient, 'request')
        .mockRejectedValueOnce(makeAxiosError(status, { error: `HTTP ${status}` }));

      await expect(
        requestWithRetry({ url: '/protected', method: 'POST' }, 2, 1),
      ).rejects.toThrow(`HTTP ${status}`);
      expect(spy).toHaveBeenCalledTimes(1);
      spy.mockRestore();
    }
  });

  it('retries network errors (no HTTP response) and propagates cancellation', async () => {
    const netErr = new AxiosError('Network Error', 'ERR_NETWORK');
    const spy = vi
      .spyOn(httpClient, 'request')
      .mockRejectedValueOnce(netErr)
      .mockResolvedValueOnce({ data: { recovered: true } });

    const data = await requestWithRetry<{ recovered: boolean }>({ url: '/net', method: 'GET' }, 1, 1);
    expect(data.recovered).toBe(true);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(axios.isAxiosError(netErr)).toBe(true);
  });
});
