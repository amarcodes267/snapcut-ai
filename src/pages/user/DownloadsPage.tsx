import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Clock, Download, Eye, FolderOpen, Search, UploadCloud } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { PaginationControls } from '@/components/shared/PaginationControls';
import { QueryErrorState } from '@/components/shared/QueryErrorState';
import { EmptyState } from '@/components/shared/EmptyState';
import { GuestModeNotice } from '@/components/shared/GuestModeNotice';
import { AUTH_ENABLED } from '@/lib/authMode';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthStore } from '@/stores/authStore';
import {
  fetchUserUploadsPage,
  recordDownload,
  triggerBrowserDownload,
} from '@/services/upload.service';
import type { UploadRecord, UploadStatus } from '@/types/database';
import { formatBytes, timeUntil } from '@/lib/utils';

const PAGE_SIZE = 12;

export function DownloadsPage() {
  const { user } = useAuthStore();
  const isGuest = !AUTH_ENABLED && !user;
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<UploadStatus | 'all'>('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['user-uploads-page', user?.id, page, search, statusFilter],
    queryFn: () =>
      fetchUserUploadsPage({
        userId: user!.id,
        page,
        pageSize: PAGE_SIZE,
        search,
        status: statusFilter,
      }),
    enabled: Boolean(user?.id),
  });

  const uploads = data?.rows ?? [];
  const total = data?.total ?? 0;

  if (isGuest) {
    return (
      <div className="space-y-8">
        <PageHeader
          title="Downloads & History"
          description="Your last 7 days of processed images. Active cutouts remain downloadable for 24 hours."
          actions={
            <Button asChild>
              <Link to="/workspace">
                <UploadCloud className="h-4 w-4" /> Open Workspace
              </Link>
            </Button>
          }
        />
        <GuestModeNotice
          title="Download History Requires an Account"
          description="Saved 7-day download history is private per authenticated user and protected by Supabase RLS. It will return automatically once login is restored."
          actionTo="/workspace"
          actionLabel="Open Workspace"
        />
      </div>
    );
  }

  const handleDownload = async (upload: UploadRecord) => {
    if (!upload.result_url || downloadingId === upload.id) return;
    setDownloadingId(upload.id);
    try {
      await triggerBrowserDownload(upload.result_url, upload.original_filename);
      await recordDownload(upload.id);
      await refetch();
      toast.success(`Downloaded ${upload.original_filename}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Downloads & History"
        description="Your last 7 days of processed images. Active cutouts remain downloadable for 24 hours."
        actions={
          <Button asChild>
            <Link to="/workspace">
              <UploadCloud className="h-4 w-4" /> New Upload
            </Link>
          </Button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by filename..."
            aria-label="Search downloads"
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onValueChange={(val) => {
            setStatusFilter(val as UploadStatus | 'all');
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="completed">completed</SelectItem>
            <SelectItem value="failed">failed</SelectItem>
            <SelectItem value="expired">expired</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-xl" />
          ))}
        </div>
      ) : isError ? (
        <QueryErrorState
          message={error instanceof Error ? error.message : 'Unable to load download history.'}
          onRetry={() => refetch()}
        />
      ) : uploads.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="h-6 w-6" />}
          title={search || statusFilter !== 'all' ? 'No matching downloads' : 'No downloads yet'}
          description={
            search || statusFilter !== 'all'
              ? 'Try clearing your search or status filter.'
              : 'Processed transparent PNGs will appear here for 7 days.'
          }
          action={
            <Button asChild>
              <Link to="/workspace">Start Removing Backgrounds</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {uploads.map((item) => {
              const expired =
                item.status === 'expired' || new Date(item.expires_at).getTime() <= Date.now();
              return (
                <Card key={item.id} className="glass-card-hover overflow-hidden flex flex-col">
                  <div className="relative aspect-[4/3] checkerboard border-b border-border/60 overflow-hidden">
                    {item.result_url && !expired ? (
                      <img
                        src={item.result_url}
                        alt={item.original_filename}
                        className="h-full w-full object-contain"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                        {expired ? 'Auto-deleted after 24h' : 'Processing / Unavailable'}
                      </div>
                    )}
                    <Badge
                      className="absolute right-2.5 top-2.5"
                      variant={
                        expired ? 'muted' : item.status === 'completed' ? 'success' : 'warning'
                      }
                    >
                      {expired ? 'expired' : item.status}
                    </Badge>
                  </div>

                  <CardContent className="p-4 flex-1 flex flex-col gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-foreground truncate">
                        {item.original_filename}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2">
                        <span>{formatBytes(item.file_size_bytes)}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {timeUntil(item.expires_at)}
                        </span>
                      </p>
                    </div>

                    <div className="mt-auto flex items-center gap-2">
                      <Button asChild variant="outline" size="sm" className="flex-1">
                        <Link to={`/preview/${item.id}`}>
                          <Eye className="h-3.5 w-3.5" /> Preview
                        </Link>
                      </Button>
                      <Button
                        size="sm"
                        className="flex-1"
                        disabled={!item.result_url || expired || downloadingId === item.id}
                        onClick={() => handleDownload(item)}
                      >
                        <Download className="h-3.5 w-3.5" /> PNG
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <PaginationControls
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            isFetching={isFetching}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
