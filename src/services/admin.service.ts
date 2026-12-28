import { requireSupabase } from '@/lib/supabase';
import type {
  LogLevel,
  LogRecord,
  TransactionRecord,
  TransactionStatus,
  UploadRecord,
  UserProfile,
  UserRole,
} from '@/types/database';

export interface PaginatedResult<T> {
  rows: T[];
  total: number;
}

export interface AdminOverviewMetrics {
  totalUsers: number;
  activeUsers: number;
  activeProSubscriptions: number;
  totalUploads: number;
  completedUploads: number;
  failedUploads: number;
  totalTransactions: number;
  avgProcessingMs: number;
  totalRevenuePaise: number;
  recentUploads: UploadRecord[];
  recentLogs: LogRecord[];
}

/**
 * Escapes PostgREST filter/ILIKE special characters so user search strings
 * cannot alter `.or(...)` filter syntax or broaden wildcard scans.
 */
export function sanitizeSearchTerm(raw: string): string {
  return raw.trim().replace(/[%_\\,()]/g, '').slice(0, 100);
}

function assertNoError(error: { message: string } | null, context: string): void {
  if (error) {
    throw new Error(`${context}: ${error.message}`);
  }
}

async function fetchRevenueSummary(): Promise<{ totalRevenuePaise: number; paidCount: number }> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('get_admin_revenue_summary');
  assertNoError(error, 'Failed to fetch paid revenue summary');
  const summary = (data ?? {}) as { total_revenue_paise?: number | string; paid_count?: number | string };
  return {
    totalRevenuePaise: Number(summary.total_revenue_paise ?? 0),
    paidCount: Number(summary.paid_count ?? 0),
  };
}

export async function fetchAdminOverview(): Promise<AdminOverviewMetrics> {
  const supabase = requireSupabase();
  const nowIso = new Date().toISOString();

  const [
    usersCountRes,
    activeUsersCountRes,
    subsCountRes,
    uploadsCountRes,
    completedCountRes,
    failedCountRes,
    txCountRes,
    recentUploadsRes,
    timingRes,
    revenueSummary,
    logsRes,
  ] = await Promise.all([
    supabase.from('users').select('id', { count: 'exact', head: true }),
    supabase.from('users').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase
      .from('subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('plan_id', 'pro_monthly')
      .eq('status', 'active')
      .or(`current_period_end.is.null,current_period_end.gt.${nowIso}`),
    supabase.from('uploads').select('id', { count: 'exact', head: true }),
    supabase.from('uploads').select('id', { count: 'exact', head: true }).eq('status', 'completed'),
    supabase.from('uploads').select('id', { count: 'exact', head: true }).eq('status', 'failed'),
    supabase.from('transactions').select('id', { count: 'exact', head: true }),
    supabase
      .from('uploads')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('uploads')
      .select('processing_time_ms')
      .eq('status', 'completed')
      .not('processing_time_ms', 'is', null)
      .order('created_at', { ascending: false })
      .limit(200),
    fetchRevenueSummary(),
    supabase.from('logs').select('*').order('created_at', { ascending: false }).limit(20),
  ]);

  assertNoError(usersCountRes.error, 'Failed to count users');
  assertNoError(activeUsersCountRes.error, 'Failed to count active users');
  assertNoError(subsCountRes.error, 'Failed to count active Pro subscriptions');
  assertNoError(uploadsCountRes.error, 'Failed to count uploads');
  assertNoError(completedCountRes.error, 'Failed to count completed uploads');
  assertNoError(failedCountRes.error, 'Failed to count failed uploads');
  assertNoError(txCountRes.error, 'Failed to count transactions');
  assertNoError(recentUploadsRes.error, 'Failed to fetch recent uploads');
  assertNoError(timingRes.error, 'Failed to fetch processing timings');
  assertNoError(logsRes.error, 'Failed to fetch recent logs');

  const timingRows = (timingRes.data ?? []) as Array<{ processing_time_ms: number | null }>;
  const validTimings = timingRows.filter((r) => typeof r.processing_time_ms === 'number');
  const avgProcessingMs =
    validTimings.length > 0
      ? validTimings.reduce((acc, row) => acc + (row.processing_time_ms ?? 0), 0) /
        validTimings.length
      : 0;

  return {
    totalUsers: usersCountRes.count ?? 0,
    activeUsers: activeUsersCountRes.count ?? 0,
    activeProSubscriptions: subsCountRes.count ?? 0,
    totalUploads: uploadsCountRes.count ?? 0,
    completedUploads: completedCountRes.count ?? 0,
    failedUploads: failedCountRes.count ?? 0,
    totalTransactions: txCountRes.count ?? 0,
    avgProcessingMs,
    totalRevenuePaise: revenueSummary.totalRevenuePaise,
    recentUploads: (recentUploadsRes.data ?? []) as UploadRecord[],
    recentLogs: (logsRes.data ?? []) as LogRecord[],
  };
}

export async function fetchAdminUsersPage(params: {
  page: number;
  pageSize: number;
  search?: string;
  role?: UserRole | 'all';
  status?: 'all' | 'active' | 'suspended';
}): Promise<PaginatedResult<UserProfile>> {
  const supabase = requireSupabase();
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = supabase
    .from('users')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false });

  if (params.role && params.role !== 'all') {
    query = query.eq('role', params.role);
  }
  if (params.status === 'active') {
    query = query.eq('is_active', true);
  } else if (params.status === 'suspended') {
    query = query.eq('is_active', false);
  }

  const term = params.search ? sanitizeSearchTerm(params.search) : '';
  if (term) {
    query = query.or(`email.ilike.%${term}%,full_name.ilike.%${term}%`);
  }

  const { data, count, error } = await query.range(from, to);
  assertNoError(error, 'Failed to fetch users');

  return {
    rows: (data ?? []) as UserProfile[],
    total: count ?? 0,
  };
}

