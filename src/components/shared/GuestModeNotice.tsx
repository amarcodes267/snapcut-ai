import { Link } from 'react-router-dom';
import { ArrowRight, Info, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

interface GuestModeNoticeProps {
  title?: string;
  description: string;
  actionTo?: string;
  actionLabel?: string;
}

export function GuestModeNotice({
  title = 'Temporary Guest Mode',
  description,
  actionTo,
  actionLabel,
}: GuestModeNoticeProps) {
  return (
    <div
      role="status"
      className="rounded-xl border border-neon-cyan/30 bg-neon-cyan/10 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
    >
      <div className="flex items-start gap-2.5">
        <Info className="h-4 w-4 text-neon-cyan shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-foreground">{title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        </div>
      </div>
      {actionTo && actionLabel && (
        <Button asChild size="sm" variant="outline" className="shrink-0">
          <Link to={actionTo}>
            {actionLabel} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      )}
    </div>
  );
}

export function AdminAuthDisabledPage() {
  return (
    <div className="container py-20 max-w-xl">
      <Card className="glass-card border-amber-500/30">
        <CardContent className="p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-display font-bold text-foreground">
            Admin Console Unavailable
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            For security, the admin operations console is intentionally locked while user login and
            authentication are temporarily disabled. Sensitive user, payment, and log data are never
            exposed publicly.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link to="/workspace">Open Workspace</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/">Back to Home</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
