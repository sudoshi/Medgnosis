// =============================================================================
// Admin Pillar II — Users, Sessions, RBAC Matrix & Auth Federation
// Upgrades UsersTab (wiring existing PATCH /admin/users/:id edit & reactivate,
// hiding super_admin from regular admins, adding MFA badges & admin session
// revocation) and integrates super_admin Authentik OIDC federation + test history.
// =============================================================================

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  CheckCircle2,
  ClipboardCopy,
  KeyRound,
  LogOut,
  Mail,
  Pencil,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { ROLE_PERMISSION_DEFINITIONS } from '@medgnosis/shared';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useAuthStore } from '../../../stores/auth.js';
import { useToast } from '../../../stores/ui.js';
import { RoleBadge, fmtDate, fmtDateTime } from '../helpers.js';
import { AdminActionGuard } from '../components/AdminActionGuard.js';
import { InspectorDrawer } from '../components/InspectorDrawer.js';
import { QueryError } from '../../../components/QueryError.js';
import type { AdminProviderOption, AdminUser, AuthProviderSetting, SystemHealth } from '../types.js';
import type { AdminUserSession } from '../types/platform.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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

type AccessSubTab = 'users' | 'rbac' | 'auth';

interface ExtendedAdminUser extends AdminUser {
  mfa_enabled?: boolean;
  ai_consent_given_at?: string | null;
  active_session_count?: number;
}

interface InviteDelivery {
  user: { id: string; email: string; first_name: string; role: string };
  invite: { id: string; expires_at: string; activation_url: string; email_sent: boolean };
}

