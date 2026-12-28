import { Link } from 'react-router-dom';
import {
  Activity,
  Clock,
  CreditCard,
  KeyRound,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { AUTH_ENABLED } from '@/lib/authMode';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const FEATURES = [
  {
    icon: Zap,
    title: 'Sub-5-Second Processing',
    desc: 'Direct browser-to-Cloudinary uploads keep large binaries off your app layer and accelerate AI background removal.',
  },
  {
    icon: Layers,
    title: 'Provider-Agnostic AI Engine',
    desc: 'Powered by Cloudinary AI out of the box—swap cleanly to Photoroom or ClipDrop inside n8n with zero frontend code changes.',
  },
  {
    icon: ShieldCheck,
    title: '24-Hour Auto-Delete TTL',
    desc: 'Scheduled n8n cleanup removes both source and cutout images from Cloudinary after 24 hours. Zero permanent file storage.',
  },
  {
    icon: UploadCloud,
    title: 'Strict Upload Validation',
    desc: 'Client-side and workflow-level validation for JPG, PNG, and WEBP up to 10 MB and 5000×5000px resolution.',
  },
  {
    icon: KeyRound,
    title: 'B2B Public REST API',
    desc: 'Issue SHA-256 hashed API keys, configure per-minute rate limits, and monitor call counts per key.',
  },
  {
    icon: CreditCard,
    title: 'Razorpay Monetization',
    desc: 'Orders API, Checkout modal, and HMAC-SHA256 verified webhooks updating Pro subscriptions and credit packs automatically.',
  },
  {
    icon: Lock,
    title: 'OWASP & RLS Hardened',
    desc: 'Supabase Row Level Security isolates every row, CSP headers guard the frontend, and secrets never touch VITE_* vars.',
  },
  {
    icon: Activity,
    title: 'Built-In Admin Operations',
    desc: 'Track users, daily volume, revenue, workflow errors, and AI provider performance in one operations console.',
  },
  {
    icon: Clock,
    title: '7-Day Download History',
    desc: 'Re-download processed transparent PNGs and audit file metadata directly from your dashboard.',
  },
];

export function FeaturesPage() {
  return (
    <div className="container py-16 space-y-16">
      <div className="max-w-3xl mx-auto text-center space-y-4">
        <Badge variant="cyan">
          <Sparkles className="h-3.5 w-3.5" /> Built Strictly for Background Removal
        </Badge>
        <h1 className="text-4xl sm:text-5xl font-display font-bold">
          Everything You Need, <span className="text-gradient">Zero Bloat</span>
        </h1>
        <p className="text-muted-foreground text-base sm:text-lg">
          No clunky photo editors or social feeds—SnapCut AI is engineered end-to-end for fast,
          reliable, commercially deployable background removal.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {FEATURES.map(({ icon: Icon, title, desc }) => (
          <Card key={title} className="glass-card-hover">
            <CardContent className="p-6 space-y-3">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-neon-blue/30 bg-neon-blue/15 text-neon-cyan">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="text-lg font-semibold text-foreground">{title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="text-center space-y-4">
        <Button asChild size="lg">
          <Link to={AUTH_ENABLED ? '/register' : '/workspace'}>
            {AUTH_ENABLED ? 'Create Free Account' : 'Open Workspace'}
          </Link>
        </Button>
      </div>
    </div>
  );
}
