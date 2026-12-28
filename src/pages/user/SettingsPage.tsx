import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, Lock, Save, User } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { GuestModeNotice } from '@/components/shared/GuestModeNotice';
import { AUTH_ENABLED } from '@/lib/authMode';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/stores/authStore';
import {
  fetchAccountSnapshot,
  updatePassword,
  updateProfileName,
} from '@/services/auth.service';

const profileSchema = z.object({
  fullName: z.string().min(2, 'Name must be at least 2 characters'),
});

const passwordSchema = z
  .object({
    password: z.string().min(8, 'Minimum 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export function SettingsPage() {
  const { user, profile, isAccountLoading, setAccountData } = useAuthStore();
  const isGuest = !AUTH_ENABLED && !user;
  const [savingPw, setSavingPw] = useState(false);

  const profileForm = useForm<{ fullName: string }>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: profile?.full_name ?? '',
    },
  });

  // Hydrate form once async profile loads without clobbering active user edits
  useEffect(() => {
    if (profile && !profileForm.formState.isDirty) {
      profileForm.reset({ fullName: profile.full_name ?? '' });
    }
  }, [profile, profileForm]);

  const pwForm = useForm<{ password: string; confirmPassword: string }>({
    resolver: zodResolver(passwordSchema),
  });

  const onSaveProfile = async (values: { fullName: string }) => {
    if (!user) return;
    try {
      await updateProfileName(user.id, values.fullName);
      const snapshot = await fetchAccountSnapshot(user.id);
      setAccountData(snapshot);
      profileForm.reset({ fullName: snapshot.profile?.full_name ?? values.fullName });
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update profile');
    }
  };

  const onChangePassword = async (values: { password: string; confirmPassword: string }) => {
    setSavingPw(true);
    try {
      await updatePassword(values.password);
      pwForm.reset();
      toast.success('Password updated successfully');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setSavingPw(false);
    }
  };

  if (isGuest) {
    return (
      <div className="space-y-8 max-w-3xl">
        <PageHeader
          title="Account Settings"
          description="Manage your profile details, role badge, and password security."
          badge={<Badge variant="cyan">Guest Mode</Badge>}
        />
        <GuestModeNotice
          title="Profile & Password Settings Unavailable in Guest Mode"
          description="Login and signup are temporarily disabled. Once authentication is restored, you can update your profile name and password here."
          actionTo="/workspace"
          actionLabel="Open Workspace"
        />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-3xl">
      <PageHeader
        title="Account Settings"
        description="Manage your profile details, role badge, and password security."
        badge={<Badge variant={profile?.role === 'admin' ? 'purple' : 'default'}>{profile?.role ?? 'user'}</Badge>}
      />

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5 text-neon-cyan" /> Profile Information
          </CardTitle>
          <CardDescription>Email address is verified and managed through Supabase Auth.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="settings-email">Email</Label>
              <Input id="settings-email" value={user?.email ?? ''} disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-name">Full Name</Label>
              <Input
                id="settings-name"
                disabled={isAccountLoading && !profile}
                placeholder={isAccountLoading ? 'Loading profile...' : 'Your full name'}
                {...profileForm.register('fullName')}
              />
              {profileForm.formState.errors.fullName && (
                <p className="text-xs text-destructive">
                  {profileForm.formState.errors.fullName.message}
                </p>
              )}
            </div>
            <Button type="submit" disabled={profileForm.formState.isSubmitting || (isAccountLoading && !profile)}>
              {profileForm.formState.isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Changes
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-neon-purple" /> Change Password
          </CardTitle>
          <CardDescription>Use a strong unique password of at least 8 characters.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={pwForm.handleSubmit(onChangePassword)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-pw">New Password</Label>
              <Input id="new-pw" type="password" {...pwForm.register('password')} />
              {pwForm.formState.errors.password && (
                <p className="text-xs text-destructive">
                  {pwForm.formState.errors.password.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-pw">Confirm New Password</Label>
              <Input id="confirm-pw" type="password" {...pwForm.register('confirmPassword')} />
              {pwForm.formState.errors.confirmPassword && (
                <p className="text-xs text-destructive">
                  {pwForm.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>
            <Button type="submit" variant="secondary" disabled={savingPw}>
              {savingPw ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              Update Password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
