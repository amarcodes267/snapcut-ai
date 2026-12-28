import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { PaginationControls } from '@/components/shared/PaginationControls';
import { QueryErrorState } from '@/components/shared/QueryErrorState';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuthStore } from '@/stores/authStore';
import {
  fetchAdminUsersPage,
  updateUserActiveStatus,
  updateUserRole,
} from '@/services/admin.service';
import type { UserRole } from '@/types/database';

const PAGE_SIZE = 20;

export function AdminUsersPage() {
  const { user: currentAdmin } = useAuthStore();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['admin-users', page, search, roleFilter, statusFilter],
    queryFn: () =>
      fetchAdminUsersPage({
        page,
        pageSize: PAGE_SIZE,
        search,
        role: roleFilter,
        status: statusFilter,
      }),
  });

  const users = data?.rows ?? [];
  const total = data?.total ?? 0;

  const handleRoleChange = async (userId: string, role: UserRole) => {
    try {
      await updateUserRole(userId, role, currentAdmin?.id);
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success('User role updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update role');
    }
  };

  const handleActiveToggle = async (userId: string, isActive: boolean) => {
    try {
      await updateUserActiveStatus(userId, isActive, currentAdmin?.id);
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success(isActive ? 'Account enabled' : 'Account suspended');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="User Management"
        description="Search, filter, and manage customer accounts, administrator roles, and active status."
        badge={<Badge variant="purple">{total} Accounts</Badge>}
      />

      <Card className="glass-card">
        <CardContent className="p-6 space-y-5">
          {/* Search & Filters */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by name or email..."
                aria-label="Search users"
                className="pl-9"
              />
            </div>
            <Select
              value={roleFilter}
              onValueChange={(val) => {
                setRoleFilter(val as UserRole | 'all');
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full md:w-36">
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                <SelectItem value="user">user</SelectItem>
                <SelectItem value="admin">admin</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val as 'all' | 'active' | 'suspended');
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full md:w-40">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <QueryErrorState
              message={error instanceof Error ? error.message : 'Unable to load user accounts.'}
              onRetry={() => refetch()}
            />
          ) : users.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              No users match the current search or filters.
            </p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Active</TableHead>
                    <TableHead>Joined</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => {
                    const isSelf = Boolean(currentAdmin?.id && u.id === currentAdmin.id);
                    return (
                      <TableRow key={u.id}>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            <span>{u.full_name || '—'}</span>
                            {isSelf && (
                              <Badge variant="purple" className="text-[10px] px-1.5 py-0">
                                <ShieldCheck className="h-3 w-3" /> You
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">{u.email}</TableCell>
                        <TableCell className="w-40">
                          <Select
                            value={u.role}
                            disabled={isSelf}
                            onValueChange={(val) => handleRoleChange(u.id, val as UserRole)}
                          >
                            <SelectTrigger
                              className="h-8 text-xs"
                              title={
                                isSelf
                                  ? 'Self-demotion is disabled to prevent admin lockout'
                                  : undefined
                              }
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="user">user</SelectItem>
                              <SelectItem value="admin">admin</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={u.is_active}
                              disabled={isSelf}
                              onCheckedChange={(val) => handleActiveToggle(u.id, val)}
                              aria-label={`Toggle active status for ${u.email}`}
                            />
                            {isSelf && (
                              <span className="text-[10px] text-muted-foreground">Protected</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(u.created_at).toLocaleDateString()}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <PaginationControls
                page={page}
                pageSize={PAGE_SIZE}
                total={total}
                isFetching={isFetching}
                onPageChange={setPage}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
