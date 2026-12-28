import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, Search } from 'lucide-react';
import { CodeBlock } from '@/components/shared/CodeBlock';
import { PageHeader } from '@/components/shared/PageHeader';
import { PaginationControls } from '@/components/shared/PaginationControls';
import { QueryErrorState } from '@/components/shared/QueryErrorState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { fetchAdminLogsPage } from '@/services/admin.service';
import type { LogLevel, LogRecord } from '@/types/database';

const LEVELS: Array<{ label: string; value: LogLevel | 'all' }> = [
  { label: 'All', value: 'all' },
  { label: 'Error', value: 'error' },
  { label: 'Warn', value: 'warn' },
  { label: 'Info', value: 'info' },
];

const SOURCES: Array<{ label: string; value: LogRecord['source'] | 'all' }> = [
  { label: 'All Sources', value: 'all' },
  { label: 'n8n_process', value: 'n8n_process' },
  { label: 'n8n_razorpay', value: 'n8n_razorpay' },
  { label: 'n8n_cleanup', value: 'n8n_cleanup' },
  { label: 'public_api', value: 'public_api' },
  { label: 'frontend', value: 'frontend' },
];

const PAGE_SIZE = 25;

export function AdminLogsPage() {
  const [page, setPage] = useState(1);
  const [level, setLevel] = useState<LogLevel | 'all'>('all');
  const [source, setSource] = useState<LogRecord['source'] | 'all'>('all');
  const [search, setSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState<LogRecord | null>(null);

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['admin-logs', page, level, source, search],
    queryFn: () =>
      fetchAdminLogsPage({
        page,
        pageSize: PAGE_SIZE,
        level,
        source,
        search,
      }),
  });

  const logs = data?.rows ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Workflow & API Logs"
        description="Inspect n8n Cloud execution errors, cleanup runs, payment webhooks, and Public API events."
        actions={
          <div className="flex flex-wrap gap-1.5">
            {LEVELS.map((opt) => (
              <Button
                key={opt.value}
                size="sm"
                variant={level === opt.value ? 'neon' : 'outline'}
                onClick={() => {
                  setLevel(opt.value);
                  setPage(1);
                }}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        }
      />

      <Card className="glass-card">
        <CardContent className="p-6 space-y-5">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by event or message..."
                aria-label="Search logs"
                className="pl-9"
              />
            </div>
            <Select
              value={source}
              onValueChange={(val) => {
                setSource(val as LogRecord['source'] | 'all');
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="Source" />
              </SelectTrigger>
              <SelectContent>
                {SOURCES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <QueryErrorState
              message={error instanceof Error ? error.message : 'Unable to load workflow logs.'}
              onRetry={() => refetch()}
            />
          ) : logs.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No matching logs.</p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Level</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>Message</TableHead>
                    <TableHead>Timestamp</TableHead>
                    <TableHead className="text-right">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell>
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
                      </TableCell>
                      <TableCell className="font-mono text-xs text-neon-cyan">{log.source}</TableCell>
                      <TableCell className="font-mono text-xs">{log.event}</TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-md truncate">
                        {log.message}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedLog(log)}
                          aria-label={`Inspect log ${log.event}`}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <PaginationControls
                page={page}
                pageSize={PAGE_SIZE}
                total={total}
                isFetching={isFetching}
                onPageChange={setPage}
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* Metadata Details Modal */}
      <Dialog open={Boolean(selectedLog)} onOpenChange={(open) => !open && setSelectedLog(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">
              {selectedLog?.event}
            </DialogTitle>
            <DialogDescription>
              {selectedLog?.source} ·{' '}
              {selectedLog ? new Date(selectedLog.created_at).toLocaleString() : ''}
            </DialogDescription>
          </DialogHeader>
          {selectedLog && (
            <div className="space-y-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Message</p>
                <p className="text-foreground">{selectedLog.message}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">Metadata (JSON)</p>
                <CodeBlock
                  code={JSON.stringify(selectedLog.metadata ?? {}, null, 2)}
                  language="json"
                  title="log.metadata"
                />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
