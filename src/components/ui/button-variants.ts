import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-blue focus-visible:ring-offset-2 focus-visible:ring-offset-neon-bg disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-cta-gradient text-white shadow-neon-cta hover:brightness-110 active:scale-[0.98]',
        neon: 'bg-neon-blue text-white font-semibold shadow-neon-blue hover:bg-neon-cyan hover:shadow-neon-cyan active:scale-[0.98]',
        secondary:
          'bg-secondary/15 text-neon-cyan border border-neon-cyan/30 hover:bg-secondary/25 hover:border-neon-cyan/60',
        glass:
          'glass-card text-foreground hover:border-neon-blue/50 hover:shadow-neon-blue',
        outline:
          'border border-border bg-transparent text-foreground hover:bg-card hover:border-neon-blue/50',
        ghost: 'text-muted-foreground hover:bg-card/80 hover:text-foreground',
        destructive:
          'bg-destructive/15 text-destructive border border-destructive/40 hover:bg-destructive/25',
        link: 'text-neon-blue underline-offset-4 hover:underline hover:text-neon-cyan',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 px-3 text-xs',
        lg: 'h-12 px-6 text-base font-semibold',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);
