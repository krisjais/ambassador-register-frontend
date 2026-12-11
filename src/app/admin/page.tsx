'use client';

import {
  AlertCircle,
  ArrowDownUp,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Inbox,
  LogOut,
  Menu,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import {
  ApiError,
  apiRequest,
  downloadProtectedFile,
  setStoredAdminToken,
} from '@/lib/api';
import {
  AdminUser,
  ApplicationRecord,
  ApplicationStatus,
  AuditLogEntry,
  DashboardStats,
  PublicEventConfig,
  ReferralStatItem,
  YEAR_OF_STUDY_OPTIONS,
} from '@/lib/types';

type AdminTab = 'applications' | 'qr' | 'referrals' | 'settings' | 'audit';

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function StatusBadge({ status }: { status: ApplicationStatus }) {
  const styles =
    status === 'Approved'
      ? 'bg-[var(--positive-soft)] text-[var(--positive)]'
      : status === 'Rejected'
        ? 'bg-[var(--negative-soft)] text-[var(--negative)]'
        : 'bg-[var(--warning-soft)] text-[var(--warning)]';

  const dot =
    status === 'Approved'
      ? 'bg-[var(--positive)]'
      : status === 'Rejected'
        ? 'bg-[var(--negative)]'
        : 'bg-[var(--warning)]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[12px] font-medium ${styles}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {status}
    </span>
  );
}

