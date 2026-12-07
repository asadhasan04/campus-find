'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  FileWarning,
  Lock,
  Megaphone,
  ShieldCheck,
  Tags,
  Users,
} from 'lucide-react';
import type {
  ItemStatus,
  ItemType,
  MisconductCategory,
  MisconductStatus,
  RoleName,
} from '@campus-find/types';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { DataTable, EmptyState, ErrorState, StatCard } from '@/components/ui/DataStates';
import { Input, Select } from '@/components/ui/Input';
import { Badge, ItemStatusBadge, ItemTypeBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { ApiClientError, apiRequest } from '@/lib/api';

type AdminTab =
  | 'overview'
  | 'users'
  | 'moderation'
  | 'analytics'
  | 'taxonomy'
  | 'security';

interface DashboardMetrics {
  totalUsers: number;
  totalLostReports: number;
  totalFoundReports: number;
  itemsInCustody: number;
  pendingClaims: number;
  returnedItems: number;
  openMisconduct: number;
  disputedReports: number;
}

interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  department: string;
  role: RoleName;
  emailVerified: boolean;
  mfaEnabled: boolean;
  isRestricted: boolean;
}

interface AdminItemRow {
  id: string;
  reportCode: string;
  type: ItemType;
  title: string;
  status: ItemStatus;
  categoryName: string;
  locationName: string;
  reporterName: string;
}

interface MisconductRow {
  id: string;
  reportCode: string;
  category: MisconductCategory;
  description: string;
  status: MisconductStatus;
  reporter: { fullName: string; email: string };
  accusedUser: { id: string; fullName: string; isRestricted: boolean } | null;
}

interface AnalyticsPayload {
  byMonth: Array<{ month: string; lost: number; found: number; returned: number }>;
  topCategories: Array<{ name: string; count: number }>;
  topLocations: Array<{ name: string; count: number }>;
  averageRecoveryHours: number;
  totalRecovered: number;
  pendingClaims: number;
}

interface AuditRow {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  actorRole: string | null;
  status: string;
  entryHashPrefix: string | null;
  createdAt: string;
  actor: { fullName: string; email: string } | null;
}

interface SecurityOverview {
  lockedAccounts: number;
  restrictedAccounts: number;
  activeSessions: number;
  failedLogins24h: number;
  tokenReuseAlerts24h: number;
  privilegedAccountsWithoutMfa: number;
}

