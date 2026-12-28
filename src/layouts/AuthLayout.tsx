import { Outlet, Link } from 'react-router-dom';
import { ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { Logo } from '@/components/shared/Logo';

export function AuthLayout() {
  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      {/* Left branding panel */}
      <div className="hidden lg:flex flex-col justify-between p-12 border-r border-border/60 bg-[#0b091d]/85 relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-grid-subtle opacity-60" />
        <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-neon-blue/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-neon-purple/20 blur-3xl" />

        <div className="relative z-10">
          <Logo variant="full" />
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <h1 className="text-4xl font-display font-bold leading-tight text-foreground">
            Studio-grade cutouts in <span className="text-gradient">under 5 seconds</span>.
          </h1>
          <p className="text-base text-muted-foreground leading-relaxed">
            Built for commercial speed with zero permanent file storage, automated Razorpay billing, and a developer-ready B2B API.
          </p>
          <div className="space-y-3 pt-2">
            {[
              { icon: Zap, text: '5 free cutouts every single day on the Free plan' },
              { icon: ShieldCheck, text: 'Automatic 24-hour file deletion from Cloudinary' },
              { icon: Sparkles, text: 'Full HD transparent PNG exports up to 5000×5000px' },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3 text-sm text-foreground/90">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-neon-blue/15 text-neon-cyan border border-neon-blue/30">
                  <Icon className="h-4 w-4" />
                </span>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 text-xs text-muted-foreground">
          © {new Date().getFullYear()} SnapCut AI ·{' '}
          <Link to="/privacy" className="hover:text-neon-cyan">Privacy</Link> ·{' '}
          <Link to="/terms" className="hover:text-neon-cyan">Terms</Link>
        </div>
      </div>

      {/* Right auth card */}
      <div className="flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="lg:hidden mb-8">
          <Logo variant="full" />
        </div>
        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
