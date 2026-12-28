import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Coins,
  CreditCard,
  Download,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { Logo } from '@/components/shared/Logo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AUTH_ENABLED } from '@/lib/authMode';
import { getRemainingCredits, useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import { signOutUser } from '@/services/auth.service';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const USER_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/workspace', label: 'Upload Workspace', icon: UploadCloud },
  { to: '/downloads', label: 'Downloads', icon: Download },
  { to: '/credits', label: 'Credits', icon: Coins },
  { to: '/billing', label: 'Billing', icon: CreditCard },
  { to: '/api-keys', label: 'API Keys', icon: KeyRound },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function DashboardLayout() {
  const { user, profile, credits, subscription } = useAuthStore();
  const { mobileNavOpen, setMobileNavOpen } = useUiStore();
  const navigate = useNavigate();

  const isGuest = !AUTH_ENABLED && !user;
  const quota = getRemainingCredits(credits, subscription);
  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'Account';
  const initials = displayName.slice(0, 2).toUpperCase();

  const handleSignOut = async () => {
    try {
      await signOutUser();
      toast.success('Signed out');
      navigate('/');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to sign out');
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5 border-b border-border/60">
        <Logo to="/dashboard" />
        <button
          type="button"
          className="lg:hidden rounded-lg p-1 text-muted-foreground hover:text-foreground"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="p-4">
        <Button asChild className="w-full" size="sm">
          <Link to="/workspace" onClick={() => setMobileNavOpen(false)}>
            <Sparkles className="h-4 w-4" /> Remove Background
          </Link>
        </Button>
      </div>

      <nav className="flex-1 space-y-1 px-3 overflow-y-auto" aria-label="Dashboard navigation">
        {USER_NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setMobileNavOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all',
                isActive
                  ? 'bg-neon-blue/15 text-neon-cyan border border-neon-blue/30 shadow-[0_0_16px_-8px_rgba(14,165,255,0.6)]'
                  : 'text-muted-foreground hover:text-foreground hover:bg-card/80 border border-transparent',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}

        {AUTH_ENABLED && profile?.role === 'admin' && (
          <NavLink
            to="/admin"
            onClick={() => setMobileNavOpen(false)}
            className="mt-4 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-neon-purple border border-neon-purple/30 bg-neon-purple/10 hover:bg-neon-purple/20 transition-colors"
          >
            <Shield className="h-4 w-4 shrink-0" />
            <span>Admin Panel</span>
          </NavLink>
        )}
      </nav>

      {/* Quota footer card */}
      <div className="p-4 border-t border-border/60">
        {isGuest ? (
          <div className="rounded-lg border border-border/80 bg-neon-bg/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Session Mode</span>
              <Badge variant="cyan">Guest</Badge>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Login &amp; signup are temporarily disabled. Core exploration &amp; upload validation remain open.
            </p>
            <Link to="/" className="block text-xs font-medium text-neon-cyan hover:underline">
              Back to Home →
            </Link>
          </div>
        ) : (
          <div className="rounded-lg border border-border/80 bg-neon-bg/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Active Plan</span>
              <Badge variant={quota.unlimited ? 'purple' : 'default'}>
                {quota.unlimited ? 'Pro Monthly' : 'Free Tier'}
              </Badge>
            </div>
            <div className="text-sm font-semibold text-foreground">
              {quota.unlimited
                ? 'Unlimited cutouts'
                : `${quota.dailyRemaining} daily · ${quota.packRemaining} pack`}
            </div>
            {!quota.unlimited && (
              <Link
                to="/billing"
                className="block text-xs font-medium text-neon-cyan hover:underline"
              >
                Upgrade to Pro →
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-neon-bg">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-border/60 bg-[#0b091d]/92 backdrop-blur-xl">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#0b091d] border-r border-border/60">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 border-b border-border/60 bg-[#070614]/85 backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border border-border p-2 text-foreground hover:bg-card"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>AI Pipeline Ready · Avg &lt; 5s</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {isGuest ? (
              <>
                <Badge variant="cyan" className="px-3 py-1">Guest Mode</Badge>
                <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
                  <Link to="/">Home</Link>
                </Button>
              </>
            ) : (
              <>
                <Link to="/credits" className="hidden sm:inline-flex">
                  <Badge variant={quota.unlimited ? 'purple' : 'cyan'} className="px-3 py-1">
                    <Coins className="h-3.5 w-3.5" />
                    {quota.unlimited ? 'Unlimited' : `${quota.totalRemaining} left`}
                  </Badge>
                </Link>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="flex items-center gap-2.5 rounded-full border border-border/80 bg-card/60 pl-1 pr-3 py-1 hover:border-neon-blue/50 transition-colors"
                    >
                      <Avatar className="h-7 w-7">
                        <AvatarImage src={profile?.avatar_url ?? undefined} alt={displayName} />
                        <AvatarFallback>{initials}</AvatarFallback>
                      </Avatar>
                      <span className="hidden md:inline text-xs font-medium text-foreground max-w-[120px] truncate">
                        {displayName}
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <div className="px-2.5 py-2">
                      <p className="text-xs font-semibold text-foreground truncate">{displayName}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{user?.email}</p>
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => navigate('/settings')}>
                      <Settings className="h-4 w-4" /> Account Settings
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate('/billing')}>
                      <CreditCard className="h-4 w-4" /> Billing & Plans
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate('/api-keys')}>
                      <KeyRound className="h-4 w-4" /> API Keys
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
                      <LogOut className="h-4 w-4" /> Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
