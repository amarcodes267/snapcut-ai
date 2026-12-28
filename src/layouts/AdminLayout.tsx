import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  CreditCard,
  LayoutDashboard,
  ScrollText,
  Shield,
  Users,
} from 'lucide-react';
import { Logo } from '@/components/shared/Logo';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/logs', label: 'Logs', icon: ScrollText },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard },
];

export function AdminLayout() {
  return (
    <div className="min-h-screen flex bg-neon-bg">
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-neon-purple/25 bg-[#0b091d]/95">
        <div className="flex h-16 items-center justify-between px-5 border-b border-border/60">
          <Logo to="/admin" />
          <Badge variant="purple">Admin</Badge>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Admin navigation">
          {ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all',
                  isActive
                    ? 'bg-neon-purple/15 text-neon-purple border border-neon-purple/35'
                    : 'text-muted-foreground hover:text-foreground hover:bg-card/80 border border-transparent',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-border/60">
          <Link
            to="/dashboard"
            className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-neon-blue/40 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to User App
          </Link>
        </div>
      </aside>

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 border-b border-border/60 bg-[#070614]/85 backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
            <Shield className="h-4 w-4 text-neon-purple" />
            <span>SnapCut AI Operations Console</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex lg:hidden gap-1">
              {ADMIN_NAV.map(({ to, icon: Icon, end, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  aria-label={label}
                  className={({ isActive }) =>
                    cn(
                      'p-2 rounded-lg',
                      isActive ? 'bg-neon-purple/20 text-neon-purple' : 'text-muted-foreground',
                    )
                  }
                >
                  <Icon className="h-4 w-4" />
                </NavLink>
              ))}
            </div>
            <Badge variant="success" className="hidden sm:inline-flex">
              <Activity className="h-3.5 w-3.5" /> Monitoring Live
            </Badge>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
