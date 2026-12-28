import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { IndianRupee, Search } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { PaginationControls } from '@/components/shared/PaginationControls';
import { QueryErrorState } from '@/components/shared/QueryErrorState';
import { StatCard } from '@/components/shared/StatCard';
import { Badge } from '@/components/ui/badge';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { fetchAdminPaymentsPage } from '@/services/admin.service';
import { formatCurrency } from '@/lib/utils';
import type { TransactionStatus } from '@/types/database';

const PAGE_SIZE = 20;

export function AdminPaymentsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TransactionStatus | 'all'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['admin-payments', page, search, statusFilter, dateFrom, dateTo],
    queryFn: () =>
      fetchAdminPaymentsPage({
        page,
        pageSize: PAGE_SIZE,
        search,
        status: statusFilter,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
  });

  const txs = data?.rows ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Payments & Revenue"
        description="Audit Razorpay orders, verified payments, subscriptions, and credit pack purchases."
      />

      <div className="grid sm:grid-cols-3 gap-5">
        <StatCard
          label="Gross Paid Revenue"
          value={isError ? '—' : formatCurrency(data?.paidRevenuePaise ?? 0)}
          icon={<IndianRupee className="h-5 w-5" />}
          accent="cyan"
        />
        <StatCard
          label="Verified Payments"
          value={isError ? '—' : (data?.paidCount ?? 0)}
          icon={<IndianRupee className="h-5 w-5" />}
          accent="purple"
        />
        <StatCard
          label="Matching Orders"
          value={isError ? '—' : total}
          icon={<IndianRupee className="h-5 w-5" />}
          accent="blue"
        />
      </div>

      <Card className="glass-card">
        <CardContent className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative md:col-span-2">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search order ID or plan/pack..."
                aria-label="Search payments"
                className="pl-9"
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val as TransactionStatus | 'all');
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="paid">paid</SelectItem>
                <SelectItem value="created">created</SelectItem>
                <SelectItem value="failed">failed</SelectItem>
                <SelectItem value="refunded">refunded</SelectItem>
              </SelectContent>
            </Select>
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="date"
                aria-label="From date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
              />
              <Input
                type="date"
                aria-label="To date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <QueryErrorState
              message={error instanceof Error ? error.message : 'Unable to load payment transactions.'}
              onRetry={() => refetch()}
            />
          ) : txs.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              No matching payment transactions.
            </p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order ID</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Plan / Pack</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {txs.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="font-mono text-xs">{tx.razorpay_order_id}</TableCell>
                      <TableCell className="capitalize text-xs">{tx.type.replace('_', ' ')}</TableCell>
                      <TableCell className="text-xs font-medium">{tx.plan_or_pack_id}</TableCell>
                      <TableCell className="font-semibold">
                        {formatCurrency(tx.amount_paise, tx.currency)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            tx.status === 'paid'
                              ? 'success'
                              : tx.status === 'failed'
                                ? 'destructive'
                                : 'warning'
                          }
                        >
                          {tx.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(tx.created_at).toLocaleString()}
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
    </div>
  );
}