export default function AdminDashboardPage() {
  const router = useRouter();

  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('applications');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  });

  // Table Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [tableLoading, setTableLoading] = useState(false);

  // Selected application drawer
  const [selectedApp, setSelectedApp] = useState<ApplicationRecord | null>(null);
  const [selectedReferralCount, setSelectedReferralCount] = useState(0);
  const [reviewNote, setReviewNote] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // QR Studio
  const [qrCampaign, setQrCampaign] = useState('campus_poster_2026');
  const [qrMedium, setQrMedium] = useState('poster');
  const [qrPreview, setQrPreview] = useState<{
    targetUrl: string;
    svg: string;
    pngDataUrl: string;
  } | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Referrals tab
  const [referrals, setReferrals] = useState<ReferralStatItem[]>([]);
  const [referralsLoading, setReferralsLoading] = useState(false);
  const [copiedReferralCode, setCopiedReferralCode] = useState<string | null>(null);

  // Settings tab
  const [config, setConfig] = useState<PublicEventConfig | null>(null);
  const [deadlineInput, setDeadlineInput] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  // Audit logs tab
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const handleUnauthorized = useCallback(() => {
    setStoredAdminToken(null);
    router.push('/admin/login');
  }, [router]);

  const fetchStats = useCallback(async () => {
    try {
      const data = await apiRequest<DashboardStats>('/admin/stats', {}, true);
      setStats(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
      }
    }
  }, [handleUnauthorized]);

  const fetchApplications = useCallback(
    async (page = 1) => {
      setTableLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: '15',
          sortBy,
          sortOrder,
        });
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (statusFilter) params.set('status', statusFilter);
        if (yearFilter) params.set('yearOfStudy', yearFilter);
        if (sourceFilter) params.set('source', sourceFilter);

        const data = await apiRequest<{
          items: ApplicationRecord[];
          pagination: {
            page: number;
            limit: number;
            total: number;
            totalPages: number;
          };
        }>(`/admin/applications?${params.toString()}`, {}, true);

        setApplications(data.items);
        setPagination(data.pagination);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleUnauthorized();
        }
      } finally {
        setTableLoading(false);
      }
    },
    [
      handleUnauthorized,
      searchQuery,
      sortBy,
      sortOrder,
      sourceFilter,
      statusFilter,
      yearFilter,
    ]
  );

  const fetchQrPreview = useCallback(
    async (campaign: string, medium: string) => {
      setQrLoading(true);
      try {
        const params = new URLSearchParams({ campaign, medium });
        const data = await apiRequest<{
          targetUrl: string;
          svg: string;
          pngDataUrl: string;
        }>(`/admin/qr/preview?${params.toString()}`, {}, true);
        setQrPreview(data);
      } catch {
        // ignore transient preview error
      } finally {
        setQrLoading(false);
      }
    },
    []
  );

  const fetchReferrals = useCallback(async () => {
    setReferralsLoading(true);
    try {
      const data = await apiRequest<ReferralStatItem[]>('/admin/referrals', {}, true);
      setReferrals(data);
    } finally {
      setReferralsLoading(false);
    }
  }, []);

  const fetchConfig = useCallback(async () => {
    const data = await apiRequest<PublicEventConfig>('/admin/config', {}, true);
    setConfig(data);
    setDeadlineInput(toDatetimeLocalValue(data.registrationDeadline));
    setQrCampaign(data.defaultQrCampaign || 'campus_poster_2026');
  }, []);

  const fetchAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    try {
      const data = await apiRequest<{ items: AuditLogEntry[] }>(
        '/admin/audit-logs?limit=40',
        {},
        true
      );
      setAuditLogs(data.items);
    } finally {
      setAuditLoading(false);
    }
  }, []);

  useEffect(() => {
    async function init() {
      try {
        const me = await apiRequest<{ admin: AdminUser }>('/auth/me', {}, true);
        setAdmin(me.admin);
        await Promise.all([fetchStats(), fetchApplications(1), fetchConfig()]);
      } catch {
        handleUnauthorized();
      } finally {
        setAuthChecking(false);
      }
    }
    init();
  }, [fetchApplications, fetchConfig, fetchStats, handleUnauthorized]);

  useEffect(() => {
    if (!admin) return;
    fetchApplications(1);
  }, [
    admin,
    searchQuery,
    statusFilter,
    yearFilter,
    sourceFilter,
    sortBy,
    sortOrder,
    fetchApplications,
  ]);

  useEffect(() => {
    if (!admin) return;
    if (activeTab === 'qr') {
      fetchQrPreview(qrCampaign, qrMedium);
    } else if (activeTab === 'referrals') {
      fetchReferrals();
    } else if (activeTab === 'audit' && admin.role === 'super_admin') {
      fetchAuditLogs();
    }
  }, [
    activeTab,
    admin,
    fetchAuditLogs,
    fetchQrPreview,
    fetchReferrals,
    qrCampaign,
    qrMedium,
  ]);

  async function openApplicationDrawer(app: ApplicationRecord) {
    setSelectedApp(app);
    setReviewNote(app.reviewNote || '');
    try {
      const detail = await apiRequest<{
        application: ApplicationRecord;
        verifiedReferralCount: number;
      }>(`/admin/applications/${app._id}`, {}, true);
      setSelectedApp(detail.application);
      setSelectedReferralCount(detail.verifiedReferralCount);
    } catch {
      // keep summary row
    }
  }

  async function handleDecision(decision: 'approve' | 'reject') {
    if (!selectedApp) return;
    setActionBusy(true);
    setFeedbackBanner(null);

    try {
      const res = await apiRequest<{
        application: ApplicationRecord;
        approvalEmailSent?: boolean;
      }>(
        `/admin/applications/${selectedApp._id}/${decision}`,
        {
          method: 'POST',
          body: JSON.stringify({ reviewNote: reviewNote.trim() || undefined }),
        },
        true
      );
      setSelectedApp(res.application);
      setFeedbackBanner({
        type: 'success',
        message:
          decision === 'approve'
            ? `Approved ${res.application.fullName} · Assigned ${res.application.ambassadorId}`
            : `Updated ${res.application.fullName} to Rejected`,
      });
      await Promise.all([fetchStats(), fetchApplications(pagination.page)]);
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Action failed',
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleExport(format: 'csv' | 'xlsx') {
    const params = new URLSearchParams({ format });
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (statusFilter) params.set('status', statusFilter);
    if (yearFilter) params.set('yearOfStudy', yearFilter);
    if (sourceFilter) params.set('source', sourceFilter);

    try {
      await downloadProtectedFile(
        `/admin/export?${params.toString()}`,
        `campus-ambassadors.${format}`
      );
      setFeedbackBanner({
        type: 'success',
        message: `Downloaded ${format.toUpperCase()} export`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Export failed',
      });
    }
  }

  async function handleDownloadQr(format: 'png' | 'svg') {
    const params = new URLSearchParams({
      format,
      campaign: qrCampaign,
      medium: qrMedium,
      ...(format === 'png' ? { width: '2048' } : {}),
    });
    try {
      await downloadProtectedFile(
        `/admin/qr/download?${params.toString()}`,
        `ambassador-qr-${qrCampaign}.${format}`
      );
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'QR download failed',
      });
    }
  }

  async function handleSaveConfig() {
    if (!config) return;
    setSavingConfig(true);
    setFeedbackBanner(null);

    try {
      const updated = await apiRequest<PublicEventConfig>(
        '/admin/config',
        {
          method: 'PUT',
          body: JSON.stringify({
            eventName: config.eventName,
            eventSubtitle: config.eventSubtitle,
            eventDates: config.eventDates,
            eventLocation: config.eventLocation,
            programIntroduction: config.programIntroduction,
            isRegistrationOpen: config.isRegistrationOpen,
            registrationDeadline: new Date(deadlineInput).toISOString(),
            closedMessage: config.closedMessage,
            defaultQrCampaign: config.defaultQrCampaign,
            benefits: config.benefits.map((b) => ({
              title: b.title,
              description: b.description,
            })),
            contact: config.contact,
          }),
        },
        true
      );
      setConfig(updated);
      setFeedbackBanner({
        type: 'success',
        message: 'Program configuration saved',
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save configuration',
      });
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleLogout() {
    await apiRequest('/auth/logout', { method: 'POST' }, true).catch(() => null);
    setStoredAdminToken(null);
    router.push('/admin/login');
  }

  function toggleSort(column: string) {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortOrder('asc');
    }
  }

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] text-[14px] text-[var(--text-secondary)]">
        Verifying administrator session...
      </div>
    );
  }

  if (!admin) {
    return null;
  }

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof ClipboardList;
    superAdminOnly?: boolean;
  }> = [
    { id: 'applications', label: 'Applications', icon: ClipboardList },
    { id: 'qr', label: 'QR studio', icon: QrCode },
    { id: 'referrals', label: 'Referrals', icon: Users },
    { id: 'settings', label: 'Program settings', icon: Settings },
    { id: 'audit', label: 'Audit logs', icon: Shield, superAdminOnly: true },
  ];

  const visibleNavItems = navItems.filter(
    (item) => !item.superAdminOnly || admin.role === 'super_admin'
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg-page)] text-[var(--text-primary)] lg:flex">
      {/* Sidebar */}
      <aside className="hidden w-[248px] shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-card)] lg:flex">
        <div className="flex h-16 items-center border-b border-[var(--border-hairline)] px-5">
          <BrandMark eventName={config?.eventName || 'Meridian Summit'} />
        </div>

        <nav className="flex-1 px-3 py-5" aria-label="Dashboard sections">
          <p className="px-3 pb-2 text-[12px] text-[var(--text-muted)]">
            Workspace
          </p>
          <div className="space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex h-9 w-full items-center gap-2.5 rounded-[8px] px-3 text-[14px] transition-colors duration-150 ${
                    isActive
                      ? 'bg-[var(--bg-raised)] font-medium text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                    }`}
                    strokeWidth={1.5}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-6 border-t border-[var(--border-hairline)] pt-5">
            <p className="px-3 pb-2 text-[12px] text-[var(--text-muted)]">
              Public links
            </p>
            <Link
              href="/"
              className="flex h-9 items-center gap-2.5 rounded-[8px] px-3 text-[14px] text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]"
            >
              <ExternalLink className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
              Landing page
            </Link>
            <Link
              href="/register"
              className="flex h-9 items-center gap-2.5 rounded-[8px] px-3 text-[14px] text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]"
            >
              <ExternalLink className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
              Registration form
            </Link>
          </div>
        </nav>

        <div className="border-t border-[var(--border-hairline)] p-4">
          <div className="text-[13px] font-medium text-[var(--text-primary)]">
            {admin.name}
          </div>
          <div className="mt-0.5 font-mono text-[12px] text-[var(--text-muted)]">
            {admin.role === 'super_admin' ? 'Super admin' : 'Reviewer'}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 inline-flex h-8 items-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-page)]/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] lg:hidden"
              aria-label="Toggle dashboard navigation"
            >
              {mobileNavOpen ? (
                <X className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <Menu className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>
            <h1 className="truncate text-[17px] font-medium text-[var(--text-primary)] sm:text-[18px]">
              {visibleNavItems.find((i) => i.id === activeTab)?.label}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {config && (
              <span className="hidden items-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-[12px] text-[var(--text-secondary)] sm:inline-flex">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    config.isRegistrationOpen ? 'bg-[var(--positive)]' : 'bg-[var(--negative)]'
                  }`}
                />
                {config.isRegistrationOpen ? 'Intake open' : 'Intake closed'}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                fetchStats();
                fetchApplications(pagination.page);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        {/* Mobile Nav Drawer */}
        {mobileNavOpen && (
          <div className="space-y-4 border-b border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-4 sm:px-6 lg:hidden">
            <div className="flex flex-wrap gap-2">
              {visibleNavItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`rounded-[8px] px-3 py-1.5 text-[13px] ${
                    activeTab === item.id
                      ? 'bg-[var(--accent)] text-[var(--bg-card)]'
                      : 'bg-[var(--bg-raised)] text-[var(--text-secondary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3">
              <div className="flex flex-wrap items-center gap-4 text-[13px] text-[var(--text-secondary)]">
                <Link
                  href="/"
                  onClick={() => setMobileNavOpen(false)}
                  className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)]"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                  Landing page
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileNavOpen(false)}
                  className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)]"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                  Registration form
                </Link>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] px-3 py-1.5 text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
                Sign out
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 p-4 sm:space-y-6 sm:p-6">
          {feedbackBanner && (
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-[10px] border px-4 py-3 text-[14px] ${
                feedbackBanner.type === 'success'
                  ? 'border-[var(--positive)]/30 bg-[var(--positive-soft)] text-[var(--positive)]'
                  : 'border-[var(--negative)]/30 bg-[var(--negative-soft)] text-[var(--negative)]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {feedbackBanner.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                )}
                <span>{feedbackBanner.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackBanner(null)}
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
          )}

          {/* 6 Summary Metric Cards */}
          <section
            aria-label="Program metrics"
            className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6"
          >
            {[
              {
                label: 'Total applications',
                value: stats?.totalApplications ?? 0,
              },
              {
                label: 'Pending review',
                value: stats?.pendingApplications ?? 0,
              },
              {
                label: 'Approved ambassadors',
                value: stats?.approvedApplications ?? 0,
              },
              {
                label: 'Rejected',
                value: stats?.rejectedApplications ?? 0,
              },
              {
                label: 'Participating colleges',
                value: stats?.participatingColleges ?? 0,
              },
              {
                label: 'QR registrations',
                value: stats?.qrRegistrations ?? 0,
                accent: true,
              },
            ].map((metric) => (
              <div
                key={metric.label}
                className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 sm:p-4"
              >
                <p className="text-[12px] text-[var(--text-muted)]">{metric.label}</p>
                <p
                  className={`mt-2 font-mono text-[24px] font-medium leading-none tabular-nums sm:text-[28px] ${
                    metric.accent ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                  }`}
                >
                  {metric.value}
                </p>
              </div>
            ))}
          </section>

          {/* TAB 1: APPLICATIONS */}
          {activeTab === 'applications' && (
            <section className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)]">
              {/* Filter Bar */}
              <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="grid flex-1 grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
                  <div className="relative w-full min-w-0 sm:min-w-[220px] sm:flex-1 sm:max-w-xs">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                      strokeWidth={1.5}
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search"
                      aria-label="Search applications"
                      className="h-9 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] pl-9 pr-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      aria-label="Filter by status"
                      className="h-9 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[13px] text-[var(--text-secondary)] focus:border-[var(--accent)] focus:outline-none sm:w-auto"
                    >
                      <option value="">All statuses</option>
                      <option value="Pending Review">Pending Review</option>
                      <option value="Approved">Approved</option>
                      <option value="Rejected">Rejected</option>
                    </select>

                    <select
                      value={yearFilter}
                      onChange={(e) => setYearFilter(e.target.value)}
                      aria-label="Filter by year of study"
                      className="h-9 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[13px] text-[var(--text-secondary)] focus:border-[var(--accent)] focus:outline-none sm:w-auto"
                    >
                      <option value="">All years</option>
                      {YEAR_OF_STUDY_OPTIONS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>

                    <select
                      value={sourceFilter}
                      onChange={(e) => setSourceFilter(e.target.value)}
                      aria-label="Filter by registration source"
                      className="h-9 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[13px] text-[var(--text-secondary)] focus:border-[var(--accent)] focus:outline-none sm:w-auto"
                    >
                      <option value="">All sources</option>
                      <option value="qr">QR scan</option>
                      <option value="referral">Referral</option>
                      <option value="direct">Direct</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExport('csv')}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] sm:flex-none"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('xlsx')}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] sm:flex-none"
                  >
                    <FileSpreadsheet
                      className="h-3.5 w-3.5 text-[var(--text-muted)]"
                      strokeWidth={1.5}
                    />
                    Excel
                  </button>
                </div>
              </div>

              {/* Mobile Card List */}
              <div className="divide-y divide-[var(--border-hairline)] md:hidden">
                {tableLoading ? (
                  <div className="px-4 py-10 text-center text-[14px] text-[var(--text-muted)]">
                    Loading applications...
                  </div>
                ) : applications.length === 0 ? (
                  <div className="px-4 py-10 text-center">
                    <div className="mx-auto flex max-w-xs flex-col items-center">
                      <Inbox className="h-6 w-6 text-[var(--text-muted)]" strokeWidth={1.5} />
                      <p className="mt-2 text-[14px] font-medium text-[var(--text-primary)]">
                        No matching applications
                      </p>
                      <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                        Adjust search filters or share the registration QR code to collect submissions.
                      </p>
                    </div>
                  </div>
                ) : (
                  applications.map((item) => (
                    <div
                      key={item._id}
                      onClick={() => openApplicationDrawer(item)}
                      className="cursor-pointer space-y-2.5 p-4 transition-colors duration-100 hover:bg-[var(--bg-raised)]/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[12px] text-[var(--text-secondary)]">
                          {item.applicationId}
                        </span>
                        <StatusBadge status={item.status} />
                      </div>
                      <div>
                        <p className="text-[15px] font-medium text-[var(--text-primary)]">
                          {item.fullName}
                        </p>
                        <p className="break-all text-[12px] text-[var(--text-muted)]">
                          {item.email}
                        </p>
                      </div>
                      <div className="text-[13px] text-[var(--text-secondary)]">
                        <p>{item.collegeName}</p>
                        <p className="text-[12px] text-[var(--text-muted)]">
                          {item.courseDegree} · {item.yearOfStudy}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[12px] text-[var(--text-muted)]">
                        <span className="font-mono">
                          {item.source === 'qr'
                            ? `qr${item.utmCampaign ? ` (${item.utmCampaign})` : ''}`
                            : item.referredByCode
                              ? `ref (${item.referredByCode})`
                              : 'direct'}
                        </span>
                        <span className="font-mono tabular-nums">{formatDate(item.createdAt)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-[14px]">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-page)]/60 text-[12px] text-[var(--text-muted)]">
                      <th className="px-4 py-3 font-medium">ID</th>
                      <th className="px-4 py-3 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('fullName')}
                          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                        >
                          Applicant
                          <ArrowDownUp className="h-3 w-3" strokeWidth={1.5} />
                        </button>
                      </th>
                      <th className="px-4 py-3 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('collegeName')}
                          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                        >
                          Institution & degree
                          <ArrowDownUp className="h-3 w-3" strokeWidth={1.5} />
                        </button>
                      </th>
                      <th className="px-4 py-3 font-medium">Source</th>
                      <th className="px-4 py-3 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('status')}
                          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                        >
                          Status
                          <ArrowDownUp className="h-3 w-3" strokeWidth={1.5} />
                        </button>
                      </th>
                      <th className="px-4 py-3 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('createdAt')}
                          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                        >
                          Submitted
                          <ArrowDownUp className="h-3 w-3" strokeWidth={1.5} />
                        </button>
                      </th>
                      <th className="px-4 py-3 text-right font-medium">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {tableLoading ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-[var(--text-muted)]">
                          Loading applications...
                        </td>
                      </tr>
                    ) : applications.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center">
                          <div className="mx-auto flex max-w-xs flex-col items-center">
                            <Inbox className="h-6 w-6 text-[var(--text-muted)]" strokeWidth={1.5} />
                            <p className="mt-2 text-[14px] font-medium text-[var(--text-primary)]">
                              No matching applications
                            </p>
                            <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                              Adjust search filters or share the registration QR code to collect submissions.
                            </p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      applications.map((item) => (
                        <tr
                          key={item._id}
                          onClick={() => openApplicationDrawer(item)}
                          className="cursor-pointer transition-colors duration-100 hover:bg-[var(--bg-raised)]/50"
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[var(--text-secondary)]">
                            {item.applicationId}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-[var(--text-primary)]">
                              {item.fullName}
                            </div>
                            <div className="text-[12px] text-[var(--text-muted)]">
                              {item.email}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-[var(--text-primary)]">{item.collegeName}</div>
                            <div className="text-[12px] text-[var(--text-muted)]">
                              {item.courseDegree} · {item.yearOfStudy}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[var(--text-secondary)]">
                            {item.source === 'qr'
                              ? `qr${item.utmCampaign ? ` (${item.utmCampaign})` : ''}`
                              : item.referredByCode
                                ? `ref (${item.referredByCode})`
                                : 'direct'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <StatusBadge status={item.status} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                            {formatDate(item.createdAt)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openApplicationDrawer(item);
                              }}
                              className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex flex-col gap-3 border-t border-[var(--border-hairline)] px-4 py-3 text-[13px] text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between">
                <span className="tabular-nums">
                  Showing page {pagination.page} of {pagination.totalPages} ({pagination.total}{' '}
                  total)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => fetchApplications(pagination.page - 1)}
                    className="flex-1 rounded-[6px] border border-[var(--border-hairline)] px-3 py-1.5 disabled:opacity-40 sm:flex-none sm:py-1"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => fetchApplications(pagination.page + 1)}
                    className="flex-1 rounded-[6px] border border-[var(--border-hairline)] px-3 py-1.5 disabled:opacity-40 sm:flex-none sm:py-1"
                  >
                    Next
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* TAB 2: QR STUDIO */}
          {activeTab === 'qr' && (
            <section className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 sm:p-6 lg:col-span-7">
                <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
                  Registration QR generator
                </h2>
                <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
                  Generate print-ready QR codes pointing to the production registration page with campaign attribution parameters.
                </p>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="qr-campaign"
                      className="block text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      Campaign tag
                    </label>
                    <input
                      id="qr-campaign"
                      type="text"
                      value={qrCampaign}
                      onChange={(e) => setQrCampaign(e.target.value)}
                      placeholder="campus_poster_2026"
                      className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 font-mono text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="qr-medium"
                      className="block text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      Print medium
                    </label>
                    <select
                      id="qr-medium"
                      value={qrMedium}
                      onChange={(e) => setQrMedium(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      <option value="poster">Campus poster</option>
                      <option value="banner">Standee / banner</option>
                      <option value="flyer">Handout flyer</option>
                      <option value="desk_card">Orientation desk card</option>
                    </select>
                  </div>
                </div>

                <div className="mt-5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] p-4">
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Production target URL
                  </p>
                  <p className="mt-1 break-all font-mono text-[13px] text-[var(--text-primary)]">
                    {qrPreview?.targetUrl || 'Generating URL...'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!qrPreview?.targetUrl) return;
                        await navigator.clipboard.writeText(qrPreview.targetUrl);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2000);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 text-[13px] font-medium text-[var(--text-primary)]"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[var(--positive)]" strokeWidth={1.5} />
                          Copied link
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Copy registration link
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleDownloadQr('png')}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] bg-[var(--accent)] px-4 text-[14px] font-medium text-[var(--bg-card)] hover:bg-[var(--accent-hover)] sm:w-auto"
                  >
                    <Download className="h-4 w-4" strokeWidth={1.5} />
                    Download PNG (2048px print)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadQr('svg')}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)] sm:w-auto"
                  >
                    <Download className="h-4 w-4" strokeWidth={1.5} />
                    Download SVG (vector)
                  </button>
                </div>

                <div className="mt-6 border-t border-[var(--border-hairline)] pt-4 text-[13px] leading-[1.6] text-[var(--text-secondary)]">
                  Print guidance: PNG exports at 2048 × 2048 px (300 DPI up to 6.8 in). Use SVG for large-format campus standees and outdoor banners. High error correction (Level H) keeps scanning reliable even with minor print wear.
                </div>
              </div>

              <div className="flex flex-col items-center justify-center rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-8 lg:col-span-5">
                <p className="font-mono text-[12px] text-[var(--text-muted)]">
                  Live preview · Error correction H
                </p>
                <div className="mt-4 flex h-52 w-52 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-white p-3 sm:h-64 sm:w-64 sm:p-4">
                  {qrLoading || !qrPreview?.svg ? (
                    <span className="text-[13px] text-[var(--text-muted)]">
                      Rendering QR...
                    </span>
                  ) : (
                    <div
                      className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
                      dangerouslySetInnerHTML={{ __html: qrPreview.svg }}
                    />
                  )}
                </div>
                <p className="mt-4 text-center text-[13px] text-[var(--text-secondary)]">
                  Scan with any mobile camera to open the unauthenticated registration form.
                </p>
              </div>
            </section>
          )}

          {/* TAB 3: REFERRALS */}
          {activeTab === 'referrals' && (
            <section className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)]">
              <div className="border-b border-[var(--border-hairline)] p-4 sm:p-5">
                <h2 className="text-[17px] font-medium text-[var(--text-primary)] sm:text-[18px]">
                  Verified ambassador referral statistics
                </h2>
                <p className="mt-1 text-[13px] text-[var(--text-secondary)] sm:text-[14px]">
                  Counts reflect deduplicated registrations attributed to approved Campus Ambassadors. Self-referrals and duplicate contact entries are excluded automatically.
                </p>
              </div>

              {/* Mobile Referrals Cards */}
              <div className="divide-y divide-[var(--border-hairline)] md:hidden">
                {referralsLoading ? (
                  <div className="px-4 py-10 text-center text-[14px] text-[var(--text-muted)]">
                    Loading referral statistics...
                  </div>
                ) : referrals.length === 0 ? (
                  <div className="px-4 py-10 text-center text-[14px] text-[var(--text-muted)]">
                    No approved ambassadors yet. Approve an application to generate Ambassador IDs and referral links.
                  </div>
                ) : (
                  referrals.map((row) => (
                    <div key={row._id} className="space-y-3 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[13px] font-medium text-[var(--text-primary)]">
                          {row.ambassadorId}
                        </span>
                        <span className="font-mono text-[13px] text-[var(--accent)]">
                          {row.referralCode}
                        </span>
                      </div>
                      <div>
                        <p className="font-medium text-[var(--text-primary)]">{row.fullName}</p>
                        <p className="break-all text-[12px] text-[var(--text-muted)]">{row.email}</p>
                        <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">{row.collegeName}</p>
                      </div>
                      <div className="grid grid-cols-3 gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-2.5 text-center">
                        <div>
                          <p className="text-[11px] text-[var(--text-muted)]">Total</p>
                          <p className="font-mono text-[14px] font-medium tabular-nums">{row.totalReferrals}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-[var(--text-muted)]">Pending</p>
                          <p className="font-mono text-[14px] text-[var(--text-secondary)] tabular-nums">{row.pendingReferrals}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-[var(--text-muted)]">Approved</p>
                          <p className="font-mono text-[14px] text-[var(--positive)] tabular-nums">{row.approvedReferrals}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(row.referralLink);
                          setCopiedReferralCode(row.referralCode);
                          setTimeout(() => setCopiedReferralCode(null), 1800);
                        }}
                        className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        {copiedReferralCode === row.referralCode ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[var(--positive)]" strokeWidth={1.5} />
                            Copied link
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Copy referral link
                          </>
                        )}
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-[14px]">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-page)]/60 text-[12px] text-[var(--text-muted)]">
                      <th className="px-4 py-3 font-medium">Ambassador ID</th>
                      <th className="px-4 py-3 font-medium">Ambassador</th>
                      <th className="px-4 py-3 font-medium">College</th>
                      <th className="px-4 py-3 font-medium">Referral code</th>
                      <th className="px-4 py-3 text-right font-medium">Verified total</th>
                      <th className="px-4 py-3 text-right font-medium">Pending</th>
                      <th className="px-4 py-3 text-right font-medium">Approved</th>
                      <th className="px-4 py-3 text-right font-medium">Link</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {referralsLoading ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-10 text-center text-[var(--text-muted)]">
                          Loading referral statistics...
                        </td>
                      </tr>
                    ) : referrals.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-10 text-center text-[var(--text-muted)]">
                          No approved ambassadors yet. Approve an application to generate Ambassador IDs and referral links.
                        </td>
                      </tr>
                    ) : (
                      referrals.map((row) => (
                        <tr key={row._id} className="hover:bg-[var(--bg-raised)]/40">
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[13px] font-medium text-[var(--text-primary)]">
                            {row.ambassadorId}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-[var(--text-primary)]">
                              {row.fullName}
                            </div>
                            <div className="text-[12px] text-[var(--text-muted)]">{row.email}</div>
                          </td>
                          <td className="px-4 py-3 text-[var(--text-secondary)]">
                            {row.collegeName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[13px] text-[var(--accent)]">
                            {row.referralCode}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-[15px] font-medium tabular-nums">
                            {row.totalReferrals}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-[13px] text-[var(--text-secondary)] tabular-nums">
                            {row.pendingReferrals}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-[13px] text-[var(--positive)] tabular-nums">
                            {row.approvedReferrals}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                await navigator.clipboard.writeText(row.referralLink);
                                setCopiedReferralCode(row.referralCode);
                                setTimeout(() => setCopiedReferralCode(null), 1800);
                              }}
                              className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-2.5 py-1 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            >
                              {copiedReferralCode === row.referralCode ? (
                                <>
                                  <Check className="h-3 w-3 text-[var(--positive)]" strokeWidth={1.5} />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" strokeWidth={1.5} />
                                  Copy link
                                </>
                              )}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 4: SETTINGS */}
          {activeTab === 'settings' && config && (
            <section className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 sm:p-6">
              <div className="flex flex-col gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-[17px] font-medium text-[var(--text-primary)] sm:text-[18px]">
                    Program & registration settings
                  </h2>
                  <p className="mt-1 text-[13px] text-[var(--text-secondary)] sm:text-[14px]">
                    Control registration intake status, deadlines, and configurable landing page copy.
                  </p>
                </div>
                {admin.role === 'super_admin' ? (
                  <button
                    type="button"
                    disabled={savingConfig}
                    onClick={handleSaveConfig}
                    className="inline-flex h-10 w-full items-center justify-center rounded-[8px] bg-[var(--accent)] px-5 text-[14px] font-medium text-[var(--bg-card)] hover:bg-[var(--accent-hover)] disabled:opacity-60 sm:w-auto"
                  >
                    {savingConfig ? 'Saving...' : 'Save configuration'}
                  </button>
                ) : (
                  <span className="rounded-[6px] bg-[var(--bg-raised)] px-3 py-1.5 text-[12px] text-[var(--text-secondary)]">
                    Read-only (Super admin required to edit)
                  </span>
                )}
              </div>

              <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4">
                    <div>
                      <p className="text-[14px] font-medium text-[var(--text-primary)]">
                        Accept new registrations
                      </p>
                      <p className="text-[13px] text-[var(--text-muted)]">
                        Immediately opens or closes the public registration form.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={admin.role !== 'super_admin'}
                      checked={config.isRegistrationOpen}
                      onChange={(e) =>
                        setConfig({ ...config, isRegistrationOpen: e.target.checked })
                      }
                      className="h-5 w-5 accent-[var(--accent)]"
                      aria-label="Accept new registrations"
                    />
                  </div>

                  <div>
                    <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
                      Registration deadline
                    </label>
                    <input
                      type="datetime-local"
                      disabled={admin.role !== 'super_admin'}
                      value={deadlineInput}
                      onChange={(e) => setDeadlineInput(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 font-mono text-[13px]"
                    />
                  </div>

                  <div>
                    <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
                      Closed registrations notice
                    </label>
                    <textarea
                      rows={3}
                      disabled={admin.role !== 'super_admin'}
                      value={config.closedMessage}
                      onChange={(e) =>
                        setConfig({ ...config, closedMessage: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 text-[14px]"
                    />
                  </div>

                  <div>
                    <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
                      Default QR campaign parameter
                    </label>
                    <input
                      type="text"
                      disabled={admin.role !== 'super_admin'}
                      value={config.defaultQrCampaign}
                      onChange={(e) =>
                        setConfig({ ...config, defaultQrCampaign: e.target.value })
                      }
                      className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 font-mono text-[13px]"
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
                      Event name
                    </label>
                    <input
                      type="text"
                      disabled={admin.role !== 'super_admin'}
                      value={config.eventName}
                      onChange={(e) => setConfig({ ...config, eventName: e.target.value })}
                      className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[14px]"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
                        Event dates
                      </label>
                      <input
                        type="text"
                        disabled={admin.role !== 'super_admin'}
                        value={config.eventDates}
                        onChange={(e) =>
                          setConfig({ ...config, eventDates: e.target.value })
                        }
                        className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[14px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
                        Event location
                      </label>
                      <input
                        type="text"
                        disabled={admin.role !== 'super_admin'}
                        value={config.eventLocation}
                        onChange={(e) =>
                          setConfig({ ...config, eventLocation: e.target.value })
                        }
                        className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[14px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
                      Program introduction
                    </label>
                    <textarea
                      rows={4}
                      disabled={admin.role !== 'super_admin'}
                      value={config.programIntroduction}
                      onChange={(e) =>
                        setConfig({ ...config, programIntroduction: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 text-[14px]"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
                        Contact email
                      </label>
                      <input
                        type="email"
                        disabled={admin.role !== 'super_admin'}
                        value={config.contact.email}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            contact: { ...config.contact, email: e.target.value },
                          })
                        }
                        className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[14px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
                        Contact phone
                      </label>
                      <input
                        type="text"
                        disabled={admin.role !== 'super_admin'}
                        value={config.contact.phone}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            contact: { ...config.contact, phone: e.target.value },
                          })
                        }
                        className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[14px]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Configurable Benefits */}
              <div className="mt-8 border-t border-[var(--border-hairline)] pt-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-medium text-[var(--text-primary)]">
                    Configurable ambassador benefits
                  </h3>
                  {admin.role === 'super_admin' && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfig({
                          ...config,
                          benefits: [
                            ...config.benefits,
                            { title: 'New benefit', description: 'Describe benefit details.' },
                          ],
                        })
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[12px] font-medium"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Add benefit
                    </button>
                  )}
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {config.benefits.map((b, idx) => (
                    <div
                      key={idx}
                      className="space-y-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          disabled={admin.role !== 'super_admin'}
                          value={b.title}
                          onChange={(e) => {
                            const next = [...config.benefits];
                            next[idx] = { ...next[idx], title: e.target.value };
                            setConfig({ ...config, benefits: next });
                          }}
                          className="h-9 min-w-0 flex-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-[14px] font-medium"
                        />
                        {admin.role === 'super_admin' && config.benefits.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfig({
                                ...config,
                                benefits: config.benefits.filter((_, i) => i !== idx),
                              })
                            }
                            aria-label="Remove benefit"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:text-[var(--negative)]"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        disabled={admin.role !== 'super_admin'}
                        value={b.description}
                        onChange={(e) => {
                          const next = [...config.benefits];
                          next[idx] = { ...next[idx], description: e.target.value };
                          setConfig({ ...config, benefits: next });
                        }}
                        className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-[13px] text-[var(--text-secondary)]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* TAB 5: AUDIT LOGS */}
          {activeTab === 'audit' && admin.role === 'super_admin' && (
            <section className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)]">
              <div className="border-b border-[var(--border-hairline)] p-4 sm:p-5">
                <h2 className="text-[17px] font-medium text-[var(--text-primary)] sm:text-[18px]">
                  Administrator audit trail
                </h2>
                <p className="mt-1 text-[13px] text-[var(--text-secondary)] sm:text-[14px]">
                  Immutable log of logins, status transitions, exports, QR downloads, and configuration updates.
                </p>
              </div>

              {/* Mobile Audit Cards */}
              <div className="divide-y divide-[var(--border-hairline)] md:hidden">
                {auditLoading ? (
                  <div className="px-4 py-10 text-center text-[14px] text-[var(--text-muted)]">
                    Loading audit logs...
                  </div>
                ) : auditLogs.length === 0 ? (
                  <div className="px-4 py-10 text-center text-[14px] text-[var(--text-muted)]">
                    No audit events recorded yet.
                  </div>
                ) : (
                  auditLogs.map((log) => (
                    <div key={log._id} className="space-y-1.5 p-4 text-[13px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[12px] font-medium text-[var(--text-primary)]">
                          {log.action}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                      <p className="break-all text-[var(--text-primary)]">
                        {log.actorEmail}{' '}
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          ({log.actorRole})
                        </span>
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--text-secondary)]">
                        <span>{log.targetType}: {log.targetId}</span>
                        <span className="text-[var(--text-muted)]">{log.ipAddress || '—'}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-page)]/60 text-[12px] text-[var(--text-muted)]">
                      <th className="px-4 py-3 font-medium">Timestamp</th>
                      <th className="px-4 py-3 font-medium">Actor</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                      <th className="px-4 py-3 font-medium">Target</th>
                      <th className="px-4 py-3 font-medium">IP address</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {auditLoading ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-[var(--text-muted)]">
                          Loading audit logs...
                        </td>
                      </tr>
                    ) : auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-[var(--text-muted)]">
                          No audit events recorded yet.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log._id}>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-[var(--text-primary)]">{log.actorEmail}</span>{' '}
                            <span className="font-mono text-[11px] text-[var(--text-muted)]">
                              ({log.actorRole})
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[var(--text-primary)]">
                            {log.action}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[var(--text-secondary)]">
                            {log.targetType}: {log.targetId}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[var(--text-muted)]">
                            {log.ipAddress || '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Application Detail Slide-over Drawer */}
      {selectedApp && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/35"
          role="dialog"
          aria-modal="true"
          aria-label="Application details"
        >
          <div className="flex h-full w-full max-w-lg flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-card)] shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <p className="font-mono text-[12px] text-[var(--text-muted)]">
                  {selectedApp.applicationId}
                </p>
                <h2 className="mt-0.5 truncate text-[17px] font-medium text-[var(--text-primary)] sm:text-[18px]">
                  {selectedApp.fullName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                aria-label="Close details drawer"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4 text-[14px] sm:space-y-6 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4">
                <div>
                  <p className="text-[12px] text-[var(--text-muted)]">Current status</p>
                  <div className="mt-1">
                    <StatusBadge status={selectedApp.status} />
                  </div>
                </div>
                <div className="sm:text-right">
                  <p className="text-[12px] text-[var(--text-muted)]">Submitted</p>
                  <p className="mt-1 font-mono text-[12px] text-[var(--text-secondary)]">
                    {formatDateTime(selectedApp.createdAt)}
                  </p>
                </div>
              </div>

              {selectedApp.status === 'Approved' && selectedApp.ambassadorId && (
                <div className="space-y-2.5 rounded-[12px] border border-[var(--positive)]/25 bg-[var(--positive-soft)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-[var(--positive)]">
                      Active Campus Ambassador
                    </span>
                    <span className="font-mono text-[12px] text-[var(--positive)] tabular-nums">
                      {selectedReferralCount} verified referrals
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] text-[var(--text-muted)]">Ambassador ID</p>
                      <p className="font-mono text-[14px] font-medium text-[var(--text-primary)]">
                        {selectedApp.ambassadorId}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[var(--text-muted)]">Referral code</p>
                      <p className="font-mono text-[14px] font-medium text-[var(--text-primary)]">
                        {selectedApp.referralCode}
                      </p>
                    </div>
                  </div>
                  {selectedApp.referralLink && (
                    <div className="pt-1">
                      <p className="text-[11px] text-[var(--text-muted)]">Shareable link</p>
                      <p className="mt-0.5 break-all font-mono text-[12px] text-[var(--text-primary)]">
                        {selectedApp.referralLink}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-[13px] font-medium text-[var(--text-muted)]">
                  Personal & academic information
                </h3>
                <dl className="grid grid-cols-1 gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-[12px] text-[var(--text-muted)]">Email</dt>
                    <dd className="mt-0.5 break-all text-[var(--text-primary)]">
                      {selectedApp.email}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[var(--text-muted)]">Phone / WhatsApp</dt>
                    <dd className="mt-0.5 font-mono text-[13px] text-[var(--text-primary)]">
                      {selectedApp.phone}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[var(--text-muted)]">City</dt>
                    <dd className="mt-0.5 text-[var(--text-primary)]">{selectedApp.city}</dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[var(--text-muted)]">Year of study</dt>
                    <dd className="mt-0.5 text-[var(--text-primary)]">
                      {selectedApp.yearOfStudy}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[12px] text-[var(--text-muted)]">
                      College / Institute
                    </dt>
                    <dd className="mt-0.5 text-[var(--text-primary)]">
                      {selectedApp.collegeName}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[12px] text-[var(--text-muted)]">Course / Degree</dt>
                    <dd className="mt-0.5 text-[var(--text-primary)]">
                      {selectedApp.courseDegree}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[12px] text-[var(--text-muted)]">LinkedIn</dt>
                    <dd className="mt-0.5">
                      {selectedApp.linkedinUrl ? (
                        <a
                          href={selectedApp.linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--accent)] underline"
                        >
                          {selectedApp.linkedinUrl}
                          <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </a>
                      ) : (
                        <span className="text-[var(--text-muted)]">Not provided</span>
                      )}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[12px] text-[var(--text-muted)]">Approached by</dt>
                    <dd className="mt-0.5 text-[var(--text-primary)]">
                      {selectedApp.approachedBy ? (
                        selectedApp.approachedBy
                      ) : (
                        <span className="text-[var(--text-muted)]">Not provided</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-2">
                <h3 className="text-[13px] font-medium text-[var(--text-muted)]">
                  Attribution & delivery
                </h3>
                <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4 text-[13px] text-[var(--text-secondary)]">
                  <div>
                    Source: <span className="font-mono">{selectedApp.source}</span>
                    {selectedApp.utmCampaign ? ` · Campaign: ${selectedApp.utmCampaign}` : ''}
                    {selectedApp.referredByCode
                      ? ` · Referred by: ${selectedApp.referredByCode}`
                      : ''}
                  </div>
                  <div className="mt-1">
                    Confirmation email:{' '}
                    {selectedApp.confirmationEmailSent ? 'Sent' : 'Not sent'}
                    {selectedApp.status === 'Approved'
                      ? ` · Approval email: ${selectedApp.approvalEmailSent ? 'Sent' : 'Not sent'}`
                      : ''}
                  </div>
                  {selectedApp.lastEmailError && (
                    <div className="mt-1 text-[12px] text-[var(--negative)]">
                      Email error: {selectedApp.lastEmailError}
                    </div>
                  )}
                </div>
              </div>

              {selectedApp.status !== 'Approved' && (
                <div className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
                  <label
                    htmlFor="review-note"
                    className="block text-[13px] font-medium text-[var(--text-secondary)]"
                  >
                    Reviewer note (internal)
                  </label>
                  <textarea
                    id="review-note"
                    rows={2}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Optional note recorded in review history"
                    className="w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 text-[13px]"
                  />

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleDecision('approve')}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-[8px] bg-[var(--positive)] px-4 text-[14px] font-medium text-white disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                      {actionBusy ? 'Processing...' : 'Approve & issue ID'}
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy || selectedApp.status === 'Rejected'}
                      onClick={() => handleDecision('reject')}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-[8px] border border-[var(--negative)]/40 bg-[var(--negative-soft)] px-4 text-[14px] font-medium text-[var(--negative)] disabled:opacity-40"
                    >
                      <XCircle className="h-4 w-4" strokeWidth={1.5} />
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
