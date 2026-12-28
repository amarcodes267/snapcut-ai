import { cva } from 'class-variance-authority';

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-neon-blue/40 bg-neon-blue/15 text-neon-blue',
        cyan: 'border-neon-cyan/40 bg-neon-cyan/15 text-neon-cyan',
        purple: 'border-neon-purple/40 bg-neon-purple/15 text-neon-purple',
        success: 'border-emerald-400/40 bg-emerald-400/15 text-emerald-300',
        warning: 'border-amber-400/40 bg-amber-400/15 text-amber-300',
        destructive: 'border-destructive/40 bg-destructive/15 text-destructive',
        muted: 'border-border bg-muted/60 text-muted-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);
