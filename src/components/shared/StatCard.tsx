import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon: ReactNode;
  accent?: 'blue' | 'cyan' | 'purple' | 'error';
  className?: string;
}

const accentMap = {
  blue: 'bg-neon-blue/15 text-neon-blue border-neon-blue/30',
  cyan: 'bg-neon-cyan/15 text-neon-cyan border-neon-cyan/30',
  purple: 'bg-neon-purple/15 text-neon-purple border-neon-purple/30',
  error: 'bg-destructive/15 text-destructive border-destructive/30',
};

export function StatCard({ label, value, hint, icon, accent = 'blue', className }: StatCardProps) {
  return (
    <Card className={cn('glass-card-hover', className)}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {label}
            </p>
            <p className="text-2xl font-display font-bold text-foreground truncate">{value}</p>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          </div>
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border',
              accentMap[accent],
            )}
          >
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
