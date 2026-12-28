import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Clock,
  Coins,
  Download,
  ImageIcon,
  Sparkles,
  UploadCloud,
  Zap,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { QueryErrorState } from '@/components/shared/QueryErrorState';
import { StatCard } from '@/components/shared/StatCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfigNoticeBanner } from '@/components/shared/ConfigNoticeBanner';
import { GuestModeNotice } from '@/components/shared/GuestModeNotice';
import { AUTH_ENABLED } from '@/lib/authMode';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getRemainingCredits, useAuthStore } from '@/stores/authStore';
import { fetchUserUploads } from '@/services/upload.service';
import { formatBytes, formatDuration, timeUntil } from '@/lib/utils';

export function DashboardPage() {
  const { user, credits, subscription } = useAuthStore();
  const isGuest = !AUTH_ENABLED && !user;
  const quota = getRemainingCredits(credits, subscription);

  const { data: uploads, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['user-uploads', user?.id],
    queryFn: () => fetchUserUploads(user!.id),
    enabled: Boolean(user?.id),
  });

  if (isGuest) {
    return (
      <div className="space-y-8">
        <PageHeader
          title="Dashboard"
          description="Explore SnapCut AI features in temporary guest mode."
          actions={
            <Button asChild>
              <Link to="/workspace">
                <UploadCloud className="h-4 w-4" /> Open Workspace
              </Link>
            </Button>
          }
        />
        <GuestModeNotice
          title="Account Dashboard Paused in Guest Mode"
          description="Personal upload history, credit balances, and subscription metrics require a signed-in account. Authentication is temporarily disabled without using a fake user—you can still explore the workspace, pricing, API docs, and contact page."
          actionTo="/workspace"
          actionLabel="Go to Workspace"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          <StatCard label="Session Mode" value="Guest" hint="No login required" icon={<Coins className="h-5 w-5" />} accent="cyan" />
          <StatCard label="Max File Size" value="10 MB" hint="JPG, PNG, WEBP" icon={<ImageIcon className="h-5 w-5" />} accent="blue" />
          <StatCard label="Auto-Delete TTL" value="24 Hours" hint="Zero permanent storage" icon={<Clock className="h-5 w-5" />} accent="cyan" />
          <StatCard label="Public API" value="Pro Plan" hint="Docs available openly" icon={<Sparkles className="h-5 w-5" />} accent="purple" />
        </div>
      </div>
    );
  }

  const completedCount = (uploads ?? []).filter((u) => u.status === 'completed').length;
  const totalDownloads = (uploads ?? []).reduce((acc, u) => acc + (u.download_count ?? 0), 0);
  const dailyPct = quota.unlimited
    ? 100
    : Math.min(100, Math.round(((credits?.daily_used ?? 0) / (credits?.daily_quota ?? 5)) * 100));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        description="Monitor your 7-day upload history, credit usage, and active plan."
        actions={
          <Button asChild>
            <Link to="/workspace">
              <UploadCloud className="h-4 w-4" /> New Cutout
            </Link>
          </Button>
        }
      />

      <ConfigNoticeBanner onlyKeys={['supabase', 'cloudinary', 'n8nProcess']} />

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          label="Remaining Quota"
          value={quota.unlimited ? 'Unlimited' : quota.totalRemaining}
          hint={
            quota.unlimited
              ? 'Pro Monthly active'
              : `${quota.dailyRemaining} daily · ${quota.packRemaining} pack credits`
          }
          icon={<Coins className="h-5 w-5" />}
          accent={quota.unlimited ? 'purple' : 'cyan'}
        />
        <StatCard
          label="Processed (7 Days)"
          value={isLoading ? '...' : completedCount}
          hint="Auto-deleted after 24 hours"
          icon={<ImageIcon className="h-5 w-5" />}
          accent="blue"
        />
        <StatCard
          label="Total Downloads"
          value={isLoading ? '...' : totalDownloads}
          hint="Transparent PNG exports"
          icon={<Download className="h-5 w-5" />}
          accent="cyan"
        />
        <StatCard
          label="Subscription"
          value={quota.unlimited ? 'Pro Monthly' : 'Free Plan'}
          hint={quota.unlimited ? 'Priority queue enabled' : '5 images / day'}
          icon={<Sparkles className="h-5 w-5" />}
          accent="purple"
        />
      </div>

      {/* Daily Quota Bar */}
      {!quota.unlimited && (
        <Card className="glass-card">
          <CardContent className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <Zap className="h-4 w-4 text-neon-cyan" />
                Daily Free Quota ({credits?.daily_used ?? 0} / {credits?.daily_quota ?? 5} used)
              </div>
              <Link to="/billing" className="text-xs font-medium text-neon-cyan hover:underline">
                Upgrade for unlimited →
              </Link>
            </div>
            <Progress value={dailyPct} />
          </CardContent>
        </Card>
      )}

      {/* Recent Uploads */}
      <Card className="glass-card">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Uploads (Last 7 Days)</CardTitle>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link to="/downloads">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <QueryErrorState
              message={error instanceof Error ? error.message : 'Unable to load recent uploads.'}
              onRetry={() => refetch()}
            />
          ) : !uploads || uploads.length === 0 ? (
            <EmptyState
              icon={<UploadCloud className="h-6 w-6" />}
              title="No uploads yet"
              description="Upload your first JPG, PNG, or WEBP image to remove its background in under 5 seconds."
              action={
                <Button asChild>
                  <Link to="/workspace">Open Upload Workspace</Link>
                </Button>
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>File</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Size</TableHead>
                  <TableHead>Speed</TableHead>
                  <TableHead>Retention</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {uploads.slice(0, 8).map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium max-w-[200px] truncate">
                      {u.original_filename}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          u.status === 'completed'
                            ? 'success'
                            : u.status === 'failed'
                              ? 'destructive'
                              : u.status === 'expired'
                                ? 'muted'
                                : 'warning'
                        }
                      >
                        {u.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatBytes(u.file_size_bytes)}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-neon-cyan">
                      {u.processing_time_ms ? formatDuration(u.processing_time_ms) : '—'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {timeUntil(u.expires_at)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="outline" size="sm">
                        <Link to={`/preview/${u.id}`}>Preview</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
