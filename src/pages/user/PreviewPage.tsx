import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Clock, Download, ExternalLink, ImageOff } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { BeforeAfterSlider } from '@/components/shared/BeforeAfterSlider';
import { EmptyState } from '@/components/shared/EmptyState';
import { GuestModeNotice } from '@/components/shared/GuestModeNotice';
import { AUTH_ENABLED } from '@/lib/authMode';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import {
  fetchUploadById,
  recordDownload,
  triggerBrowserDownload,
} from '@/services/upload.service';
import { cn, formatBytes, formatDuration, timeUntil } from '@/lib/utils';

const BG_OPTIONS = [
  { id: 'checker-dark', label: 'Dark Grid' },
  { id: 'checker-light', label: 'Light Grid' },
  { id: 'solid-white', label: 'White' },
  { id: 'solid-black', label: 'Black' },
] as const;

export function PreviewPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuthStore();
  const isGuest = !AUTH_ENABLED && !user;
  const { previewBgMode, setPreviewBgMode } = useUiStore();
  const [downloading, setDownloading] = useState(false);

  const {
    data: upload,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['upload-detail', id, user?.id],
    queryFn: () => fetchUploadById(id!, user!.id),
    enabled: Boolean(id && user?.id),
  });

  const handleDownload = async () => {
    if (!upload?.result_url || downloading) return;
    setDownloading(true);
    try {
      await triggerBrowserDownload(upload.result_url, upload.original_filename);
      await recordDownload(upload.id);
      await refetch();
      toast.success('Transparent PNG downloaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  if (isGuest) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto">
        <PageHeader title="Image Preview" description="Preview and download your processed cutouts." />
        <GuestModeNotice
          title="Saved Previews Require an Account"
          description="Individual saved image previews are protected by per-user Supabase RLS and are temporarily unavailable while login is disabled."
          actionTo="/workspace"
          actionLabel="Open Workspace"
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-5xl mx-auto">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-[420px] w-full rounded-xl" />
      </div>
    );
  }

  if (error || !upload) {
    return (
      <EmptyState
        icon={<ImageOff className="h-6 w-6" />}
        title="Image not found or expired"
        description="Uploads are automatically deleted after 24 hours. Please upload a new image."
        action={
          <Button asChild>
            <Link to="/workspace">Upload New Image</Link>
          </Button>
        }
      />
    );
  }

  const expired = upload.status === 'expired' || new Date(upload.expires_at).getTime() <= Date.now();

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <Button asChild variant="ghost" size="sm">
        <Link to="/downloads">
          <ArrowLeft className="h-4 w-4" /> Back to Downloads
        </Link>
      </Button>

      <PageHeader
        title={upload.original_filename}
        description={`${upload.width}×${upload.height}px · ${formatBytes(upload.file_size_bytes)} · ${upload.ai_provider ?? 'AI Engine'}`}
        actions={
          <>
            {upload.result_url && !expired && (
              <>
                <Button asChild variant="outline">
                  <a href={upload.result_url} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-4 w-4" /> Open Raw
                  </a>
                </Button>
                <Button onClick={handleDownload} disabled={downloading}>
                  <Download className="h-4 w-4" /> {downloading ? 'Downloading...' : 'Download PNG'}
                </Button>
              </>
            )}
          </>
        }
      />

      {/* Background switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground mr-1">Preview backdrop:</span>
          {BG_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPreviewBgMode(opt.id)}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-medium border transition-colors',
                previewBgMode === opt.id
                  ? 'border-neon-cyan bg-neon-cyan/15 text-neon-cyan'
                  : 'border-border text-muted-foreground hover:text-foreground',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <Badge variant={expired ? 'muted' : 'warning'}>
          <Clock className="h-3.5 w-3.5" /> {timeUntil(upload.expires_at)}
        </Badge>
      </div>

      {upload.result_url && !expired ? (
        <BeforeAfterSlider
          originalUrl={upload.original_url}
          resultUrl={upload.result_url}
          bgMode={previewBgMode}
          alt={upload.original_filename}
        />
      ) : (
        <EmptyState
          icon={<ImageOff className="h-6 w-6" />}
          title="Output unavailable"
          description={
            upload.error_message ??
            'This image has passed the 24-hour auto-deletion window and has been removed from temporary storage.'
          }
          action={
            <Button asChild>
              <Link to="/workspace">Process Again</Link>
            </Button>
          }
        />
      )}

      <Card className="glass-card">
        <CardContent className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Status</p>
            <p className="font-semibold capitalize text-foreground mt-0.5">{upload.status}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Processing Time</p>
            <p className="font-mono font-semibold text-neon-cyan mt-0.5">
              {upload.processing_time_ms ? formatDuration(upload.processing_time_ms) : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Downloads</p>
            <p className="font-semibold text-foreground mt-0.5">{upload.download_count}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Format</p>
            <p className="font-semibold uppercase text-foreground mt-0.5">PNG (Transparent)</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
