import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Coins, CreditCard, Loader2, Sparkles, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatCard } from '@/components/shared/StatCard';
import { ConfigNoticeBanner } from '@/components/shared/ConfigNoticeBanner';
import { GuestModeNotice } from '@/components/shared/GuestModeNotice';
import { AUTH_ENABLED } from '@/lib/authMode';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CREDIT_PACKS } from '@/lib/constants';
import { integrationStatus } from '@/lib/env';
import { formatCurrency } from '@/lib/utils';
import { getRemainingCredits, useAuthStore } from '@/stores/authStore';
import { fetchAccountSnapshot } from '@/services/auth.service';
import {
  createRazorpayOrder,
  openRazorpayCheckout,
  verifyRazorpayPayment,
} from '@/services/billing.service';

export function CreditsPage() {
  const { session, user, profile, credits, subscription, setAccountData } = useAuthStore();
  const isGuest = !AUTH_ENABLED && !user;
  const queryClient = useQueryClient();
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const quota = getRemainingCredits(credits, subscription);

  const handleBuyPack = async (packId: string, label: string) => {
    if (!session || !user) return;
    setBuyingId(packId);
    try {
      const order = await createRazorpayOrder({
        accessToken: session.access_token,
        userId: user.id,
        type: 'credit_pack',
        planOrPackId: packId,
      });

      openRazorpayCheckout({
        order,
        description: `SnapCut AI — ${label}`,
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
            toast.success(`${label} credits added!`);
          } catch (verifyErr) {
            toast.error(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment captured; credits will sync via webhook momentarily.',
            );
          } finally {
            setBuyingId(null);
          }
        },
        onDismiss: () => setBuyingId(null),
        onFailure: () => {
          toast.error('Payment failed. Please retry.');
          setBuyingId(null);
        },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to initiate checkout');
      setBuyingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Credits"
        description="Track your daily free quota and purchase non-expiring credit packs for web or API usage."
      />

      <ConfigNoticeBanner onlyKeys={['supabase', 'razorpay']} />

      {isGuest && (
        <GuestModeNotice
          title="Credit Purchases Paused in Guest Mode"
          description="Browse credit pack pricing below. Purchasing and storing non-expiring credit balances require an authenticated account and will re-enable automatically once login is restored."
          actionTo="/pricing"
          actionLabel="View Pricing"
        />
      )}

      {!isGuest && (
        <div className="grid sm:grid-cols-3 gap-5">
        <StatCard
          label="Daily Free Remaining"
          value={quota.unlimited ? 'Unlimited' : quota.dailyRemaining}
          hint="Resets automatically every 24h"
          icon={<Zap className="h-5 w-5" />}
          accent="cyan"
        />
        <StatCard
          label="Pack Credits Balance"
          value={credits?.pack_credits ?? 0}
          hint="Never expire"
          icon={<Coins className="h-5 w-5" />}
          accent="purple"
        />
        <StatCard
          label="Lifetime Processed"
          value={credits?.total_used ?? 0}
          hint="Web workspace + Public API"
          icon={<Sparkles className="h-5 w-5" />}
          accent="blue"
        />
      </div>
      )}

      <div className="grid md:grid-cols-3 gap-6">
        {CREDIT_PACKS.map((pack) => (
          <Card key={pack.id} className="glass-card-hover flex flex-col">
            <CardContent className="p-6 flex-1 flex flex-col space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-foreground">{pack.name}</h2>
                {pack.savingsLabel && <Badge variant="success">{pack.savingsLabel}</Badge>}
              </div>
              <p className="text-xs text-muted-foreground">{pack.description}</p>
              <div>
                <p className="text-3xl font-display font-bold text-foreground">
                  {formatCurrency(pack.priceInrPaise)}
                </p>
                <p className="text-xs text-neon-cyan mt-1">
                  +{pack.credits.toLocaleString()} credits ·{' '}
                  {formatCurrency(Math.round(pack.priceInrPaise / pack.credits))}/image
                </p>
              </div>
              <div className="mt-auto pt-3">
                <Button
                  className="w-full"
                  disabled={
                    isGuest ||
                    buyingId === pack.id ||
                    !integrationStatus.supabase ||
                    !integrationStatus.razorpay
                  }
                  onClick={() => handleBuyPack(pack.id, pack.name)}
                >
                  {buyingId === pack.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CreditCard className="h-4 w-4" />
                  )}
                  Buy {pack.credits} Credits
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
