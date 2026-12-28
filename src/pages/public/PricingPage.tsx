import { Link } from 'react-router-dom';
import { Check, Coins, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CREDIT_PACKS, PRICING_PLANS } from '@/lib/constants';
import { formatCurrency } from '@/lib/utils';
import { AUTH_ENABLED } from '@/lib/authMode';
import { useAuthStore } from '@/stores/authStore';

export function PricingPage() {
  const { session } = useAuthStore();

  return (
    <div className="container py-16 space-y-20">
      <div className="max-w-3xl mx-auto text-center space-y-4">
        <Badge variant="purple">Transparent Razorpay Pricing</Badge>
        <h1 className="text-4xl sm:text-5xl font-display font-bold">
          Simple Plans That <span className="text-gradient">Scale With You</span>
        </h1>
        <p className="text-muted-foreground text-base sm:text-lg">
          Start free with 5 images every day, unlock unlimited removals with Pro Monthly, or grab non-expiring credit packs.
        </p>
      </div>

      {/* Plans */}
      <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-6">
        {PRICING_PLANS.map((plan) => (
          <Card
            key={plan.id}
            className={plan.highlighted ? 'neon-border' : 'glass-card-hover'}
          >
            <CardContent className="p-8 space-y-6">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-foreground">{plan.name}</h2>
                  <p className="text-sm text-muted-foreground mt-1">{plan.tagline}</p>
                </div>
                {plan.badge && <Badge variant="purple">{plan.badge}</Badge>}
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-display font-bold text-foreground">
                  {plan.priceInrPaise === 0 ? '₹0' : formatCurrency(plan.priceInrPaise)}
                </span>
                <span className="text-sm text-muted-foreground">
                  {plan.priceInrPaise === 0 ? '/ forever' : `/ ${plan.interval}`}
                </span>
              </div>

              <ul className="space-y-3 text-sm text-muted-foreground">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-neon-cyan shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <Button asChild className="w-full" variant={plan.highlighted ? 'default' : 'outline'}>
                <Link to={!AUTH_ENABLED || session ? '/billing' : '/register'}>
                  {AUTH_ENABLED ? plan.ctaLabel : 'Explore Plan'}
                </Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Credit Packs */}
      <section className="max-w-5xl mx-auto space-y-8">
        <div className="text-center space-y-2">
          <h2 className="text-3xl font-display font-bold">Pay-As-You-Go Credit Packs</h2>
          <p className="text-muted-foreground text-sm">
            One-time Razorpay checkout. Pack credits never expire and apply automatically after your daily free quota.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {CREDIT_PACKS.map((pack) => (
            <Card key={pack.id} className="glass-card-hover flex flex-col">
              <CardContent className="p-6 flex-1 flex flex-col space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-neon-cyan/15 text-neon-cyan border border-neon-cyan/30">
                    <Coins className="h-5 w-5" />
                  </span>
                  {pack.savingsLabel && <Badge variant="success">{pack.savingsLabel}</Badge>}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">{pack.name}</h3>
                  <p className="text-xs text-muted-foreground mt-1">{pack.description}</p>
                </div>
                <div className="pt-2">
                  <p className="text-3xl font-display font-bold text-foreground">
                    {formatCurrency(pack.priceInrPaise)}
                  </p>
                  <p className="text-xs text-neon-cyan mt-1">
                    {pack.credits.toLocaleString()} credits ·{' '}
                    {formatCurrency(Math.round(pack.priceInrPaise / pack.credits))}/image
                  </p>
                </div>
                <div className="mt-auto pt-4">
                  <Button asChild variant="secondary" className="w-full">
                    <Link to={!AUTH_ENABLED || session ? '/credits' : '/register'}>
                      {AUTH_ENABLED ? `Buy ${pack.name}` : `View ${pack.name}`}
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <div className="max-w-3xl mx-auto rounded-xl glass-card p-6 flex items-center gap-4 text-sm text-muted-foreground">
        <ShieldCheck className="h-6 w-6 text-emerald-400 shrink-0" />
        <p>
          Every payment order is created server-side through n8n Cloud and verified via Razorpay HMAC-SHA256 webhook signatures before credits or Pro access are unlocked.
        </p>
      </div>
    </div>
  );
}
