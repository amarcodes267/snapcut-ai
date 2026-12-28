import axios from 'axios';
import { UPLOAD_LIMITS } from '@/lib/constants';
import { env, integrationStatus } from '@/lib/env';
import { requestWithRetry } from '@/lib/axios';
import { requireSupabase } from '@/lib/supabase';
import { sanitizeFilename } from '@/lib/utils';
import type { UploadRecord } from '@/types/database';

export interface ValidatedImageMeta {
  width: number;
  height: number;
  mimeType: string;
  sizeBytes: number;
  filename: string;
}

export interface CloudinaryUploadResponse {
  secure_url: string;
  public_id: string;
  width: number;
  height: number;
  bytes: number;
  format: string;
}

export interface N8nProcessResponse {
  upload_id: string;
  result_url: string;
  result_public_id: string;
  processing_time_ms: number;
  ai_provider: string;
  expires_at: string;
  credits_remaining?: number;
}

/**
 * Validates file type, byte size (<= 10 MB), and pixel dimensions (<= 5000x5000)
 * strictly inside the browser before any network upload occurs.
 */
export function validateImageFile(file: File): Promise<ValidatedImageMeta> {
  return new Promise((resolve, reject) => {
    const allowed = UPLOAD_LIMITS.ALLOWED_MIME_TYPES as readonly string[];
    if (!allowed.includes(file.type)) {
      reject(new Error('Unsupported format. Please upload a JPG, PNG, or WEBP image.'));
      return;
    }

    if (file.size <= 0) {
      reject(new Error('Selected file appears to be empty.'));
      return;
    }

    if (file.size > UPLOAD_LIMITS.MAX_FILE_SIZE_BYTES) {
      reject(new Error(`File exceeds the ${UPLOAD_LIMITS.MAX_FILE_SIZE_LABEL} maximum size limit.`));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      URL.revokeObjectURL(objectUrl);

      if (width > UPLOAD_LIMITS.MAX_DIMENSION_PX || height > UPLOAD_LIMITS.MAX_DIMENSION_PX) {
        reject(
          new Error(
            `Image resolution (${width}x${height}) exceeds the ${UPLOAD_LIMITS.MAX_DIMENSION_PX}x${UPLOAD_LIMITS.MAX_DIMENSION_PX} limit.`,
          ),
        );
        return;
      }

      if (width === 0 || height === 0) {
        reject(new Error('Could not read image dimensions. The file may be corrupted.'));
        return;
      }

      resolve({
        width,
        height,
        mimeType: file.type,
        sizeBytes: file.size,
        filename: sanitizeFilename(file.name),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Invalid or corrupted image file.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Step 3: Upload validated source image directly to Cloudinary temporary folder (`snapcut-temp/inputs`).
 * Assets are auto-deleted after 24 hours by the scheduled n8n cleanup workflow.
 */
export async function uploadToCloudinaryTemp(
  file: File,
  onProgress?: (pct: number) => void,
): Promise<CloudinaryUploadResponse> {
  if (!integrationStatus.cloudinary || !env.VITE_CLOUDINARY_CLOUD_NAME || !env.VITE_CLOUDINARY_UPLOAD_PRESET) {
    throw new Error(
      'Cloudinary is not configured. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in your .env file.',
    );
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', env.VITE_CLOUDINARY_UPLOAD_PRESET);
  formData.append('folder', 'snapcut-temp/inputs');
  formData.append('tags', 'snapcut_temp,ttl_24h');

  const endpoint = `https://api.cloudinary.com/v1_1/${env.VITE_CLOUDINARY_CLOUD_NAME}/image/upload`;
  const response = await axios.post<CloudinaryUploadResponse>(endpoint, formData, {
    timeout: 60_000,
    onUploadProgress: (evt) => {
      if (evt.total && onProgress) {
        onProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
      }
    },
  });

  if (!response.data.secure_url || !response.data.public_id) {
    throw new Error('Cloudinary did not return a valid temporary URL.');
  }

  return response.data;
}

/**
 * Builds Cloudinary's built-in AI background removal delivery URL (replaces
 * deprecated remove.bg API with zero extra API keys).
 */
export function buildCloudinaryBgRemovalUrl(cloudName: string, publicId: string): string {
  const safeId = publicId.replace(/^\/+|\/+$/g, '');
  return `https://res.cloudinary.com/${cloudName}/image/upload/e_background_removal/f_png/${safeId}.png`;
}

/**
 * Polls Cloudinary's on-the-fly e_background_removal endpoint (first request
 * may return HTTP 423 while AI cutout finishes rendering).
 */
export async function waitForCloudinaryCutout(
  url: string,
  maxAttempts = 8,
  delayMs = 2000,
): Promise<number> {
  const started = Date.now();
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const res = await fetch(url, { method: 'GET' });
    if (res.ok) {
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.startsWith('image/')) {
        return Math.max(1, Date.now() - started);
      }
      throw new Error('Cloudinary did not return a valid cutout image.');
    }

    if (res.status === 423) {
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      break;
    }

    const cldErr = res.headers.get('x-cld-error');
    if (cldErr) {
      throw new Error(cldErr);
    }
    throw new Error(`Background removal failed (HTTP ${res.status}). Please try another image.`);
  }
  throw new Error('Background removal timed out. Please retry in a moment.');
}

/**
 * Step 4: Trigger n8n Cloud background removal webhook with JWT Bearer token.
 * n8n fetches the image from Cloudinary, calls the AI provider, uploads the
 * transparent PNG to Cloudinary, saves metadata to Supabase, and returns the result URL.
 */
export async function processImageWithN8n(params: {
  accessToken: string;
  userId: string;
  originalUrl: string;
  originalPublicId: string;
  originalFilename: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  mimeType: string;
}): Promise<N8nProcessResponse> {
  if (!integrationStatus.n8nProcess || !env.VITE_N8N_PROCESS_WEBHOOK_URL) {
    throw new Error(
      'n8n processing webhook is not configured. Set VITE_N8N_PROCESS_WEBHOOK_URL in your .env file.',
    );
  }

  // Non-idempotent POST (workflow 01 generates a new bg_<uuid> per call): do not auto-retry
  const data = await requestWithRetry<N8nProcessResponse>(
    {
      method: 'POST',
      url: env.VITE_N8N_PROCESS_WEBHOOK_URL,
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      data: {
        user_id: params.userId,
        original_url: params.originalUrl,
        original_public_id: params.originalPublicId,
        original_filename: params.originalFilename,
        file_size_bytes: params.fileSizeBytes,
        width: params.width,
        height: params.height,
        mime_type: params.mimeType,
        output_format: 'png',
      },
      timeout: 60_000,
    },
    0,
  );

  if (!data?.result_url || !data?.upload_id) {
    throw new Error('AI processing pipeline did not return a valid cutout result URL.');
  }

  return data;
}

/**
 * Fetches the authenticated user's upload history for the past 7 days.
 */
export async function fetchUserUploads(userId: string): Promise<UploadRecord[]> {
  const supabase = requireSupabase();
  const sevenDaysAgo = new Date(
    Date.now() - UPLOAD_LIMITS.HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data, error } = await supabase
    .from('uploads')
    .select('*')
    .eq('user_id', userId)
    .gte('created_at', sevenDaysAgo)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);
  return (data ?? []) as UploadRecord[];
}

export async function fetchUserUploadsPage(params: {
  userId: string;
  page: number;
  pageSize: number;
  search?: string;
  status?: UploadRecord['status'] | 'all';
}): Promise<{ rows: UploadRecord[]; total: number }> {
  const supabase = requireSupabase();
  const sevenDaysAgo = new Date(
    Date.now() - UPLOAD_LIMITS.HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = supabase
    .from('uploads')
    .select('*', { count: 'exact' })
    .eq('user_id', params.userId)
    .gte('created_at', sevenDaysAgo)
    .order('created_at', { ascending: false });

  if (params.status && params.status !== 'all') {
    query = query.eq('status', params.status);
  }

  const term = (params.search ?? '').trim().replace(/[%_\\,()]/g, '').slice(0, 100);
  if (term) {
    query = query.ilike('original_filename', `%${term}%`);
  }

  const { data, count, error } = await query.range(from, to);
  if (error) throw new Error(error.message);

  return {
    rows: (data ?? []) as UploadRecord[],
    total: count ?? 0,
  };
}

export async function fetchUploadById(uploadId: string, userId: string): Promise<UploadRecord> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('uploads')
    .select('*')
    .eq('id', uploadId)
    .eq('user_id', userId)
    .single();

  if (error) throw new Error(error.message);
  return data as UploadRecord;
}

export async function recordDownload(
  uploadOrId: string | Pick<UploadRecord, 'id'>,
): Promise<boolean> {
  const uploadId = typeof uploadOrId === 'string' ? uploadOrId : uploadOrId.id;
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('increment_download_count', {
    p_upload_id: uploadId,
  });

  if (error) {
    console.error('Failed to record download count:', error.message);
    return false;
  }

  const result = data as { ok?: boolean; reason?: string } | null;
  if (result && result.ok === false) {
    console.error('Download count update rejected:', result.reason ?? 'unknown_reason');
    return false;
  }

  return true;
}

export async function triggerBrowserDownload(url: string, originalFilename: string): Promise<void> {
  const baseName = originalFilename.replace(/\.[^/.]+$/, '');
  const downloadName = `${baseName}-snapcut.png`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Could not fetch cutout image. It may have expired after 24 hours.');
  }
  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = downloadName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
}