export function AccessAuthPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin());
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab: AccessSubTab =
    searchParams.get('view') === 'auth' && isSuperAdmin
      ? 'auth'
      : searchParams.get('view') === 'rbac'
        ? 'rbac'
        : 'users';

  const [tab, setTab] = useState<AccessSubTab>(initialTab);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  // Modals / Drawers
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteDelivery, setInviteDelivery] = useState<InviteDelivery | null>(null);
  const [editingUser, setEditingUser] = useState<ExtendedAdminUser | null>(null);
  const [sessionsUser, setSessionsUser] = useState<ExtendedAdminUser | null>(null);
  const [guardTarget, setGuardTarget] = useState<
    | { kind: 'deactivate'; user: ExtendedAdminUser }
    | { kind: 'revoke-sessions'; user: ExtendedAdminUser }
    | { kind: 'save-auth' }
    | null
  >(null);

  // Invite form
  const [invEmail, setInvEmail] = useState('');
  const [invFirst, setInvFirst] = useState('');
  const [invLast, setInvLast] = useState('');
  const [invRole, setInvRole] = useState('provider');
  const [invProviderId, setInvProviderId] = useState<string>('none');

  // Edit user form
  const [editFirst, setEditFirst] = useState('');
  const [editLast, setEditLast] = useState('');
  const [editRole, setEditRole] = useState('provider');
  const [editActive, setEditActive] = useState(true);
  const [editProviderId, setEditProviderId] = useState<string>('none');

  // OIDC form (super_admin)
  const [oidcEnabled, setOidcEnabled] = useState(false);
  const [oidcLabel, setOidcLabel] = useState('Authentik');
  const [oidcDiscoveryUrl, setOidcDiscoveryUrl] = useState('');
  const [oidcClientId, setOidcClientId] = useState('');
  const [oidcSecretRef, setOidcSecretRef] = useState('OIDC_CLIENT_SECRET');
  const [oidcRedirectUri, setOidcRedirectUri] = useState('');
  const [oidcScopes, setOidcScopes] = useState('openid, profile, email, groups');
  const [oidcAllowedGroups, setOidcAllowedGroups] = useState('Medgnosis Admins');
  const [oidcAdminGroups, setOidcAdminGroups] = useState('Medgnosis Admins');

  const usersQ = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => api.get<{ users: ExtendedAdminUser[] }>('/admin/users'),
    staleTime: 30_000,
  });

  const providersQ = useQuery({
    queryKey: ['admin', 'providers'],
    queryFn: () => api.get<{ providers: AdminProviderOption[] }>('/admin/providers?limit=200'),
    enabled: inviteOpen || Boolean(editingUser),
    staleTime: 60_000,
  });
  const providerOptions = useMemo(() => providersQ.data?.data?.providers ?? [], [providersQ.data]);

  const sessionsQ = useQuery({
    queryKey: ['admin', 'users', sessionsUser?.id, 'sessions'],
    queryFn: () => api.get<{ sessions: AdminUserSession[] }>(`/admin/users/${sessionsUser!.id}/sessions`),
    enabled: Boolean(sessionsUser),
  });

  const authQ = useQuery({
    queryKey: ['admin', 'auth-providers'],
    queryFn: () => api.get<{ providers: AuthProviderSetting[] }>('/admin/auth-providers'),
    enabled: isSuperAdmin && tab === 'auth',
    staleTime: 30_000,
  });

  const healthAuthQ = useQuery({
    queryKey: ['admin', 'system-health'],
    queryFn: () => api.get<SystemHealth>('/admin/system-health'),
    enabled: isSuperAdmin && tab === 'auth',
    staleTime: 60_000,
  });

  const oidcProvider = authQ.data?.data?.providers.find((p) => p.provider_type === 'oidc');

  useEffect(() => {
    if (!oidcProvider) return;
    const s = oidcProvider.settings ?? {};
    const str = (k: string, fb = '') => (typeof s[k] === 'string' ? (s[k] as string) : fb);
    const list = (k: string, fb: string) =>
      Array.isArray(s[k]) ? (s[k] as string[]).join(', ') : typeof s[k] === 'string' ? (s[k] as string) : fb;
    setOidcEnabled(oidcProvider.enabled);
    setOidcLabel(str('label', oidcProvider.display_name));
    setOidcDiscoveryUrl(str('discovery_url'));
    setOidcClientId(str('client_id'));
    setOidcSecretRef(str('client_secret_ref', 'OIDC_CLIENT_SECRET'));
    setOidcRedirectUri(str('redirect_uri'));
    setOidcScopes(list('scopes', 'openid, profile, email, groups'));
    setOidcAllowedGroups(list('allowed_groups', 'Medgnosis Admins'));
    setOidcAdminGroups(list('admin_groups', 'Medgnosis Admins'));
  }, [oidcProvider]);

  // Mutations
  const inviteMut = useMutation({
    mutationFn: () =>
      api.post<InviteDelivery>('/admin/users', {
        email: invEmail.trim(),
        first_name: invFirst.trim(),
        last_name: invLast.trim() || undefined,
        role: invRole,
        ...(invProviderId !== 'none' ? { provider_id: Number(invProviderId) } : {}),
      }),
    onSuccess: (res) => {
      if (res.data) setInviteDelivery(res.data);
      toast.success(res.data?.invite.email_sent ? 'Invite email sent' : 'Invite created');
      setInviteOpen(false);
      setInvEmail('');
      setInvFirst('');
      setInvLast('');
      setInvProviderId('none');
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to invite user')),
  });

  const editUserMut = useMutation({
    mutationFn: () => {
      const initialProvider = editingUser?.provider_id ? String(editingUser.provider_id) : 'none';
      const providerChanged = editProviderId !== initialProvider;
      return api.patch(`/admin/users/${editingUser!.id}`, {
        first_name: editFirst.trim(),
        last_name: editLast.trim(),
        role: editRole,
        is_active: editActive,
        ...(providerChanged
          ? { provider_id: editProviderId === 'none' ? null : Number(editProviderId) }
          : {}),
      });
    },
    onSuccess: () => {
      toast.success('User updated');
      setEditingUser(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to update user')),
  });

  const deactivateMut = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/users/${id}`),
    onSuccess: () => {
      toast.success('User deactivated');
      setGuardTarget(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to deactivate user')),
  });

  const revokeSessionsMut = useMutation({
    mutationFn: (id: string) => api.post(`/admin/users/${id}/revoke-sessions`, {}),
    onSuccess: () => {
      toast.success('All active sessions revoked for user');
      setGuardTarget(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to revoke sessions')),
  });

  const resendInviteMut = useMutation({
    mutationFn: (id: string) => api.post<InviteDelivery>(`/admin/users/${id}/resend-invite`, {}),
    onSuccess: (res) => {
      if (res.data) setInviteDelivery(res.data);
      toast.success('Invite re-issued');
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to resend invite')),
  });

  const revokeInviteMut = useMutation({
    mutationFn: (id: string) => api.post(`/admin/users/${id}/revoke-invite`, {}),
    onSuccess: () => {
      toast.success('Invite revoked');
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to revoke invite')),
  });

  const saveOidcMut = useMutation({
    mutationFn: () => {
      const split = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);
      return api.patch('/admin/auth-providers/oidc', {
        display_name: oidcLabel,
        enabled: oidcEnabled,
        settings: {
          label: oidcLabel,
          discovery_url: oidcDiscoveryUrl,
          client_id: oidcClientId,
          client_secret_ref: oidcSecretRef,
          redirect_uri: oidcRedirectUri,
          scopes: split(oidcScopes),
          allowed_groups: split(oidcAllowedGroups),
          admin_groups: split(oidcAdminGroups),
        },
      });
    },
    onSuccess: () => {
      toast.success('Authentication provider saved');
      setGuardTarget(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'auth-providers'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to save auth provider')),
  });

  const testOidcMut = useMutation({
    mutationFn: () => api.post('/admin/auth-providers/oidc/test'),
    onSuccess: () => {
      toast.success('OIDC discovery probe succeeded');
      void qc.invalidateQueries({ queryKey: ['admin', 'system-health'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'OIDC discovery probe failed')),
  });

  const users = useMemo(() => usersQ.data?.data?.users ?? [], [usersQ.data]);
  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        `${u.first_name} ${u.last_name ?? ''}`.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  const mfaAdopted = users.filter((u) => u.is_active && u.mfa_enabled).length;
  const activeCount = users.filter((u) => u.is_active).length;

  const switchTab = (next: AccessSubTab) => {
    setTab(next);
    if (next === 'users') setSearchParams({});
    else setSearchParams({ view: next });
  };

  const openEditModal = (u: ExtendedAdminUser) => {
    setEditingUser(u);
    setEditFirst(u.first_name);
    setEditLast(u.last_name ?? '');
    setEditRole(u.role);
    setEditActive(u.is_active);
    setEditProviderId(u.provider_id ? String(u.provider_id) : 'none');
  };

  const formatProviderLabel = (p: AdminProviderOption) => {
    const name = p.display_name || `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || `Provider #${p.provider_id}`;
    return `${name}${p.npi_number ? ` · NPI ${p.npi_number}` : ''} (#${p.provider_id})`;
  };

  return (
    <div className="flex flex-col gap-2.5 min-w-0 lg:flex-1 lg:min-h-0">
      <div className="neo-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)] shrink-0">
            <Users size={14} strokeWidth={1.7} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-bright truncate">Users, Sessions, RBAC &amp; Auth Federation</h2>
            <p className="text-[10.5px] text-dim truncate">
              Account lifecycle, MFA adoption ({mfaAdopted}/{activeCount} active), session revocation &amp; OIDC federation
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg bg-[var(--bg-well)] p-0.5 border border-edge/30 shrink-0">
          <button
            type="button"
            onClick={() => switchTab('users')}
            className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold whitespace-nowrap ${tab === 'users' ? 'bg-[var(--primary-bg)] text-[var(--primary)] border border-[var(--primary-border)]' : 'text-dim hover:text-bright'}`}
          >
            Users &amp; Sessions
          </button>
          <button
            type="button"
            onClick={() => switchTab('rbac')}
            className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold whitespace-nowrap ${tab === 'rbac' ? 'bg-[var(--primary-bg)] text-[var(--primary)] border border-[var(--primary-border)]' : 'text-dim hover:text-bright'}`}
          >
            RBAC Matrix
          </button>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => switchTab('auth')}
              className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold whitespace-nowrap ${tab === 'auth' ? 'bg-[var(--primary-bg)] text-[var(--primary)] border border-[var(--primary-border)]' : 'text-dim hover:text-bright'}`}
            >
              Auth Providers
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: Users & Sessions */}
      {tab === 'users' && (
        <div className="flex flex-col gap-2.5 lg:flex-1 lg:min-h-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-56">
                <Search size={12} className="absolute left-2.5 top-2 text-ghost" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search users by name or email..."
                  className="pl-7 h-7 text-xs"
                />
              </div>
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger className="w-36 h-7 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  <SelectItem value="provider">Provider</SelectItem>
                  <SelectItem value="analyst">Analyst</SelectItem>
                  <SelectItem value="care_coordinator">Care Coordinator</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                  {isSuperAdmin && <SelectItem value="super_admin">Super Admin</SelectItem>}
                </SelectContent>
              </Select>
            </div>

            <Button size="sm" onClick={() => setInviteOpen(true)} className="h-7 px-2.5 text-[11px] gap-1">
              <UserPlus size={12} />
              <span>Invite User</span>
            </Button>
          </div>

          {usersQ.isError && <QueryError what="users directory" onRetry={() => void usersQ.refetch()} />}

          <section className="neo-surface p-0 overflow-hidden min-w-0 flex flex-col lg:flex-1 lg:min-h-0">
            <div className="min-h-[260px] max-h-[65vh] lg:max-h-none lg:flex-1 overflow-y-auto scrollbar-thin">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[var(--bg-surface)]">
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Panel Binding</TableHead>
                    <TableHead>MFA / Sessions</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Last Login</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                {filteredUsers.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <div className="text-xs font-semibold text-bright">
                        {u.first_name} {u.last_name ?? ''}
                      </div>
                      <div className="font-data text-[10.5px] text-dim">{u.email}</div>
                    </TableCell>
                    <TableCell><RoleBadge role={u.role} /></TableCell>
                    <TableCell>
                      {u.provider_id ? (
                        <span className="font-data text-[10.5px] text-bright">
                          {u.provider_display_name ||
                            `${u.provider_first_name ?? ''} ${u.provider_last_name ?? ''}`.trim() ||
                            `Provider #${u.provider_id}`}
                          <span className="text-dim ml-1">#{u.provider_id}</span>
                        </span>
                      ) : u.role === 'provider' ? (
                        <span className="sig-chip caution text-[9px]">Unbound (org fallback)</span>
                      ) : (
                        <span className="text-[10.5px] text-dim">Org / population-wide</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <span className={`sig-chip text-[9px] ${u.mfa_enabled ? 'optimal' : 'nominal'}`}>
                          {u.mfa_enabled ? 'MFA On' : 'MFA Off'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSessionsUser(u)}
                          className="font-data text-[10.5px] text-info hover:underline tabular-nums"
                        >
                          {u.active_session_count ?? 0} sess
                        </button>
                      </div>
                    </TableCell>
                    <TableCell>
                      {u.is_active ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald font-medium">
                          <CheckCircle2 size={12} /> Active
                        </span>
                      ) : u.pending_invite ? (
                        <span className="sig-chip caution text-[9px]">
                          Invite {u.pending_invite.status}
                        </span>
                      ) : (
                        <span className="sig-chip nominal text-[9px]">Inactive</span>
                      )}
                    </TableCell>
                    <TableCell className="font-data text-[11px] text-ghost">
                      {fmtDate(u.last_login_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          title="Edit user or reactivate"
                          onClick={() => openEditModal(u)}
                        >
                          <Pencil size={12} />
                        </Button>
                        {!u.is_active && u.pending_invite && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              title="Resend invite"
                              onClick={() => resendInviteMut.mutate(u.id)}
                            >
                              <Mail size={12} />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-amber"
                              title="Revoke invite"
                              onClick={() => revokeInviteMut.mutate(u.id)}
                            >
                              <Ban size={12} />
                            </Button>
                          </>
                        )}
                        {u.is_active && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-crimson"
                            title="Deactivate user"
                            onClick={() => setGuardTarget({ kind: 'deactivate', user: u })}
                          >
                            <Trash2 size={12} />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                </TableBody>
              </Table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: RBAC Matrix */}
      {tab === 'rbac' && (
        <section className="neo-surface p-0 overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-edge/25">
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
              Role &amp; Organization Boundary Matrix
            </h3>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Role</TableHead>
                <TableHead>Boundary Scope</TableHead>
                <TableHead>Permissions (Single Source)</TableHead>
                <TableHead>Authorized Capabilities</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ROLE_PERMISSION_DEFINITIONS.map((r) => (
                <TableRow key={r.role}>
                  <TableCell><RoleBadge role={r.role} /></TableCell>
                  <TableCell className="font-data text-xs text-bright whitespace-nowrap">{r.scope}</TableCell>
                  <TableCell className="font-data text-[10px] text-info max-w-[260px]">
                    {r.permissions.join(', ')}
                  </TableCell>
                  <TableCell className="text-xs text-dim">{r.capabilities}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}

      {/* TAB 3: Auth Providers (Super-Admin Only) */}
      {tab === 'auth' && isSuperAdmin && (
        <div className="space-y-3.5">
          <div className="neo-surface p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge/25 pb-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)]">
                  <KeyRound size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-bright">Authentik OIDC Federation</h3>
                  <p className="text-[11px] text-dim">
                    OIDC grants are capped at org-admin; <code className="font-data">super_admin</code> break-glass remains strictly local.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-dim">{oidcEnabled ? 'Enabled' : 'Disabled'}</span>
                <Switch checked={oidcEnabled} onCheckedChange={setOidcEnabled} aria-label="Enable OIDC" />
                <Button size="sm" variant="secondary" disabled={testOidcMut.isPending} onClick={() => testOidcMut.mutate()} className="gap-1">
                  <RefreshCw size={12} className={testOidcMut.isPending ? 'animate-spin' : ''} />
                  <span>Test Discovery</span>
                </Button>
                <Button size="sm" onClick={() => setGuardTarget({ kind: 'save-auth' })} className="gap-1">
                  <Save size={12} />
                  <span>Save</span>
                </Button>
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <label className="space-y-1">
                <span className="text-xs text-dim">Display Label</span>
                <Input value={oidcLabel} onChange={(e) => setOidcLabel(e.target.value)} className="h-8 text-xs" />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-dim">Client ID</span>
                <Input value={oidcClientId} onChange={(e) => setOidcClientId(e.target.value)} className="h-8 font-data text-xs" />
              </label>
              <label className="space-y-1 lg:col-span-2">
                <span className="text-xs text-dim">Discovery URL</span>
                <Input value={oidcDiscoveryUrl} onChange={(e) => setOidcDiscoveryUrl(e.target.value)} className="h-8 font-data text-xs" />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-dim">Client Secret Env Var Reference</span>
                <Input value={oidcSecretRef} onChange={(e) => setOidcSecretRef(e.target.value)} className="h-8 font-data text-xs" />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-dim">Redirect URI</span>
                <Input value={oidcRedirectUri} onChange={(e) => setOidcRedirectUri(e.target.value)} className="h-8 font-data text-xs" />
              </label>
              <label className="space-y-1 lg:col-span-2">
                <span className="text-xs text-dim">Scopes</span>
                <Input value={oidcScopes} onChange={(e) => setOidcScopes(e.target.value)} className="h-8 font-data text-xs" />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-dim">Allowed Groups</span>
                <Textarea rows={2} value={oidcAllowedGroups} onChange={(e) => setOidcAllowedGroups(e.target.value)} className="text-xs" />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-dim">Admin Groups</span>
                <Textarea rows={2} value={oidcAdminGroups} onChange={(e) => setOidcAdminGroups(e.target.value)} className="text-xs" />
              </label>
            </div>

            {/* Inline Provider Health Evidence */}
            {(healthAuthQ.data?.data?.auth.providers ?? []).length > 0 && (
              <div className="neo-well p-3 space-y-1.5">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-info">
                  Latest Provider Test Evidence
                </div>
                {(healthAuthQ.data?.data?.auth.providers ?? []).map((p) => (
                  <div key={p.provider_type} className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-bright">{p.display_name} ({p.provider_type})</span>
                    <span className="font-data text-[11px] text-dim">
                      {p.last_test
                        ? `${p.last_test.status.toUpperCase()} · ${fmtDateTime(p.last_test.tested_at)}${p.last_test.response_ms ? ` · ${p.last_test.response_ms}ms` : ''}`
                        : 'No probe recorded'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 rounded-md border border-emerald/25 bg-emerald/5 px-3 py-2 text-xs text-emerald">
              <ShieldCheck size={14} />
              <span>Protected Auth System: Local break-glass (<code className="font-data">admin@acumenus.net</code>) and <code className="font-data">must_change_password</code> remain enforced.</span>
            </div>
          </div>
        </div>
      )}

      {/* Invite User Modal */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Invite User</DialogTitle></DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              inviteMut.mutate();
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs text-dim">First Name *</span>
                <Input value={invFirst} onChange={(e) => setInvFirst(e.target.value)} required />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-dim">Last Name</span>
                <Input value={invLast} onChange={(e) => setInvLast(e.target.value)} />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs text-dim">Email *</span>
              <Input type="email" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} required />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-dim">Role</span>
              <Select value={invRole} onValueChange={setInvRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="provider">Provider</SelectItem>
                  <SelectItem value="analyst">Analyst</SelectItem>
                  <SelectItem value="care_coordinator">Care Coordinator</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                  {isSuperAdmin && <SelectItem value="super_admin">Super Admin</SelectItem>}
                </SelectContent>
              </Select>
            </label>
            {(invRole === 'provider' || invRole === 'care_coordinator' || invProviderId !== 'none') && (
              <label className="block space-y-1">
                <span className="text-xs text-dim">Bound Provider (Panel Identity)</span>
                <Select value={invProviderId} onValueChange={setInvProviderId}>
                  <SelectTrigger aria-label="Bound Provider">
                    <SelectValue placeholder="None (org/population scope)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None (org / population scope)</SelectItem>
                    {providerOptions.map((p) => (
                      <SelectItem key={p.provider_id} value={String(p.provider_id)}>
                        {formatProviderLabel(p)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setInviteOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={inviteMut.isPending}>
                {inviteMut.isPending ? 'Inviting...' : 'Send Invite'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Invite Activation URL Modal */}
      <Dialog open={Boolean(inviteDelivery)} onOpenChange={(o) => { if (!o) setInviteDelivery(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Activation Link Ready</DialogTitle></DialogHeader>
          {inviteDelivery && (
            <div className="space-y-3 text-xs">
              <p className="text-dim">
                Share this one-time activation URL with <strong className="text-bright">{inviteDelivery.user.email}</strong> (expires {fmtDateTime(inviteDelivery.invite.expires_at)}).
              </p>
              <div className="flex gap-2">
                <Input readOnly value={inviteDelivery.invite.activation_url} className="font-data text-[11px]" />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    void navigator.clipboard.writeText(inviteDelivery.invite.activation_url);
                    toast.success('Activation URL copied');
                  }}
                >
                  <ClipboardCopy size={13} />
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit / Reactivate User Modal (Wires PATCH /admin/users/:id) */}
      <Dialog open={Boolean(editingUser)} onOpenChange={(o) => { if (!o) setEditingUser(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Edit User Account</DialogTitle></DialogHeader>
          {editingUser && (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                editUserMut.mutate();
              }}
            >
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs text-dim">First Name</span>
                  <Input value={editFirst} onChange={(e) => setEditFirst(e.target.value)} required />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-dim">Last Name</span>
                  <Input value={editLast} onChange={(e) => setEditLast(e.target.value)} />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs text-dim">Role</span>
                <Select value={editRole} onValueChange={setEditRole}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="provider">Provider</SelectItem>
                    <SelectItem value="analyst">Analyst</SelectItem>
                    <SelectItem value="care_coordinator">Care Coordinator</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                    {isSuperAdmin && <SelectItem value="super_admin">Super Admin</SelectItem>}
                  </SelectContent>
                </Select>
              </label>
              {(editRole === 'provider' || editRole === 'care_coordinator' || editProviderId !== 'none') && (
                <label className="block space-y-1">
                  <span className="text-xs text-dim">Bound Provider (Panel Identity)</span>
                  <Select value={editProviderId} onValueChange={setEditProviderId}>
                    <SelectTrigger aria-label="Bound Provider">
                      <SelectValue placeholder="None (org/population scope)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None (org / population scope)</SelectItem>
                      {providerOptions.map((p) => (
                        <SelectItem key={p.provider_id} value={String(p.provider_id)}>
                          {formatProviderLabel(p)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
              )}
              <div className="flex items-center justify-between neo-well px-3 py-2 text-xs">
                <span className="text-bright">Account Active</span>
                <Switch checked={editActive} onCheckedChange={setEditActive} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setEditingUser(null)}>Cancel</Button>
                <Button type="submit" size="sm" disabled={editUserMut.isPending}>
                  {editUserMut.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Active Sessions Inspector Drawer */}
      <InspectorDrawer
        open={Boolean(sessionsUser)}
        onClose={() => setSessionsUser(null)}
        eyebrow="User Session Security"
        title={sessionsUser ? `${sessionsUser.first_name} ${sessionsUser.last_name ?? ''}`.trim() : ''}
        subtitle={sessionsUser?.email}
      >
        {sessionsUser && (
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs text-dim">
                {(sessionsQ.data?.data?.sessions ?? []).filter((s) => s.is_active).length} active refresh session(s)
              </span>
              <Button
                size="sm"
                variant="destructive"
                className="gap-1.5"
                onClick={() => setGuardTarget({ kind: 'revoke-sessions', user: sessionsUser })}
              >
                <LogOut size={12} />
                <span>Revoke All Sessions</span>
              </Button>
            </div>
            <div className="space-y-2">
              {(sessionsQ.data?.data?.sessions ?? []).map((s) => (
                <div key={s.id} className="neo-well p-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-data text-bright">{s.ip_address ?? 'IP unavailable'}</span>
                    <span className={`sig-chip text-[9px] ${s.is_active ? 'optimal' : 'nominal'}`}>
                      {s.is_active ? 'Active' : 'Expired/Revoked'}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-dim truncate">{s.user_agent ?? 'Unknown client'}</div>
                  <div className="font-data text-[10px] text-ghost">
                    Issued {fmtDateTime(s.created_at)} · Last used {fmtDateTime(s.last_used_at)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </InspectorDrawer>

      {/* Tier-1 / Tier-2 Safety Guard */}
      <AdminActionGuard
        open={Boolean(guardTarget)}
        onOpenChange={(o) => { if (!o) setGuardTarget(null); }}
        tier={guardTarget?.kind === 'revoke-sessions' ? 1 : 2}
        confirmPhrase={
          guardTarget?.kind === 'deactivate'
            ? `DEACTIVATE-${guardTarget.user.email}`
            : guardTarget?.kind === 'save-auth'
              ? 'UPDATE-OIDC-CONFIG'
              : undefined
        }
        title={
          guardTarget?.kind === 'deactivate'
            ? `Deactivate Account: ${guardTarget.user.email}`
            : guardTarget?.kind === 'revoke-sessions'
              ? `Revoke Active Sessions for ${guardTarget.user.email}`
              : 'Save Authentik OIDC Federation Configuration'
        }
        description={
          guardTarget?.kind === 'deactivate'
            ? 'Prevents future sign-ins for this user account. The last active super-admin cannot be deactivated.'
            : guardTarget?.kind === 'revoke-sessions'
              ? 'Immediately revokes all active refresh tokens for this account, forcing re-authentication.'
              : 'Updates enterprise OIDC SSO discovery and group-to-role mapping for all federated users.'
        }
        confirmLabel={
          guardTarget?.kind === 'deactivate'
            ? 'Deactivate User'
            : guardTarget?.kind === 'revoke-sessions'
              ? 'Revoke Sessions'
              : 'Save OIDC Settings'
        }
        pending={deactivateMut.isPending || revokeSessionsMut.isPending || saveOidcMut.isPending}
        onConfirm={() => {
          if (!guardTarget) return;
          if (guardTarget.kind === 'deactivate') deactivateMut.mutate(guardTarget.user.id);
          else if (guardTarget.kind === 'revoke-sessions') revokeSessionsMut.mutate(guardTarget.user.id);
          else saveOidcMut.mutate();
        }}
      />
    </div>
  );
}