export default function AdminPortalPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [items, setItems] = useState<AdminItemRow[]>([]);
  const [misconduct, setMisconduct] = useState<MisconductRow[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [security, setSecurity] = useState<SecurityOverview | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');

  // Taxonomy & Announcement form state
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catHighValue, setCatHighValue] = useState(false);
  const [locName, setLocName] = useState('');
  const [locSlug, setLocSlug] = useState('');
  const [locZone, setLocZone] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const loadOverview = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const dash = await apiRequest<DashboardMetrics>('/admin/dashboard');
      setMetrics(dash);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'You do not have administrative permissions or MFA verification is required.'
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
      return;
    }
    if (user) void loadOverview();
  }, [authLoading, user, router, loadOverview]);

  useEffect(() => {
    if (!user || error) return;

    if (tab === 'users') {
      void apiRequest<AdminUserRow[]>(
        `/admin/users${userSearch ? `?q=${encodeURIComponent(userSearch)}` : ''}`
      )
        .then(setUsers)
        .catch(() => setUsers([]));
    } else if (tab === 'moderation') {
      void Promise.all([
        apiRequest<AdminItemRow[]>('/admin/items').catch(() => []),
        apiRequest<MisconductRow[]>('/misconduct').catch(() => []),
      ]).then(([it, msc]) => {
        setItems(it);
        setMisconduct(msc);
      });
    } else if (tab === 'analytics') {
      void apiRequest<AnalyticsPayload>('/admin/analytics')
        .then(setAnalytics)
        .catch(() => setAnalytics(null));
    } else if (tab === 'security') {
      void Promise.all([
        apiRequest<AuditRow[]>('/admin/audit-logs').catch(() => []),
        apiRequest<SecurityOverview>('/admin/security').catch(() => null),
      ]).then(([logs, sec]) => {
        setAuditLogs(logs);
        setSecurity(sec);
      });
    }
  }, [tab, user, error, userSearch]);

  async function handleRoleChange(userId: string, role: RoleName) {
    try {
      await apiRequest(`/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
      showToast(`Role updated to ${role}`, 'success');
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Role update failed', 'error');
    }
  }

  async function handleToggleRestriction(target: AdminUserRow) {
    try {
      await apiRequest(`/admin/users/${target.id}/restriction`, {
        method: 'PATCH',
        body: JSON.stringify({
          isRestricted: !target.isRestricted,
          reason: target.isRestricted
            ? 'Restriction lifted by administrator'
            : 'Account restricted pending moderator review',
        }),
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === target.id ? { ...u, isRestricted: !target.isRestricted } : u
        )
      );
      showToast(
        target.isRestricted ? 'Restriction lifted' : 'Account restricted',
        'info'
      );
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Action failed', 'error');
    }
  }

  async function handleReviewMisconduct(
    id: string,
    status: 'INVESTIGATING' | 'ESCALATED' | 'RESOLVED' | 'DISMISSED',
    restrictAccusedUser = false
  ) {
    try {
      await apiRequest(`/misconduct/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          moderatorNotes: `Reviewed in Moderation Portal (${status})`,
          resolution:
            status === 'RESOLVED' ? 'Resolved under campus conduct policy' : undefined,
          restrictAccusedUser,
        }),
      });
      showToast(`Misconduct report marked ${status}`, 'success');
      const updated = await apiRequest<MisconductRow[]>('/misconduct').catch(() => []);
      setMisconduct(updated);
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Update failed', 'error');
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/admin/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: catName,
          slug: catSlug,
          isHighValue: catHighValue,
        }),
      });
      showToast('Category added', 'success');
      setCatName('');
      setCatSlug('');
      setCatHighValue(false);
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Failed to create category', 'error');
    }
  }

  async function handleCreateLocation(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/admin/locations', {
        method: 'POST',
        body: JSON.stringify({
          name: locName,
          slug: locSlug,
          zone: locZone || null,
        }),
      });
      showToast('Campus location added', 'success');
      setLocName('');
      setLocSlug('');
      setLocZone('');
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Failed to create location', 'error');
    }
  }

  async function handleAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ recipientCount: number }>('/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({ title: annTitle, body: annBody }),
      });
      showToast(`Announcement sent to ${res.recipientCount} verified users`, 'success');
      setAnnTitle('');
      setAnnBody('');
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Failed to send announcement', 'error');
    }
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <ShieldCheck className="h-4 w-4" /> },
    { id: 'users', label: 'Users & Roles', icon: <Users className="h-4 w-4" /> },
    { id: 'moderation', label: 'Moderation', icon: <FileWarning className="h-4 w-4" /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'taxonomy', label: 'Categories & Notices', icon: <Tags className="h-4 w-4" /> },
    { id: 'security', label: 'Audit & Security', icon: <Activity className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
          <div>
            <h1 className="text-xl font-semibold text-[#1F2937]">
              CAMPUS FIND Administration &amp; Governance
            </h1>
            <p className="text-xs text-[#6B7280]">
              Role-scoped operations, moderation, non-PII analytics, immutable audit logs, and security monitoring.
            </p>
          </div>
          <Link href="/staff/custody">
            <Button variant="outline" size="sm">
              Open Custody Desk
            </Button>
          </Link>
        </div>

        {user?.role === 'SUPER_ADMIN' && !user.mfaEnabled ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-sm text-[#92400E]">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0" />
              <span>
                Super Admin endpoints require TOTP MFA verification. Enroll MFA in your profile before managing roles or settings.
              </span>
            </div>
            <Link href="/profile">
              <Button variant="outline" size="sm">
                Configure MFA
              </Button>
            </Link>
          </div>
        ) : null}

        {/* Clean Horizontal Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-3">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium cursor-pointer ${
                tab === t.id
                  ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#2563EB]'
                  : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#1F2937]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="h-56 animate-pulse rounded-lg bg-[#F3F4F6]" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadOverview()} />
        ) : (
          <>
            {/* OVERVIEW */}
            {tab === 'overview' && metrics ? (
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Total Registered Users" value={metrics.totalUsers} />
                <StatCard label="Total Lost Reports" value={metrics.totalLostReports} />
                <StatCard label="Total Found Reports" value={metrics.totalFoundReports} />
                <StatCard label="Items in College Custody" value={metrics.itemsInCustody} />
                <StatCard label="Pending Claims" value={metrics.pendingClaims} />
                <StatCard label="Items Returned" value={metrics.returnedItems} />
                <StatCard label="Open Misconduct Cases" value={metrics.openMisconduct} />
                <StatCard label="Disputed Reports" value={metrics.disputedReports} />
              </section>
            ) : null}

            {/* USERS */}
            {tab === 'users' ? (
              <section className="space-y-4">
                <div className="max-w-sm">
                  <Input
                    label="Search college accounts"
                    placeholder="Name, email, or department"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  />
                </div>
                {users.length === 0 ? (
                  <EmptyState title="No users found" description="Adjust your search query." />
                ) : (
                  <DataTable
                    headers={['User', 'Department', 'Role', 'Security', 'Actions']}
                    rows={users.map((u) => [
                      <div key="u">
                        <p className="font-medium">{u.fullName}</p>
                        <p className="text-xs text-[#6B7280]">{u.email}</p>
                      </div>,
                      u.department,
                      user?.role === 'SUPER_ADMIN' ? (
                        <select
                          key="role"
                          aria-label={`Role for ${u.fullName}`}
                          value={u.role}
                          onChange={(e) =>
                            void handleRoleChange(u.id, e.target.value as RoleName)
                          }
                          className="h-8 rounded border border-[#E5E7EB] bg-white px-2 text-xs"
                        >
                          <option value="STUDENT">STUDENT</option>
                          <option value="FACULTY">FACULTY</option>
                          <option value="STAFF">STAFF</option>
                          <option value="MODERATOR">MODERATOR</option>
                          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                        </select>
                      ) : (
                        <Badge key="roleBadge" label={u.role} tone="primary" />
                      ),
                      <div key="sec" className="flex flex-wrap gap-1">
                        <Badge
                          label={u.emailVerified ? 'Verified' : 'Unverified'}
                          tone={u.emailVerified ? 'success' : 'warning'}
                        />
                        {u.mfaEnabled ? <Badge label="MFA" tone="primary" /> : null}
                        {u.isRestricted ? <Badge label="Restricted" tone="error" /> : null}
                      </div>,
                      <Button
                        key="act"
                        size="sm"
                        variant={u.isRestricted ? 'outline' : 'danger'}
                        onClick={() => void handleToggleRestriction(u)}
                      >
                        {u.isRestricted ? 'Lift Restriction' : 'Restrict'}
                      </Button>,
                    ])}
                  />
                )}
              </section>
            ) : null}

            {/* MODERATION */}
            {tab === 'moderation' ? (
              <div className="space-y-8">
                <section className="space-y-3">
                  <h2 className="text-base font-semibold text-[#1F2937]">
                    Misconduct &amp; Anti-Theft Queue
                  </h2>
                  {misconduct.length === 0 ? (
                    <EmptyState
                      title="No misconduct reports"
                      description="Complaints filed by students or staff will appear here."
                    />
                  ) : (
                    <DataTable
                      headers={['Case', 'Reporter', 'Details', 'Status', 'Moderator Actions']}
                      rows={misconduct.map((m) => [
                        <div key="case">
                          <p className="font-mono text-xs font-semibold">{m.reportCode}</p>
                          <p className="text-xs text-[#6B7280]">{m.category}</p>
                        </div>,
                        <div key="rep">
                          <p>{m.reporter.fullName}</p>
                          <p className="text-xs text-[#6B7280]">{m.reporter.email}</p>
                        </div>,
                        <p key="desc" className="max-w-xs text-xs text-[#4B5563]">
                          {m.description}
                        </p>,
                        <Badge
                          key="st"
                          label={m.status}
                          tone={
                            m.status === 'RESOLVED'
                              ? 'success'
                              : m.status === 'ESCALATED'
                                ? 'error'
                                : 'warning'
                          }
                        />,
                        <div key="acts" className="flex flex-wrap gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleReviewMisconduct(m.id, 'INVESTIGATING')}
                          >
                            Investigate
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => void handleReviewMisconduct(m.id, 'RESOLVED', false)}
                          >
                            Resolve
                          </Button>
                          {m.accusedUser ? (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => void handleReviewMisconduct(m.id, 'RESOLVED', true)}
                            >
                              Resolve &amp; Restrict
                            </Button>
                          ) : null}
                        </div>,
                      ])}
                    />
                  )}
                </section>

                <section className="space-y-3">
                  <h2 className="text-base font-semibold text-[#1F2937]">Reported Items</h2>
                  {items.length === 0 ? (
                    <EmptyState title="No items" description="No reports recorded yet." />
                  ) : (
                    <DataTable
                      headers={['Code', 'Type', 'Title', 'Location', 'Status']}
                      rows={items.map((it) => [
                        <Link
                          key="code"
                          href={`/items/${it.id}`}
                          className="font-mono text-xs font-semibold text-[#2563EB] hover:underline"
                        >
                          {it.reportCode}
                        </Link>,
                        <ItemTypeBadge key="t" type={it.type} />,
                        it.title,
                        it.locationName,
                        <ItemStatusBadge key="st" status={it.status} />,
                      ])}
                    />
                  )}
                </section>
              </div>
            ) : null}

            {/* ANALYTICS */}
            {tab === 'analytics' && analytics ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <StatCard
                    label="Average Recovery Time"
                    value={`${analytics.averageRecoveryHours} hrs`}
                    hint="Mean time from report to handover"
                  />
                  <StatCard label="Total Recovered Items" value={analytics.totalRecovered} />
                  <StatCard label="Pending Claims" value={analytics.pendingClaims} />
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
                    <h3 className="mb-3 text-sm font-semibold text-[#1F2937]">
                      Top Lost Item Categories
                    </h3>
                    {analytics.topCategories.length === 0 ? (
                      <p className="text-xs text-[#6B7280]">No data yet.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {analytics.topCategories.map((c) => {
                          const max = analytics.topCategories[0]?.count || 1;
                          return (
                            <div key={c.name} className="space-y-1 text-xs">
                              <div className="flex justify-between">
                                <span>{c.name}</span>
                                <span className="font-semibold">{c.count}</span>
                              </div>
                              <div className="h-2 w-full rounded bg-[#F3F4F6]">
                                <div
                                  className="h-2 rounded bg-[#2563EB]"
                                  style={{ width: `${Math.round((c.count / max) * 100)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
                    <h3 className="mb-3 text-sm font-semibold text-[#1F2937]">
                      Campus Hotspots by Location
                    </h3>
                    {analytics.topLocations.length === 0 ? (
                      <p className="text-xs text-[#6B7280]">No data yet.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {analytics.topLocations.map((l) => {
                          const max = analytics.topLocations[0]?.count || 1;
                          return (
                            <div key={l.name} className="space-y-1 text-xs">
                              <div className="flex justify-between">
                                <span>{l.name}</span>
                                <span className="font-semibold">{l.count}</span>
                              </div>
                              <div className="h-2 w-full rounded bg-[#F3F4F6]">
                                <div
                                  className="h-2 rounded bg-[#16A34A]"
                                  style={{ width: `${Math.round((l.count / max) * 100)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            {/* TAXONOMY & ANNOUNCEMENTS */}
            {tab === 'taxonomy' ? (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <form
                  onSubmit={handleCreateCategory}
                  className="space-y-3 rounded-lg border border-[#E5E7EB] bg-white p-5"
                >
                  <h2 className="text-sm font-semibold text-[#1F2937]">Add Category</h2>
                  <Input
                    label="Category name"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                  />
                  <Input
                    label="Slug"
                    required
                    placeholder="scientific-calculators"
                    value={catSlug}
                    onChange={(e) => setCatSlug(e.target.value)}
                  />
                  <label className="flex items-center gap-2 text-xs text-[#1F2937] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={catHighValue}
                      onChange={(e) => setCatHighValue(e.target.checked)}
                      className="h-4 w-4 accent-[#2563EB]"
                    />
                    <span>High-value (requires two-person handover)</span>
                  </label>
                  <Button type="submit" size="sm">
                    Create Category
                  </Button>
                </form>

                <form
                  onSubmit={handleCreateLocation}
                  className="space-y-3 rounded-lg border border-[#E5E7EB] bg-white p-5"
                >
                  <h2 className="text-sm font-semibold text-[#1F2937]">Add Campus Location</h2>
                  <Input
                    label="Location name"
                    required
                    value={locName}
                    onChange={(e) => setLocName(e.target.value)}
                  />
                  <Input
                    label="Slug"
                    required
                    placeholder="innovation-hub"
                    value={locSlug}
                    onChange={(e) => setLocSlug(e.target.value)}
                  />
                  <Input
                    label="Campus zone"
                    value={locZone}
                    onChange={(e) => setLocZone(e.target.value)}
                  />
                  <Button type="submit" size="sm">
                    Create Location
                  </Button>
                </form>

                <form
                  onSubmit={handleAnnouncement}
                  className="space-y-3 rounded-lg border border-[#E5E7EB] bg-white p-5"
                >
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[#1F2937]">
                    <Megaphone className="h-4 w-4 text-[#2563EB]" />
                    Broadcast Announcement
                  </div>
                  <Input
                    label="Title"
                    required
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                  />
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-[#1F2937]">Message</label>
                    <textarea
                      rows={3}
                      required
                      value={annBody}
                      onChange={(e) => setAnnBody(e.target.value)}
                      className="w-full rounded-md border border-[#E5E7EB] p-2.5 text-sm"
                    />
                  </div>
                  <Button type="submit" size="sm">
                    Send Announcement
                  </Button>
                </form>
              </div>
            ) : null}

            {/* AUDIT & SECURITY */}
            {tab === 'security' ? (
              <div className="space-y-6">
                {security ? (
                  <section className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                    <StatCard label="Locked Accounts" value={security.lockedAccounts} />
                    <StatCard label="Restricted Users" value={security.restrictedAccounts} />
                    <StatCard label="Active Sessions" value={security.activeSessions} />
                    <StatCard label="Failed Logins (24h)" value={security.failedLogins24h} />
                    <StatCard label="Token Reuse Alerts" value={security.tokenReuseAlerts24h} />
                    <StatCard
                      label="Privileged No-MFA"
                      value={security.privilegedAccountsWithoutMfa}
                    />
                  </section>
                ) : null}

                <section className="space-y-3">
                  <h2 className="text-base font-semibold text-[#1F2937]">
                    Immutable Audit Logs (Hash-Chained)
                  </h2>
                  {auditLogs.length === 0 ? (
                    <EmptyState
                      title="No audit events"
                      description="Sensitive actions will appear here once recorded."
                    />
                  ) : (
                    <DataTable
                      headers={['Action', 'Entity', 'Actor', 'Hash Prefix', 'Timestamp']}
                      rows={auditLogs.map((l) => [
                        <span key="a" className="font-mono text-xs font-semibold">
                          {l.action}
                        </span>,
                        `${l.entity}${l.entityId ? ` (${l.entityId.slice(0, 8)})` : ''}`,
                        l.actor ? `${l.actor.fullName} (${l.actorRole || ''})` : 'SYSTEM',
                        <span key="h" className="font-mono text-xs text-[#6B7280]">
                          {l.entryHashPrefix || '—'}
                        </span>,
                        new Date(l.createdAt).toLocaleString('en-IN'),
                      ])}
                    />
                  )}
                </section>
              </div>
            ) : null}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
