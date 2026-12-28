import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PageHeader } from '@/components/shared/PageHeader';
import { QueryErrorState } from '@/components/shared/QueryErrorState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchAnalyticsSeries } from '@/services/admin.service';

export function AdminAnalyticsPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: fetchAnalyticsSeries,
  });

  return (
    <div className="space-y-8">
      <PageHeader
        title="Usage & Revenue Analytics"
        description="14-day rolling volume, failure rate, revenue, and AI provider distribution."
      />

      {isLoading ? (
        <div className="grid lg:grid-cols-2 gap-6">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      ) : isError ? (
        <QueryErrorState
          message={error instanceof Error ? error.message : 'Unable to load analytics data.'}
          onRetry={() => refetch()}
        />
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="glass-card">
            <CardHeader>
              <CardTitle>Daily Background Removals (14d)</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.daily ?? []}>
                  <defs>
                    <linearGradient id="uploadsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.55} />
                      <stop offset="95%" stopColor="#7C3AED" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(176,176,208,0.12)" />
                  <XAxis dataKey="date" stroke="#A1A6C2" fontSize={11} />
                  <YAxis stroke="#A1A6C2" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#110F24',
                      borderColor: 'rgba(168,85,247,0.45)',
                      borderRadius: '10px',
                      color: '#F1F5F9',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    stroke="#A855F7"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#uploadsGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="failed"
                    stroke="#F87171"
                    strokeWidth={2}
                    fillOpacity={0.15}
                    fill="#F87171"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="glass-card">
            <CardHeader>
              <CardTitle>Daily Revenue INR (14d)</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.daily ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(176,176,208,0.12)" />
                  <XAxis dataKey="date" stroke="#A1A6C2" fontSize={11} />
                  <YAxis stroke="#A1A6C2" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#110F24',
                      borderColor: 'rgba(192,132,252,0.45)',
                      borderRadius: '10px',
                      color: '#F1F5F9',
                    }}
                  />
                  <Bar dataKey="revenue" fill="#C084FC" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="glass-card lg:col-span-2">
            <CardHeader>
              <CardTitle>AI Provider Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              {!data?.providers.length ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  No processed jobs recorded in the last 14 days.
                </p>
              ) : (
                <div className="grid sm:grid-cols-3 gap-4">
                  {data.providers.map((p) => (
                    <div
                      key={p.name}
                      className="rounded-lg border border-border/70 bg-neon-bg/60 p-4 flex items-center justify-between"
                    >
                      <span className="font-medium text-foreground">{p.name}</span>
                      <span className="font-mono text-lg font-bold text-neon-cyan">{p.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
