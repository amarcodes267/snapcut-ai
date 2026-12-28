import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertTriangle, CheckCircle2, Loader2, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getSupabaseClient } from '@/lib/supabase';
import { updatePassword } from '@/services/auth.service';

const resetSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ResetValues = z.infer<typeof resetSchema>;
type RecoveryState = 'checking' | 'ready' | 'invalid' | 'success';

function hasUrlErrorParams(): string | null {
  const hash = window.location.hash.replace(/^#/, '');
  const search = window.location.search.replace(/^\?/, '');
  const hashParams = new URLSearchParams(hash);
  const searchParams = new URLSearchParams(search);
  return (
    hashParams.get('error_description') ||
    searchParams.get('error_description') ||
    hashParams.get('error_code') ||
    searchParams.get('error_code') ||
    hashParams.get('error') ||
    searchParams.get('error')
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<RecoveryState>('checking');
  const [linkError, setLinkError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
  });

  useEffect(() => {
    const supabase = getSupabaseClient();
    const urlError = hasUrlErrorParams();
    if (urlError) {
      setLinkError(decodeURIComponent(urlError.replace(/\+/g, ' ')));
      setState('invalid');
      return;
    }

    if (!supabase) {
      setLinkError('Supabase authentication is not configured.');
      setState('invalid');
      return;
    }

    let active = true;
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const searchParams = new URLSearchParams(window.location.search.replace(/^\?/, ''));
    const hasPendingRecovery = Boolean(
      searchParams.get('code') ||
        hashParams.get('type') === 'recovery' ||
        hashParams.get('access_token'),
    );
    let fallbackTimer: number | undefined;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) {
        if (fallbackTimer) window.clearTimeout(fallbackTimer);
        setState('ready');
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (session) {
        if (fallbackTimer) window.clearTimeout(fallbackTimer);
        setState('ready');
      } else if (hasPendingRecovery) {
        // Allow time for async PKCE code/hash token exchange before declaring expired
        fallbackTimer = window.setTimeout(() => {
          if (active) {
            setState((prev) => (prev === 'ready' ? 'ready' : 'invalid'));
          }
        }, 4000);
      } else {
        setState((prev) => (prev === 'ready' ? 'ready' : 'invalid'));
      }
    });

    return () => {
      active = false;
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      subscription.unsubscribe();
    };
  }, []);

  const onSubmit = async (values: ResetValues) => {
    try {
      await updatePassword(values.password);
      setState('success');
      toast.success('Password updated successfully!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update password');
    }
  };

  return (
    <Card className="glass-card">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-2xl font-display">Set a new password</CardTitle>
        <CardDescription>
          Choose a strong password to finish recovering your SnapCut AI account.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {state === 'checking' && (
          <div className="py-8 flex flex-col items-center gap-3 text-sm text-muted-foreground">
            <Loader2 className="h-8 w-8 animate-spin text-neon-cyan" />
            <span>Validating your password reset link...</span>
          </div>
        )}

        {state === 'invalid' && (
          <div className="py-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">Reset link expired or invalid</h3>
              <p className="text-sm text-muted-foreground">
                {linkError || 'Request a new password reset email to continue.'}
              </p>
            </div>
            <Button asChild className="w-full">
              <Link to="/forgot-password">Request New Reset Link</Link>
            </Button>
          </div>
        )}

        {state === 'success' && (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="h-11 w-11 text-emerald-400 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">Password updated</h3>
              <p className="text-sm text-muted-foreground">
                Your account password has been changed successfully.
              </p>
            </div>
            <Button className="w-full" onClick={() => navigate('/dashboard', { replace: true })}>
              Continue to Dashboard
            </Button>
          </div>
        )}

        {state === 'ready' && (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="reset-password">New password</Label>
              <Input
                id="reset-password"
                type="password"
                autoComplete="new-password"
                placeholder="Min 8 chars, 1 uppercase, 1 number"
                {...register('password')}
              />
              {errors.password && (
                <p className="text-xs text-destructive">{errors.password.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="reset-confirm-password">Confirm new password</Label>
              <Input
                id="reset-confirm-password"
                type="password"
                autoComplete="new-password"
                placeholder="Repeat new password"
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p className="text-xs text-destructive">{errors.confirmPassword.message}</p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              Update Password
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
