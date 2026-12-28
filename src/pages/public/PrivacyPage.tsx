import { Badge } from '@/components/ui/badge';

export function PrivacyPage() {
  return (
    <div className="container py-16 max-w-3xl space-y-8">
      <div className="space-y-3">
        <Badge variant="success">24-Hour Auto-Delete Policy</Badge>
        <h1 className="text-4xl font-display font-bold">Privacy Policy</h1>
        <p className="text-sm text-muted-foreground">Last updated: December 2026</p>
      </div>

      <div className="space-y-6 text-sm leading-relaxed text-slate-300">
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">1. Temporary Image Processing</h2>
          <p>
            SnapCut AI does not permanently store uploaded or processed images. All source assets and generated transparent PNGs reside in a temporary Cloudinary folder (
            <code className="rounded bg-card px-1.5 py-0.5 font-mono text-xs text-neon-cyan">
              snapcut-temp/
            </code>
            ) and are automatically purged after 24 hours by our scheduled cleanup workflow.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">2. Account & Metadata Storage</h2>
          <p>
            Supabase PostgreSQL stores account identity fields (email, name, role), credit balances, subscription status, SHA-256 hashed API keys, and processing metadata (filename, file size, resolution, processing latency, and expiration timestamp) for 7-day user history.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">3. Third-Party Processors</h2>
          <p>
            Images submitted for background removal are forwarded strictly for processing to the configured AI provider (Cloudinary AI, or Photoroom/ClipDrop if swapped in n8n). Payments are handled by Razorpay; SnapCut AI never stores raw card or UPI credentials.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">4. Security Controls</h2>
          <p>
            All traffic uses HTTPS/TLS. Supabase Row Level Security prevents cross-account access, API keys are hashed with SHA-256 before persistence, and payment webhooks are validated via HMAC-SHA256 signatures.
          </p>
        </section>
      </div>
    </div>
  );
}
