import { AlertTriangle, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { missingIntegrations } from '@/lib/env';

interface ConfigNoticeBannerProps {
  onlyKeys?: string[];
  className?: string;
}

const LABELS: Record<string, string> = {
  supabase: 'Supabase Auth/DB',
  cloudinary: 'Cloudinary Temp Bucket',
  n8nProcess: 'n8n Process Webhook',
  razorpay: 'Razorpay Billing',
  publicApi: 'Public API Base URL',
};

export function ConfigNoticeBanner({ onlyKeys, className = '' }: ConfigNoticeBannerProps) {
  const keys = onlyKeys
    ? missingIntegrations.filter((k) => onlyKeys.includes(k))
    : missingIntegrations;

  if (keys.length === 0) return null;

  return (
    <div
      role="status"
      className={`rounded-lg border border-amber-400/35 bg-amber-500/10 p-4 text-sm text-amber-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${className}`}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-300 mt-0.5" />
        <div>
          <p className="font-medium text-amber-100">Environment configuration required</p>
          <p className="text-xs text-amber-200/85 mt-0.5">
            Missing credentials for:{' '}
            <span className="font-mono">{keys.map((k) => LABELS[k] ?? k).join(', ')}</span>. Copy{' '}
            <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[11px]">.env.example</code>{' '}
            to <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[11px]">.env</code> and run{' '}
            <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[11px]">npm run setup</code>.
          </p>
        </div>
      </div>
      <Link
        to="/docs"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-100 hover:text-white underline underline-offset-4 shrink-0"
      >
        Setup docs <ExternalLink className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
