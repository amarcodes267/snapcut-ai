import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Loader2, MailCheck, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { resendVerificationEmail } from '@/services/auth.service';
import { useAuthStore } from '@/stores/authStore';

export function VerifyEmailPage() {
  const location = useLocation();
  const { user } = useAuthStore();
  const initialEmail = (location.state as { email?: string } | null)?.email ?? user?.email ?? '';
  const [email, setEmail] = useState(initialEmail);
  const [resending, setResending] = useState(false);

  const isVerified = Boolean(user?.email_confirmed_at);

  const handleResend = async () => {
    if (!email.trim()) {
      toast.error('Please enter your email address first.');
      return;
    }
    setResending(true);
    try {
      await resendVerificationEmail(email.trim());
      toast.success('Verification email resent! Check your inbox.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not resend verification email');
    } finally {
      setResending(false);
    }
  };

  return (
    <Card className="glass-card">
      <CardHeader className="text-center space-y-2">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-neon-cyan/15 text-neon-cyan border border-neon-cyan/30">
          {isVerified ? <CheckCircle2 className="h-6 w-6 text-emerald-400" /> : <MailCheck className="h-6 w-6" />}
        </div>
        <CardTitle className="text-2xl font-display">
          {isVerified ? 'Email verified!' : 'Verify your email'}
        </CardTitle>
        <CardDescription>
          {isVerified
            ? 'Your SnapCut AI account is active and ready for background removals.'
            : 'Click the confirmation link sent to your inbox to activate your account.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isVerified ? (
          <Button asChild className="w-full">
            <Link to="/dashboard">Open Dashboard</Link>
          </Button>
        ) : (
          <>
            <div className="space-y-2">
              <Label htmlFor="verify-email">Email address</Label>
              <Input
                id="verify-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
              />
            </div>
            <Button onClick={handleResend} variant="secondary" className="w-full" disabled={resending}>
              {resending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Resend Verification Email
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Already confirmed?{' '}
              <Link to="/login" className="text-neon-cyan hover:underline">
                Sign in
              </Link>
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
