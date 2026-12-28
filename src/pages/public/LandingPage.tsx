import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Clock,
  Code2,
  Cpu,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { UploadDropzone } from '@/components/shared/UploadDropzone';
import { PRICING_PLANS } from '@/lib/constants';
import { formatBytes, formatCurrency } from '@/lib/utils';
import { AUTH_ENABLED } from '@/lib/authMode';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import { validateImageFile } from '@/services/upload.service';

export function LandingPage() {
  const { session } = useAuthStore();
  const { setPendingFile } = useUiStore();
  const [stagedImage, setStagedImage] = useState<{
    file: File;
    previewUrl: string;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (stagedImage?.previewUrl) {
        URL.revokeObjectURL(stagedImage.previewUrl);
      }
    };
  }, [stagedImage]);

  const handleFile = async (file: File) => {
    try {
      const meta = await validateImageFile(file);
      const previewUrl = URL.createObjectURL(file);
      setStagedImage((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return { file, previewUrl, width: meta.width, height: meta.height };
      });
      setPendingFile(file);
      toast.success(`Image loaded (${meta.width}×${meta.height}px)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid image file');
    }
  };

  return (
    <div className="space-y-24 pb-10">
      {/* Hero */}
      <section className="relative pt-14 sm:pt-20 overflow-hidden">
        <div className="container">
          <div className="mx-auto max-w-4xl text-center space-y-6">
            <Badge variant="cyan" className="px-3.5 py-1">
              <Sparkles className="h-3.5 w-3.5" /> Zero Permanent Storage • Sub-5s AI Cutouts
            </Badge>

            <h1 className="text-4xl sm:text-6xl font-display font-extrabold tracking-tight leading-[1.08] text-foreground">
              Remove Any Image Background{' '}
              <span className="text-gradient">in Under 5 Seconds</span>
            </h1>

            <p className="mx-auto max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed">
              SnapCut AI delivers crisp, transparent PNG cutouts for e-commerce catalogs, creators,
              and developer workflows—powered by n8n Cloud, Cloudinary temporary buckets, Supabase,
              and Razorpay.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Button asChild size="lg">
                <Link to={!AUTH_ENABLED || session ? '/workspace' : '/register'}>
                  {AUTH_ENABLED ? 'Start Free (5/day)' : 'Open Workspace'} <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="glass">
                <Link to="/docs">
                  <Code2 className="h-4 w-4" /> Explore B2B API
                </Link>
              </Button>
            </div>
          </div>

          {/* Primary Dropzone */}
          <div className="mx-auto mt-12 max-w-3xl space-y-4">
            <UploadDropzone onFileAccepted={handleFile} />

            {stagedImage && (
              <Card className="glass-card neon-border">
                <CardContent className="p-5 flex flex-col sm:flex-row items-center gap-5">
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-border/80 checkerboard p-1">
                    <img
                      src={stagedImage.previewUrl}
                      alt={stagedImage.file.name}
                      className="h-full w-full rounded-lg object-contain"
                    />
                  </div>
                  <div className="flex-1 min-w-0 text-center sm:text-left space-y-1">
                    <p className="font-semibold text-foreground truncate">
                      {stagedImage.file.name}
                    </p>
                    <p className="text-xs text-muted-foreground font-mono">
                      {stagedImage.width}×{stagedImage.height}px · {formatBytes(stagedImage.file.size)} · Ready for background removal
                    </p>
                    {AUTH_ENABLED && !session && (
                      <p className="text-xs text-neon-purple">
                        Sign in or create a free account to process and download your transparent PNG.
                      </p>
                    )}
                    {!AUTH_ENABLED && (
                      <p className="text-xs text-neon-cyan">
                        Open the workspace to validate and upload your image to temporary storage.
                      </p>
                    )}
                  </div>
                  <Button asChild size="sm" className="shrink-0">
                    <Link to={!AUTH_ENABLED || session ? '/workspace' : '/register'}>
                      {!AUTH_ENABLED || session ? 'Open in Workspace' : 'Continue Free'} <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Core Metrics Bar */}
          <div className="mx-auto mt-10 max-w-4xl grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { value: '< 5s', label: 'Avg. Processing Time' },
              { value: '24 hrs', label: 'Auto-Delete Retention' },
              { value: '10 MB', label: 'Max File Size' },
              { value: '5000px', label: 'Max Resolution' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg glass-card px-4 py-4 text-center border-border/70"
              >
                <p className="text-2xl font-display font-bold text-gradient">{item.value}</p>
                <p className="mt-1 text-xs text-muted-foreground">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works pipeline */}
      <section className="container">
        <div className="text-center max-w-2xl mx-auto mb-12 space-y-3">
          <Badge variant="purple">Serverless Architecture</Badge>
          <h2 className="text-3xl sm:text-4xl font-display font-bold">
            How SnapCut AI Processes Every Image
          </h2>
          <p className="text-muted-foreground">
            Zero custom backend servers. Every step is observable, retryable, and automatically purged after 24 hours.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {[
            {
              step: '01',
              icon: UploadCloud,
              title: 'Validate & Upload',
              desc: 'Browser validates JPG, PNG, or WEBP (≤ 10 MB, ≤ 5000×5000px) and streams straight to Cloudinary temp storage.',
            },
            {
              step: '02',
              icon: Cpu,
              title: 'n8n AI Cutout',
              desc: 'Automated pipeline processes your image via Cloudinary AI (swappable with Photoroom or ClipDrop) with atomic error handling.',
            },
            {
              step: '03',
              icon: Zap,
              title: 'Instant Preview',
              desc: 'Compare before & after with our interactive slider over dark, light, or transparent checkerboards.',
            },
            {
              step: '04',
              icon: ShieldCheck,
              title: 'Download & Purge',
              desc: 'Download full transparent PNGs immediately. Scheduled n8n cron deletes all assets after 24 hours.',
            },
          ].map(({ step, icon: Icon, title, desc }) => (
            <Card key={step} className="glass-card-hover relative overflow-hidden">
              <CardContent className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-neon-blue/15 text-neon-cyan border border-neon-blue/30">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-xs font-bold text-neon-purple/80">{step}</span>
                </div>
                <h3 className="text-lg font-semibold text-foreground">{title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Why SnapCut AI */}
      <section className="container">
        <div className="grid lg:grid-cols-3 gap-6">
          {[
            {
              icon: Clock,
              title: 'Built for Commercial Speed',
              desc: 'Direct edge CDN uploads + lean n8n orchestration keep average turnaround below 5 seconds with 99.5% uptime target.',
            },
            {
              icon: ShieldCheck,
              title: 'Privacy by Architecture',
              desc: 'Supabase stores only metadata and expiring URLs. Row Level Security isolates every account, upload, and API key.',
            },
            {
              icon: Code2,
              title: 'B2B REST API Ready',
              desc: 'Generate SHA-256 hashed API keys, enforce per-minute rate limits, and track usage directly from your dashboard.',
            },
          ].map(({ icon: Icon, title, desc }) => (
            <Card key={title} className="glass-card-hover">
              <CardContent className="p-6 space-y-3">
                <Icon className="h-6 w-6 text-neon-cyan" />
                <h3 className="text-lg font-semibold text-foreground">{title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Pricing preview */}
      <section className="container">
        <div className="text-center max-w-2xl mx-auto mb-12 space-y-3">
          <Badge variant="default">Simple Monetization</Badge>
          <h2 className="text-3xl sm:text-4xl font-display font-bold">Start Free, Scale With Credits or Pro</h2>
          <p className="text-muted-foreground">
            Powered by Razorpay Checkout with HMAC-SHA256 webhook verification.
          </p>
        </div>

        <div className="mx-auto max-w-4xl grid md:grid-cols-2 gap-6">
          {PRICING_PLANS.map((plan) => (
            <Card
              key={plan.id}
              className={plan.highlighted ? 'neon-border relative overflow-hidden' : 'glass-card-hover'}
            >
              <CardContent className="p-8 space-y-6">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-xl font-bold text-foreground">{plan.name}</h3>
                    <p className="text-sm text-muted-foreground mt-1">{plan.tagline}</p>
                  </div>
                  {plan.badge && <Badge variant="purple">{plan.badge}</Badge>}
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-display font-bold text-foreground">
                    {plan.priceInrPaise === 0 ? 'Free' : formatCurrency(plan.priceInrPaise)}
                  </span>
                  {plan.priceInrPaise > 0 && (
                    <span className="text-sm text-muted-foreground">/ {plan.interval}</span>
                  )}
                </div>
                <ul className="space-y-2.5 text-sm text-muted-foreground">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-neon-cyan shrink-0 mt-0.5" />
                      <span>{feat}</span>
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

        <div className="mt-8 text-center">
          <Link to="/pricing" className="text-sm font-medium text-neon-cyan hover:underline">
            Need pay-as-you-go credit packs? View all pricing options →
          </Link>
        </div>
      </section>

      {/* Final CTA */}
      <section className="container">
        <div className="rounded-2xl neon-border glass-card p-10 sm:p-14 text-center relative overflow-hidden">
          <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 h-60 w-[34rem] rounded-full bg-neon-blue/20 blur-3xl" />
          <div className="relative z-10 max-w-2xl mx-auto space-y-5">
            <h2 className="text-3xl sm:text-4xl font-display font-bold text-foreground">
              Ready to Automate Background Removal?
            </h2>
            <p className="text-muted-foreground">
              {AUTH_ENABLED
                ? 'Create your free account with email or Google OAuth and process your first 5 images today.'
                : 'Explore SnapCut AI directly in the workspace—no login or signup required while authentication is paused.'}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button asChild size="lg">
                <Link to={AUTH_ENABLED ? '/register' : '/workspace'}>
                  {AUTH_ENABLED ? 'Get Started Free' : 'Open Workspace'}
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/contact">Talk to Sales</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
