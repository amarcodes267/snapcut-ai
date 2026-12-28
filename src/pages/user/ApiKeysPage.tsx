import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, BookOpen, Copy, Crown, KeyRound, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { CodeBlock } from '@/components/shared/CodeBlock';
import { ConfigNoticeBanner } from '@/components/shared/ConfigNoticeBanner';
import { GuestModeNotice } from '@/components/shared/GuestModeNotice';
import { AUTH_ENABLED } from '@/lib/authMode';
import { integrationStatus } from '@/lib/env';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { hasUnlimitedQuota, useAuthStore } from '@/stores/authStore';
import {
  createApiKey,
  deleteApiKey,
  fetchUserApiKeys,
  toggleApiKeyStatus,
} from '@/services/apikeys.service';

export function ApiKeysPage() {
  const { user, subscription } = useAuthStore();
  const isGuest = !AUTH_ENABLED && !user;
  const isPro = hasUnlimitedQuota(subscription);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [creating, setCreating] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

  const { data: keys, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['api-keys', user?.id],
    queryFn: () => fetchUserApiKeys(user!.id),
    enabled: Boolean(user?.id && integrationStatus.supabase),
  });

  const handleCreate = async () => {
    if (!isPro) {
      toast.error('B2B Public API keys require an active Pro Monthly subscription.');
      return;
    }
    if (!user || !keyName.trim()) {
      toast.error('Enter a descriptive name for the key.');
      return;
    }
    setCreating(true);
    try {
      const { rawKey } = await createApiKey({ userId: user.id, name: keyName });
      setRevealedKey(rawKey);
      setKeyName('');
      await queryClient.invalidateQueries({ queryKey: ['api-keys', user.id] });
      toast.success('API key generated. Copy it now—it will not be shown again.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create API key');
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (id: string, isActive: boolean) => {
    if (!user) return;
    try {
      await toggleApiKeyStatus(id, user.id, isActive);
      await queryClient.invalidateQueries({ queryKey: ['api-keys', user.id] });
      toast.success(isActive ? 'API key enabled' : 'API key paused');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleDelete = async (id: string) => {
    if (!user) return;
    try {
      await deleteApiKey(id, user.id);
      await queryClient.invalidateQueries({ queryKey: ['api-keys', user.id] });
      toast.success('API key revoked and deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="B2B API Keys"
        description="Authenticate automated background removal pipelines. Keys are SHA-256 hashed in Supabase."
        actions={
          <div className="flex gap-2.5">
            <Button asChild variant="outline">
              <Link to="/docs">
                <BookOpen className="h-4 w-4" /> API Docs
              </Link>
            </Button>
            <Dialog
              open={open}
              onOpenChange={(next) => {
                setOpen(next);
                if (!next) setRevealedKey(null);
              }}
            >
              <DialogTrigger asChild>
                <Button disabled={!isPro || !integrationStatus.supabase}>
                  <Plus className="h-4 w-4" /> Create API Key
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{revealedKey ? 'Copy Your New API Key' : 'Create API Key'}</DialogTitle>
                  <DialogDescription>
                    {revealedKey
                      ? 'Store this secret safely. For security, SnapCut AI stores only its SHA-256 hash and cannot reveal it again.'
                      : 'Give your key a clear label (e.g. Shopify Production Sync).'}
                  </DialogDescription>
                </DialogHeader>

                {revealedKey ? (
                  <CodeBlock code={revealedKey} title="x-api-key secret" />
                ) : (
                  <div className="space-y-2 py-2">
                    <Label htmlFor="api-key-name">Key Name</Label>
                    <Input
                      id="api-key-name"
                      placeholder="e.g. E-commerce Catalog Worker"
                      value={keyName}
                      onChange={(e) => setKeyName(e.target.value)}
                    />
                  </div>
                )}

                <DialogFooter>
                  {revealedKey ? (
                    <Button
                      onClick={async () => {
                        await navigator.clipboard.writeText(revealedKey);
                        toast.success('Copied to clipboard');
                        setOpen(false);
                        setRevealedKey(null);
                      }}
                    >
                      <Copy className="h-4 w-4" /> Copy & Close
                    </Button>
                  ) : (
                    <Button onClick={handleCreate} disabled={creating}>
                      {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                      Generate Key
                    </Button>
                  )}
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      <ConfigNoticeBanner onlyKeys={['supabase', 'publicApi']} />

      {isGuest && (
        <GuestModeNotice
          title="API Key Management Paused in Guest Mode"
          description="Generating or revoking SHA-256 hashed B2B API keys requires an authenticated Pro Monthly account. Full API endpoint documentation remains publicly accessible."
          actionTo="/docs"
          actionLabel="Read API Docs"
        />
      )}

      {!isGuest && !isPro && (
        <div className="rounded-lg border border-neon-purple/40 bg-neon-purple/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-purple-100">
            <Crown className="h-5 w-5 text-neon-purple shrink-0 mt-0.5" />
            <span>
              B2B Public API access is a <strong>Pro Monthly</strong> feature. Creating and calling
              API keys is enforced at the database level.
            </span>
          </div>
          <Button asChild size="sm">
            <Link to="/billing">Upgrade to Pro</Link>
          </Button>
        </div>
      )}

      <Card className="glass-card">
        <CardContent className="p-6">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm text-red-200">
                <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                <span>
                  {error instanceof Error ? error.message : 'Unable to load API keys.'}
                </span>
              </div>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : !keys || keys.length === 0 ? (
            <EmptyState
              icon={<KeyRound className="h-6 w-6" />}
              title="No API keys yet"
              description={
                isPro
                  ? 'Generate your first key to integrate SnapCut AI background removal into any app or backend.'
                  : 'Upgrade to Pro Monthly to generate API keys and integrate SnapCut AI into your backend.'
              }
              action={
                isPro ? (
                  <Button onClick={() => setOpen(true)}>
                    <Plus className="h-4 w-4" /> Create First Key
                  </Button>
                ) : (
                  <Button asChild>
                    <Link to="/billing">
                      <Crown className="h-4 w-4" /> Upgrade to Pro
                    </Link>
                  </Button>
                )
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Key Prefix</TableHead>
                  <TableHead>Rate Limit</TableHead>
                  <TableHead>Requests</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="text-right">Revoke</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {keys.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell className="font-medium">{k.name}</TableCell>
                    <TableCell className="font-mono text-xs text-neon-cyan">{k.key_prefix}</TableCell>
                    <TableCell>
                      <Badge variant="muted">{k.rate_limit_per_min}/min</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{k.requests_count}</TableCell>
                    <TableCell>
                      <Switch
                        checked={k.is_active}
                        onCheckedChange={(checked) => handleToggle(k.id, checked)}
                        aria-label={`Toggle ${k.name}`}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="destructive"
                        size="icon"
                        aria-label={`Revoke ${k.name}`}
                        onClick={() => handleDelete(k.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
