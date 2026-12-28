import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Crown,
  IndianRupee,
  Timer,
  Users,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { QueryErrorState } from '@/components/shared/QueryErrorState';
import { StatCard } from '@/components/shared/StatCard';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { fetchAdminOverview } from '@/services/admin.service';
import { formatCurrency, formatDuration } from '@/lib/utils';

export function AdminDashboardPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: fetchAdminOverview,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="space-y-8">
        <PageHeader
          title="Admin Dashboard"
          description="Real-time SaaS overview of users, AI processing health, and verified Razorpay revenue."
          badge={<Badge variant="purple">Operations</Badge>}
        />
        <QueryErrorState
          message={error instanceof Error ? error.message : 'Unable to load admin overview metrics.'}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Admin Dashboard"
        description="Real-time SaaS overview of users, AI processing health, and verified Razorpay revenue."
        badge={<Badge variant="purple">Operations</Badge>}
      />

      <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <StatCard
          label="Total Users"
          value={data.totalUsers}
          hint={`${data.activeUsers} active accounts`}
          icon={<Users className="h-5 w-5" />}
          accent="blue"
        />
        <StatCard
          label="Active Pro"
          value={data.activeProSubscriptions}
          hint={`${data.totalTransactions} total orders`}
          icon={<Crown className="h-5 w-5" />}
          accent="purple"
        />
        <StatCard
          label="Revenue"
          value={formatCurrency(data.totalRevenuePaise)}
          hint="Verified paid orders"
          icon={<IndianRupee className="h-5 w-5" />}
          accent="cyan"
        />
        <StatCard
          label="Avg Speed"
          value={data.avgProcessingMs ? formatDuration(data.avgProcessingMs) : '—'}
          hint="Recent completed sample"
          icon={<Timer className="h-5 w-5" />}
          accent="cyan"
        />
        <StatCard
          label="Failed Jobs"
          value={data.failedUploads}
          hint={`${data.completedUploads} ok / ${data.totalUploads} exact total`}
          icon={<AlertTriangle className="h-5 w-5" />}
          accent="error"
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-neon-cyan" /> Recent Processing Jobs
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!data.recentUploads.length ? (
              <p className="text-sm text-muted-foreground py-6 text-center">No uploads logged yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>File</TableHead>
                    <TableHead>Provider</TableHead>
                    <TableHead>Speed</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recentUploads.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="max-w-[160px] truncate text-xs font-medium">
                        {u.original_filename}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {u.ai_provider ?? '—'}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-neon-cyan">
                        {u.processing_time_ms ? formatDuration(u.processing_time_ms) : '—'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            u.status === 'completed'
                              ? 'success'
                              : u.status === 'failed'
                                ? 'destructive'
                                : 'muted'
                          }
                        >
                          {u.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="glass-card">
          <CardHeader>
            <CardTitle>Latest Workflow Logs</CardTitle>
          </CardHeader>
          <CardContent>
            {!data.recentLogs.length ? (
              <p className="text-sm text-muted-foreground py-6 text-center">No logs recorded yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                {data.recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-border/60 bg-neon-bg/50 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-foreground">{log.event}</span>
                      <Badge
                        variant={
                          log.level === 'error'
                            ? 'destructive'
                            : log.level === 'warn'
                              ? 'warning'
                              : 'default'
                        }
                      >
                        {log.level}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">{log.message}</p>
                    <p className="text-[11px] text-muted-foreground/70">
                      {log.source} · {new Date(log.created_at).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
