import { afterEach, describe, expect, it, vi } from 'vitest';
import { UPLOAD_LIMITS } from '@/lib/constants';

const mockRpc = vi.fn();

vi.mock('@/lib/env', () => ({
  env: {
    VITE_N8N_PROCESS_WEBHOOK_URL: undefined,
  },
  integrationStatus: {
    supabase: false,
    cloudinary: false,
    n8nProcess: false,
    razorpay: false,
    publicApi: false,
  },
}));

vi.mock('@/lib/supabase', () => ({
  requireSupabase: () => ({
    rpc: mockRpc,
  }),
  getSupabaseClient: () => null,
}));

import {
  buildCloudinaryBgRemovalUrl,
  processImageWithN8n,
  recordDownload,
  validateImageFile,
  waitForCloudinaryCutout,
} from '@/services/upload.service';

class MockImage {
  naturalWidth = 0;
  naturalHeight = 0;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private mode: 'ok' | 'error';
  constructor(width = 800, height = 600, mode: 'ok' | 'error' = 'ok') {
    this.naturalWidth = width;
    this.naturalHeight = height;
    this.mode = mode;
  }
  set src(_value: string) {
    setTimeout(() => {
      if (this.mode === 'error') this.onerror?.();
      else this.onload?.();
    }, 0);
  }
}

describe('validateImageFile & upload service', () => {
  const OriginalImage = globalThis.Image;

  afterEach(() => {
    globalThis.Image = OriginalImage;
    mockRpc.mockReset();
    vi.restoreAllMocks();
  });

  it('rejects unsupported MIME types', async () => {
    const file = new File(['hello'], 'doc.pdf', { type: 'application/pdf' });
    await expect(validateImageFile(file)).rejects.toThrow(/Unsupported format/i);
  });

  it('rejects empty image files', async () => {
    const file = new File([], 'empty.png', { type: 'image/png' });
    await expect(validateImageFile(file)).rejects.toThrow(/empty/i);
  });

  it('rejects files larger than 10 MB', async () => {
    const oversized = new Uint8Array(UPLOAD_LIMITS.MAX_FILE_SIZE_BYTES + 1);
    const file = new File([oversized], 'huge.jpg', { type: 'image/jpeg' });
    await expect(validateImageFile(file)).rejects.toThrow(/10 MB/i);
  });

  it('accepts valid PNG and JPEG images within dimension limits', async () => {
    globalThis.Image = class extends MockImage {
      constructor() {
        super(1200, 900, 'ok');
      }
    } as unknown as typeof Image;

    const png = new File([new Uint8Array([1, 2, 3])], 'my photo!.png', { type: 'image/png' });
    const meta = await validateImageFile(png);
    expect(meta).toEqual({
      width: 1200,
      height: 900,
      mimeType: 'image/png',
      sizeBytes: 3,
      filename: 'my_photo_.png',
    });

    const jpg = new File([new Uint8Array([1, 2, 3])], 'shot.jpg', { type: 'image/jpeg' });
    await expect(validateImageFile(jpg)).resolves.toMatchObject({
      width: 1200,
      mimeType: 'image/jpeg',
    });
  });

  it('rejects images exceeding 5000x5000 dimensions', async () => {
    globalThis.Image = class extends MockImage {
      constructor() {
        super(5001, 4000, 'ok');
      }
    } as unknown as typeof Image;

    const file = new File([new Uint8Array([1])], 'big.png', { type: 'image/png' });
    await expect(validateImageFile(file)).rejects.toThrow(/5000x5000/i);
  });

  it('rejects corrupted or unreadable images', async () => {
    globalThis.Image = class extends MockImage {
      constructor() {
        super(0, 0, 'error');
      }
    } as unknown as typeof Image;

    const file = new File([new Uint8Array([1])], 'broken.webp', { type: 'image/webp' });
    await expect(validateImageFile(file)).rejects.toThrow(/corrupted/i);
  });

  it('rejects zero-dimension images', async () => {
    globalThis.Image = class extends MockImage {
      constructor() {
        super(0, 0, 'ok');
      }
    } as unknown as typeof Image;

    const file = new File([new Uint8Array([1])], 'zero.png', { type: 'image/png' });
    await expect(validateImageFile(file)).rejects.toThrow(/dimensions/i);
  });

  it('records download count via atomic RPC and handles rejection/errors', async () => {
    mockRpc.mockResolvedValueOnce({ data: { ok: true, download_count: 3 }, error: null });
    expect(await recordDownload('upload-123')).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith('increment_download_count', { p_upload_id: 'upload-123' });

    mockRpc.mockResolvedValueOnce({ data: { ok: false, reason: 'upload_expired' }, error: null });
    expect(await recordDownload('upload-123')).toBe(false);

    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'forbidden' } });
    expect(await recordDownload('upload-123')).toBe(false);
  });

  it('throws clear error when n8n process webhook is not configured', async () => {
    await expect(
      processImageWithN8n({
        accessToken: 'jwt',
        userId: 'u1',
        originalUrl: 'https://res.cloudinary.com/demo/image/upload/snapcut-temp/inputs/a.png',
        originalPublicId: 'snapcut-temp/inputs/a',
        originalFilename: 'a.png',
        fileSizeBytes: 100,
        width: 100,
        height: 100,
        mimeType: 'image/png',
      }),
    ).rejects.toThrow(/n8n processing webhook is not configured/i);
  });

  it('builds Cloudinary e_background_removal URL cleanly without leading/trailing slashes', () => {
    expect(buildCloudinaryBgRemovalUrl('vmu0fuch', '/snapcut-temp/inputs/abc123/')).toBe(
      'https://res.cloudinary.com/vmu0fuch/image/upload/e_background_removal/f_png/snapcut-temp/inputs/abc123.png',
    );
  });

  it('waitForCloudinaryCutout retries HTTP 423 then resolves on image/png 200', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 423 }))
      .mockResolvedValueOnce(
        new Response('png', { status: 200, headers: { 'content-type': 'image/png' } }),
      );

    const ms = await waitForCloudinaryCutout('https://res.cloudinary.com/demo/test.png', 3, 1);
    expect(ms).toBeGreaterThanOrEqual(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('waitForCloudinaryCutout surfaces x-cld-error header and rejects timeouts', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, {
        status: 400,
        headers: { 'x-cld-error': 'Image is too small for background_removal (less than 64x64)' },
      }),
    );

    await expect(
      waitForCloudinaryCutout('https://res.cloudinary.com/demo/tiny.png', 2, 1),
    ).rejects.toThrow(/64x64/i);

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 423 }));
    await expect(
      waitForCloudinaryCutout('https://res.cloudinary.com/demo/slow.png', 2, 1),
    ).rejects.toThrow(/timed out/i);
  });
});
