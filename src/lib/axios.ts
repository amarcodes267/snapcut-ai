import axios, { AxiosError, type AxiosRequestConfig } from 'axios';

export interface NormalizedApiError {
  message: string;
  status?: number;
  code?: string;
}

export const httpClient = axios.create({
  timeout: 45_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function normalizeError(error: unknown): NormalizedApiError {
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<{ message?: string; error?: string }>;
    const serverMsg =
      axiosErr.response?.data?.message || axiosErr.response?.data?.error || axiosErr.message;
    return {
      message: serverMsg || 'Network request failed. Please try again.',
      status: axiosErr.response?.status,
      code: axiosErr.code,
    };
  }
  if (error instanceof Error) {
    return { message: error.message };
  }
  return { message: 'An unexpected error occurred.' };
}

/**
 * Executes an Axios request with exponential backoff retries on transient
 * failures (network errors, 408, 429, and 5xx responses).
 */
export async function requestWithRetry<T>(
  config: AxiosRequestConfig,
  maxRetries = 2,
  baseDelayMs = 600,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await httpClient.request<T>(config);
      return response.data;
    } catch (err) {
      lastError = err;
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      const isRetryable =
        !status || status === 408 || status === 429 || (status >= 500 && status <= 599);
      if (!isRetryable || attempt === maxRetries) {
        break;
      }
      const delay = baseDelayMs * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw new Error(normalizeError(lastError).message);
}
