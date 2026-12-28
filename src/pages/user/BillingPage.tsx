import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Calendar,
  Check,
  CreditCard,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { ConfigNoticeBanner } from '@/components/shared/ConfigNoticeBanner';
import { GuestModeNotice } from '@/components/shared/GuestModeNotice';
import { AUTH_ENABLED } from '@/lib/authMode';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PRICING_PLANS } from '@/lib/constants';
import { integrationStatus } from '@/lib/env';
import { formatCurrency } from '@/lib/utils';
import { hasUnlimitedQuota, useAuthStore } from '@/stores/authStore';
import { fetchAccountSnapshot } from '@/services/auth.service';
import {
  cancelOrResumeMySubscription,
  createRazorpayOrder,
  fetchUserTransactions,
  openRazorpayCheckout,
  verifyRazorpayPayment,
} from '@/services/billing.service';

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function BillingPage() {
  const { session, user, profile, subscription, setAccountData } = useAuthStore();
  const isGuest = !AUTH_ENABLED && !user;
  const queryClient = useQueryClient();
  const [processingPlan, setProcessingPlan] = useState<string | null>(null);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [updatingSub, setUpdatingSub] = useState(false);

  const isPro = hasUnlimitedQuota(subscription);
  const isCancelling = Boolean(isPro && subscription?.cancel_at_period_end);
  const isExpiredPro = Boolean(
    subscription?.plan_id === 'pro_monthly' &&
      (subscription.status === 'expired' ||
        subscription.status === 'cancelled' ||
        (subscription.current_period_end &&
          new Date(subscription.current_period_end).getTime() <= Date.now())),
  );

  const {
    data: transactions,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['user-transactions', user?.id],
    queryFn: () => fetchUserTransactions(user!.id),
    enabled: Boolean(user?.id),
  });

  const handleUpgrade = async (planId: 'pro_monthly') => {
    if (!session || !user) return;
    setProcessingPlan(planId);
    try {
      const order = await createRazorpayOrder({
        accessToken: session.access_token,
        userId: user.id,
        type: 'subscription',
        planOrPackId: planId,
      });

      openRazorpayCheckout({
        order,
        description: isPro
          ? 'SnapCut AI — Extend Pro Monthly (+30 days)'
          : 'SnapCut AI — Pro Monthly Pass (30 days)',
        customerEmail: user.email,
        customerName: profile?.full_name ?? undefined,
        onSuccess: async (resp) => {
          try {
            await verifyRazorpayPayment({
              accessToken: session.access_token,
              userId: user.id,
              transactionId: order.transaction_id,
              response: resp,
            });
            const snapshot = await fetchAccountSnapshot(user.id);
            setAccountData(snapshot);
            await queryClient.invalidateQueries({ queryKey: ['user-transactions', user.id] });
            toast.success(isPro ? 'Pro Monthly extended by 30 days!' : 'Pro Monthly pass activated!');
          } catch (verifyErr) {
            toast.error(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment received; verification webhook will finish shortly.',
            );
          } finally {
            setProcessingPlan(null);
          }
        },
        onDismiss: () => setProcessingPlan(null),
        onFailure: () => {
          toast.error('Payment failed. Please try again.');
          setProcessingPlan(null);
        },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start Razorpay checkout');
      setProcessingPlan(null);
    }
  };

  const handleSubscriptionToggle = async (cancel: boolean) => {
    if (!user) return;
    setUpdatingSub(true);
    try {
      const res = await cancelOrResumeMySubscription(cancel);
      const snapshot = await fetchAccountSnapshot(user.id);
      setAccountData(snapshot);
      setCancelDialogOpen(false);
      toast.success(res.message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update subscription');
    } finally {
      setUpdatingSub(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Billing & Subscription"
        description="Manage your 30-day Pro Monthly pass and inspect verified Razorpay transactions."
        badge={
          <Badge variant={isCancelling ? 'warning' : isPro ? 'purple' : 'default'}>
            {isCancelling ? 'Cancelling at Period End' : isPro ? 'Pro Monthly Active' : 'Free Plan'}
          </Badge>
        }
      />

      <ConfigNoticeBanner onlyKeys={['supabase', 'razorpay']} />

      {isGuest && (
        <GuestModeNotice
          title="Checkout & Subscription Management Paused in Guest Mode"
          description="You can explore plan details below. Razorpay checkout, active subscriptions, and transaction receipts require an authenticated account and stay protected at the database/webhook layer."
          actionTo="/workspace"
          actionLabel="Open Workspace"
        />
      )}

      {/* Current Subscription Summary */}
      {!isGuest && (
      <Card className="glass-card neon-border">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-lg">Current Subscription Details</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Pro Monthly is billed as a one-time 30-day pass via Razorpay Orders — no automatic recurring charges.
            </p>
          </div>
          <Badge variant={isCancelling ? 'warning' : isPro ? 'success' : isExpiredPro ? 'destructive' : 'muted'}>
            {isCancelling
              ? 'Scheduled to End'
              : isPro
                ? 'Active'
                : isExpiredPro
                  ? subscription?.status ?? 'Expired'
                  : 'Free Tier'}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Current Plan</p>
              <p className="font-semibold text-foreground mt-0.5">
                {isPro ? 'Pro Monthly (30-day pass)' : 'Free Plan'}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Start Date</p>
              <p className="font-medium text-foreground mt-0.5 inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-neon-cyan" />
                {formatDate(subscription?.current_period_start)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                {isCancelling ? 'Cancellation Effective' : isPro ? 'Access Expires' : 'Billing Period'}
              </p>
              <p className="font-medium text-foreground mt-0.5">
                {isPro
                  ? formatDate(subscription?.current_period_end)
                  : isExpiredPro
                    ? `Ended ${formatDate(subscription?.current_period_end)}`
                    : 'Daily free quota'}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Cancellation Status</p>
              <p className="font-medium text-foreground mt-0.5">
                {isCancelling
                  ? 'Ends after paid period'
                  : isPro
                    ? 'Active (no cancellation)'
                    : '—'}
              </p>
            </div>
          </div>

          {isPro && (
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border/60">
              <Button
                variant="outline"
                size="sm"
                disabled={
                  processingPlan === 'pro_monthly' ||
                  updatingSub ||
                  !integrationStatus.supabase ||
                  !integrationStatus.razorpay
                }
                onClick={() => handleUpgrade('pro_monthly')}
              >
                {processingPlan === 'pro_monthly' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Extend +30 Days
              </Button>

              {isCancelling ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={updatingSub}
                  onClick={() => handleSubscriptionToggle(false)}
                >
                  {updatingSub ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="h-4 w-4" />
                  )}
                  Keep Pro Status
                </Button>
              ) : (
                <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
                  <DialogTrigger asChild>
                    <Button variant="destructive" size="sm" disabled={updatingSub}>
                      <XCircle className="h-4 w-4" /> Cancel at Period End
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Cancel Pro Monthly Pass?</DialogTitle>
                      <DialogDescription>
                        You will keep full Pro access until{' '}
                        <strong>{formatDate(subscription?.current_period_end)}</strong>. After that
                        date, your account will automatically revert to the Free Plan (5 images/day)
                        and all payment history will remain preserved.
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                      <Button
                        variant="outline"
                        onClick={() => setCancelDialogOpen(false)}
                        disabled={updatingSub}
                      >
                        Keep Pro
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() => handleSubscriptionToggle(true)}
                        disabled={updatingSub}
                      >
                        {updatingSub && <Loader2 className="h-4 w-4 animate-spin" />}
                        Confirm Cancellation
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              )}
            </div>
          )}
        </CardContent>
      </Card>
      )}

      {/* Plans Grid */}
      <div className="grid md:grid-cols-2 gap-6">
        {PRICING_PLANS.map((plan) => {
          const isCurrent = (plan.id === 'pro_monthly' && isPro) || (plan.id === 'free' && !isPro);
          return (
            <Card key={plan.id} className={plan.highlighted ? 'neon-border' : 'glass-card'}>
              <CardContent className="p-6 space-y-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-foreground">{plan.name}</h2>
                    <p className="text-xs text-muted-foreground mt-1">{plan.tagline}</p>
                  </div>
                  {isCurrent && <Badge variant="success">Current</Badge>}
                </div>
                <p className="text-3xl font-display font-bold text-foreground">
                  {plan.priceInrPaise === 0
                    ? 'Free'
                    : `${formatCurrency(plan.priceInrPaise)} / 30 days`}
                </p>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-neon-cyan shrink-0" /> {f}
                    </li>
                  ))}
                </ul>
                {plan.id === 'pro_monthly' && !isPro && (
                  <Button
                    className="w-full"
                    disabled={
                      isGuest ||
                      processingPlan === plan.id ||
                      !integrationStatus.supabase ||
                      !integrationStatus.razorpay
                    }
                    onClick={() => handleUpgrade('pro_monthly')}
                  >
                    {processingPlan === plan.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CreditCard className="h-4 w-4" />
                    )}
                    {isExpiredPro ? 'Renew Pro with Razorpay' : 'Upgrade with Razorpay'}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Transaction History */}
      {!isGuest && (
      <Card className="glass-card">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Transaction History</CardTitle>
          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
            <ShieldCheck className="h-4 w-4" /> Razorpay Verified
          </span>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm text-red-200">
                <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                <span>
                  {error instanceof Error
                    ? error.message
                    : 'Unable to load payment transactions.'}
                </span>
              </div>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : !transactions || transactions.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              No payment transactions yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order ID</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="font-mono text-xs">{tx.razorpay_order_id}</TableCell>
                    <TableCell className="capitalize">{tx.plan_or_pack_id.replace('_', ' ')}</TableCell>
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
                      {formatDate(tx.created_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      )}
    </div>
  );
}