export async function updateUserRole(
  userId: string,
  role: UserRole,
  currentAdminId?: string,
): Promise<void> {
  if (currentAdminId && userId === currentAdminId && role !== 'admin') {
    throw new Error('You cannot demote your own administrator role.');
  }
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('users')
    .update({ role, updated_at: new Date().toISOString() })
    .eq('id', userId);
  assertNoError(error, 'Failed to update user role');
}

export async function updateUserActiveStatus(
  userId: string,
  isActive: boolean,
  currentAdminId?: string,
): Promise<void> {
  if (currentAdminId && userId === currentAdminId && !isActive) {
    throw new Error('You cannot suspend your own administrator account.');
  }
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('users')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('id', userId);
  assertNoError(error, 'Failed to update account status');
}

export async function fetchAdminLogsPage(params: {
  page: number;
  pageSize: number;
  search?: string;
  level?: LogLevel | 'all';
  source?: LogRecord['source'] | 'all';
}): Promise<PaginatedResult<LogRecord>> {
  const supabase = requireSupabase();
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = supabase
    .from('logs')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false });

  if (params.level && params.level !== 'all') {
    query = query.eq('level', params.level);
  }
  if (params.source && params.source !== 'all') {
    query = query.eq('source', params.source);
  }

  const term = params.search ? sanitizeSearchTerm(params.search) : '';
  if (term) {
    query = query.or(`event.ilike.%${term}%,message.ilike.%${term}%`);
  }

  const { data, count, error } = await query.range(from, to);
  assertNoError(error, 'Failed to fetch logs');

  return {
    rows: (data ?? []) as LogRecord[],
    total: count ?? 0,
  };
}

export async function fetchAdminPaymentsPage(params: {
  page: number;
  pageSize: number;
  search?: string;
  status?: TransactionStatus | 'all';
  dateFrom?: string;
  dateTo?: string;
}): Promise<PaginatedResult<TransactionRecord> & { paidRevenuePaise: number; paidCount: number }> {
  const supabase = requireSupabase();
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = supabase
    .from('transactions')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false });

  if (params.status && params.status !== 'all') {
    query = query.eq('status', params.status);
  }
  if (params.dateFrom) {
    query = query.gte('created_at', `${params.dateFrom}T00:00:00.000Z`);
  }
  if (params.dateTo) {
    query = query.lte('created_at', `${params.dateTo}T23:59:59.999Z`);
  }

  const term = params.search ? sanitizeSearchTerm(params.search) : '';
  if (term) {
    query = query.or(`razorpay_order_id.ilike.%${term}%,plan_or_pack_id.ilike.%${term}%`);
  }

  const [pageRes, revenueSummary] = await Promise.all([
    query.range(from, to),
    fetchRevenueSummary(),
  ]);

  assertNoError(pageRes.error, 'Failed to fetch transactions');

  return {
    rows: (pageRes.data ?? []) as TransactionRecord[],
    total: pageRes.count ?? 0,
    paidRevenuePaise: revenueSummary.totalRevenuePaise,
    paidCount: revenueSummary.paidCount,
  };
}

export async function fetchAnalyticsSeries(): Promise<{
  daily: Array<{ date: string; uploads: number; completed: number; failed: number; revenue: number }>;
  providers: Array<{ name: string; count: number }>;
}> {
  const supabase = requireSupabase();
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

  const [uploadsRes, txRes] = await Promise.all([
    supabase.from('uploads').select('created_at, status, ai_provider').gte('created_at', since),
    supabase
      .from('transactions')
      .select('created_at, amount_paise, status')
      .eq('status', 'paid')
      .gte('created_at', since),
  ]);

  assertNoError(uploadsRes.error, 'Failed to fetch analytics uploads');
  assertNoError(txRes.error, 'Failed to fetch analytics revenue');

  const bucket = new Map<string, { uploads: number; completed: number; failed: number; revenue: number }>();
  for (let i = 13; i >= 0; i--) {
    const day = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    bucket.set(day, { uploads: 0, completed: 0, failed: 0, revenue: 0 });
  }

  const providerCounts = new Map<string, number>();

  for (const row of (uploadsRes.data ?? []) as Array<{
    created_at: string;
    status: string;
    ai_provider: string | null;
  }>) {
    const day = row.created_at.slice(0, 10);
    const entry = bucket.get(day);
    if (entry) {
      entry.uploads += 1;
      if (row.status === 'completed') entry.completed += 1;
      if (row.status === 'failed') entry.failed += 1;
    }
    if (row.ai_provider) {
      providerCounts.set(row.ai_provider, (providerCounts.get(row.ai_provider) ?? 0) + 1);
    }
  }

  for (const tx of (txRes.data ?? []) as Array<{ created_at: string; amount_paise: number }>) {
    const day = tx.created_at.slice(0, 10);
    const entry = bucket.get(day);
    if (entry) {
      entry.revenue += Math.round((tx.amount_paise ?? 0) / 100);
    }
  }

  return {
    daily: Array.from(bucket.entries()).map(([date, stats]) => ({
      date: date.slice(5),
      ...stats,
    })),
    providers: Array.from(providerCounts.entries()).map(([name, count]) => ({ name, count })),
  };
}
