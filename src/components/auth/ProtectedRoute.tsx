import { useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Ban, Loader2, LogOut, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '@/stores/authStore';
import { signOutUser } from '@/services/auth.service';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

function AuthLoadingScreen({ colorClass = 'text-neon-cyan' }: { colorClass?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading account"
      className="flex min-h-screen flex-col items-center justify-center gap-3"
    >
      <Loader2 className={`h-8 w-8 animate-spin ${colorClass}`} />
      <p className="text-xs text-muted-foreground">Verifying your account...</p>
    </div>
  );
}

function SuspendedAccountScreen() {
  const { reset } = useAuthStore();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutUser();
      reset();
      navigate('/login', { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to sign out');
      setSigningOut(false);
    }
  };

  return (
    <div className="flex min-h-[75vh] items-center justify-center p-6">
      <Card className="max-w-md w-full border-destructive/40 glass-card">
        <CardContent className="p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/15 text-destructive">
            <Ban className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-foreground">Account Suspended</h2>
          <p className="text-sm text-muted-foreground">
            Your SnapCut AI account has been deactivated by an administrator and cannot access the
            workspace or dashboard. Contact support if you believe this is a mistake.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
            <Button asChild variant="outline">
              <Link to="/contact">Contact Support</Link>
            </Button>
            <Button variant="destructive" onClick={handleSignOut} disabled={signingOut}>
              {signingOut ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              Sign Out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function ProtectedRoute() {
  const { session, profile, isInitialized, isAccountLoading } = useAuthStore();
  const location = useLocation();

  if (!isInitialized || isAccountLoading) {
    return <AuthLoadingScreen colorClass="text-neon-cyan" />;
  }

  if (!session) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (profile?.is_active === false) {
    return <SuspendedAccountScreen />;
  }

  return <Outlet />;
}

export function AdminRoute() {
  const { session, profile, isInitialized, isAccountLoading } = useAuthStore();
  const location = useLocation();

  if (!isInitialized || isAccountLoading) {
    return <AuthLoadingScreen colorClass="text-neon-purple" />;
  }

  if (!session) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (profile?.is_active === false) {
    return <SuspendedAccountScreen />;
  }

  if (profile?.role !== 'admin') {
    return (
      <div className="flex min-h-[70vh] items-center justify-center p-6">
        <Card className="max-w-md w-full border-destructive/40">
          <CardContent className="p-8 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/15 text-destructive">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-bold text-foreground">Admin Access Required</h2>
            <p className="text-sm text-muted-foreground">
              Your account does not have administrator privileges. Contact your workspace owner to update your role in Supabase.
            </p>
            <Button asChild variant="outline">
              <Link to="/dashboard">Back to Dashboard</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <Outlet />;
}
