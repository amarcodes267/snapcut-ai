import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, CheckCircle2, Loader2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { sendPasswordReset } from '@/services/auth.service';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
});

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (values: { email: string }) => {
    try {
      await sendPasswordReset(values.email);
      setSent(true);
      toast.success('Password reset link sent');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send reset email');
    }
  };

  return (
    <Card className="glass-card">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-2xl font-display">Reset password</CardTitle>
        <CardDescription>We&apos;ll send a secure Supabase reset link to your email.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {sent ? (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="h-11 w-11 text-emerald-400 mx-auto" />
            <p className="text-sm text-muted-foreground">
              If an account exists for that address, you&apos;ll receive a password reset email shortly.
            </p>
            <Button asChild variant="outline" className="w-full">
              <Link to="/login">
                <ArrowLeft className="h-4 w-4" /> Back to Sign In
              </Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="email">Email address</Label>
              <Input id="email" type="email" placeholder="you@company.com" {...register('email')} />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
              Send Reset Link
            </Button>

            <div className="text-center">
              <Link to="/login" className="text-xs text-neon-cyan hover:underline inline-flex items-center gap-1">
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
