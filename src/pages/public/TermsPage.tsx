import { Badge } from '@/components/ui/badge';

export function TermsPage() {
  return (
    <div className="container py-16 max-w-3xl space-y-8">
      <div className="space-y-3">
        <Badge variant="default">Commercial Terms</Badge>
        <h1 className="text-4xl font-display font-bold">Terms of Service</h1>
        <p className="text-sm text-muted-foreground">Last updated: December 2026</p>
      </div>

      <div className="space-y-6 text-sm leading-relaxed text-slate-300">
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">1. Acceptable Use</h2>
          <p>
            You must hold legal rights to every image uploaded to SnapCut AI. Uploading unlawful, abusive, or infringing content is prohibited and may result in immediate account suspension.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">2. Service Limits & Retention</h2>
          <p>
            Uploads are limited to JPG, PNG, and WEBP formats up to 10 MB and 5000×5000px. Processed outputs must be downloaded within 24 hours before automatic deletion.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">3. Plans, Credits & Refunds</h2>
          <p>
            Free tier accounts receive 5 removals per day. Pro Monthly subscriptions renew according to your Razorpay billing cycle. One-time credit packs do not expire and are consumed after daily free quota.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">4. Public API Fair Use</h2>
          <p>
            API keys must be kept confidential and never embedded in public client-side code. Abuse or attempts to bypass rate limits may trigger temporary IP throttling or key revocation.
          </p>
        </section>
      </div>
    </div>
  );
}
