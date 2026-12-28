import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { ArrowRight, Menu, ShieldCheck, X } from 'lucide-react';
import { Logo } from '@/components/shared/Logo';
import { Button } from '@/components/ui/button';
import { AUTH_ENABLED } from '@/lib/authMode';
import { useAuthStore } from '@/stores/authStore';
import { cn } from '@/lib/utils';

const NAV_LINKS = AUTH_ENABLED
  ? [
      { to: '/features', label: 'Features' },
      { to: '/pricing', label: 'Pricing' },
      { to: '/docs', label: 'API Docs' },
      { to: '/blog', label: 'Blog' },
      { to: '/about', label: 'About' },
      { to: '/contact', label: 'Contact' },
    ]
  : [
      { to: '/', label: 'Home' },
      { to: '/features', label: 'Features' },
      { to: '/pricing', label: 'Pricing' },
      { to: '/workspace', label: 'Workspace' },
      { to: '/docs', label: 'API Docs' },
      { to: '/contact', label: 'Contact' },
    ];

export function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { session } = useAuthStore();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-[#070614]/85 backdrop-blur-xl">
        <div className="container flex h-16 items-center justify-between gap-4">
          <Logo />

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'text-neon-cyan bg-neon-blue/10'
                      : 'text-muted-foreground hover:text-foreground hover:bg-card/60',
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden sm:flex items-center gap-2.5">
            {!AUTH_ENABLED ? (
              <Button asChild size="sm">
                <Link to="/workspace">
                  Open Workspace <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : session ? (
              <Button asChild size="sm">
                <Link to="/dashboard">
                  Dashboard <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/login">Log in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/register">
                    Start Free <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className="lg:hidden rounded-lg border border-border p-2 text-foreground hover:bg-card"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="lg:hidden border-t border-border/60 bg-[#070614]/95 backdrop-blur-xl">
            <div className="container py-4 flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'rounded-lg px-3 py-2.5 text-sm font-medium',
                      isActive ? 'text-neon-cyan bg-neon-blue/10' : 'text-muted-foreground',
                    )
                  }
                >
                  {link.label}
                </NavLink>
              ))}
              <div className="mt-3 pt-3 border-t border-border/60 flex gap-2">
                {!AUTH_ENABLED ? (
                  <Button asChild className="w-full" onClick={() => setMobileOpen(false)}>
                    <Link to="/workspace">Open Workspace</Link>
                  </Button>
                ) : session ? (
                  <Button asChild className="w-full" onClick={() => setMobileOpen(false)}>
                    <Link to="/dashboard">Open Dashboard</Link>
                  </Button>
                ) : (
                  <>
                    <Button asChild variant="outline" className="flex-1" onClick={() => setMobileOpen(false)}>
                      <Link to="/login">Log in</Link>
                    </Button>
                    <Button asChild className="flex-1" onClick={() => setMobileOpen(false)}>
                      <Link to="/register">Start Free</Link>
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border/60 bg-[#070614]/95 mt-20">
        <div className="container py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-3 md:col-span-1">
            <Logo />
            <p className="text-sm text-muted-foreground leading-relaxed">
              Instant AI background removal built for e-commerce, creators, and developer APIs.
            </p>
            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
              <ShieldCheck className="h-4 w-4" /> Zero permanent storage • 24h TTL
            </div>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">Product</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link to="/features" className="hover:text-neon-cyan transition-colors">Features</Link></li>
              <li><Link to="/pricing" className="hover:text-neon-cyan transition-colors">Pricing</Link></li>
              <li><Link to="/docs" className="hover:text-neon-cyan transition-colors">API Documentation</Link></li>
              <li><Link to="/workspace" className="hover:text-neon-cyan transition-colors">Upload Workspace</Link></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">Company</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link to="/about" className="hover:text-neon-cyan transition-colors">About</Link></li>
              <li><Link to="/blog" className="hover:text-neon-cyan transition-colors">Blog</Link></li>
              <li><Link to="/contact" className="hover:text-neon-cyan transition-colors">Contact</Link></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">Legal</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link to="/privacy" className="hover:text-neon-cyan transition-colors">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-neon-cyan transition-colors">Terms of Service</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-border/50">
          <div className="container py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
            <p>© {new Date().getFullYear()} SnapCut AI. All rights reserved.</p>
            <p>Powered by Supabase • Cloudinary • n8n Cloud • Razorpay</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
