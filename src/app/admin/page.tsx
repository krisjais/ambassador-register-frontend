'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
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
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  apiRequest,
  downloadProtectedFile,
  setStoredAdminToken,
} from '@/lib/api';
import {
  AdminUser,
  ApplicationRecord,
  AuditLogEntry,
  DashboardStats,
  FORM_FIELD_TYPES,
  FormFieldConfig,
  FormFieldType,
  PublicEventConfig,
  YEAR_OF_STUDY_OPTIONS,
} from '@/lib/types';

type AdminTab = 'applications' | 'fields' | 'qr' | 'settings' | 'audit';

const SIDEBAR_EASE = [0.22, 1, 0.36, 1] as const;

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

interface DeleteControlProps {
  id: string;
  confirming: boolean;
  deleting: boolean;
  variant?: 'icon' | 'full';
  onRequestConfirm: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}

function DeleteRegistrationControl({
  id,
  confirming,
  deleting,
  variant = 'icon',
  onRequestConfirm,
  onCancel,
  onConfirm,
}: DeleteControlProps) {
  if (confirming) {
    return (
      <div
        className="inline-flex items-center gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={deleting}
          onClick={onConfirm}
          aria-label={`Confirm delete registration ${id}`}
          className="inline-flex h-7 items-center rounded-[6px] bg-[var(--negative)] px-2.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {deleting ? 'Deleting...' : 'Delete'}
        </button>
        <button
          type="button"
          disabled={deleting}
          onClick={onCancel}
          className="inline-flex h-7 items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    );
  }

  if (variant === 'full') {
    return (
      <button
        type="button"
        onClick={onRequestConfirm}
        className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-[var(--negative)]/30 bg-[var(--negative)]/5 px-3.5 text-[13px] font-medium text-[var(--negative)] transition-colors hover:bg-[var(--negative)]/10"
      >
        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
        Delete registration
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onRequestConfirm();
      }}
      aria-label={`Delete registration ${id}`}
      title="Delete registration"
      className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-page)] text-[var(--text-muted)] transition-colors hover:border-[var(--negative)]/40 hover:bg-[var(--negative)]/10 hover:text-[var(--negative)]"
    >
      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
    </button>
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
  const [yearFilter, setYearFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [tableLoading, setTableLoading] = useState(false);

  // Selected application drawer & deletion
  const [selectedApp, setSelectedApp] = useState<ApplicationRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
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

  // Settings tab
  const [config, setConfig] = useState<PublicEventConfig | null>(null);
  const [deadlineInput, setDeadlineInput] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [optionsDrafts, setOptionsDrafts] = useState<Record<string, string>>({});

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
    } else if (activeTab === 'audit' && admin.role === 'super_admin') {
      fetchAuditLogs();
    }
  }, [
    activeTab,
    admin,
    fetchAuditLogs,
    fetchQrPreview,
    qrCampaign,
    qrMedium,
  ]);

  async function openApplicationDrawer(app: ApplicationRecord) {
    setConfirmDeleteId(null);
    setSelectedApp(app);
    try {
      const detail = await apiRequest<{
        application: ApplicationRecord;
      }>(`/admin/applications/${app._id}`, {}, true);
      setSelectedApp(detail.application);
    } catch {
      // keep summary row
    }
  }

  async function handleDeleteApplication(app: ApplicationRecord) {
    setDeletingId(app._id);
    setFeedbackBanner(null);
    try {
      await apiRequest<{ deletedId: string }>(
        `/admin/applications/${app._id}`,
        { method: 'DELETE' },
        true
      );
      setConfirmDeleteId(null);
      if (selectedApp?._id === app._id) {
        setSelectedApp(null);
      }

      const nextPage =
        applications.length === 1 && pagination.page > 1
          ? pagination.page - 1
          : pagination.page;
      await Promise.all([fetchStats(), fetchApplications(nextPage)]);

      setFeedbackBanner({
        type: 'success',
        message: `Deleted registration for ${app.fullName || app.applicationId}`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
        return;
      }
      setFeedbackBanner({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to delete registration',
      });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleExport(format: 'csv' | 'xlsx') {
    const params = new URLSearchParams({ format });
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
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
            registrationFields: config.registrationFields.map((f) => {
              const cleanedOptions = (f.options || [])
                .map((opt) => opt.trim())
                .filter(Boolean);
              return {
                key: f.key,
                label: f.label,
                type: f.type,
                placeholder: f.placeholder || '',
                required: f.required,
                enabled: f.enabled,
                isBuiltIn: f.isBuiltIn,
                ...(f.type === 'select' && cleanedOptions.length > 0
                  ? { options: cleanedOptions }
                  : {}),
              };
            }),
            contact: config.contact,
          }),
        },
        true
      );
      setConfig(updated);
      setOptionsDrafts({});
      setFeedbackBanner({
        type: 'success',
        message: 'Program configuration & form fields saved',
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

  function addCustomField() {
    if (!config) return;
    const existingKeys = new Set(config.registrationFields.map((f) => f.key));
    let idx = config.registrationFields.length + 1;
    let key = `custom_field_${idx}`;
    while (existingKeys.has(key)) {
      idx += 1;
      key = `custom_field_${idx}`;
    }
    const nextField: FormFieldConfig = {
      key,
      label: 'New Field',
      type: 'text',
      placeholder: '',
      required: false,
      enabled: true,
      isBuiltIn: false,
    };
    setConfig({
      ...config,
      registrationFields: [...config.registrationFields, nextField],
    });
  }

  function updateFieldAt(index: number, patch: Partial<FormFieldConfig>) {
    if (!config) return;
    const next = [...config.registrationFields];
    next[index] = { ...next[index], ...patch };
    setConfig({ ...config, registrationFields: next });
  }

  function moveField(index: number, direction: -1 | 1) {
    if (!config) return;
    const target = index + direction;
    if (target < 0 || target >= config.registrationFields.length) return;
    const next = [...config.registrationFields];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setConfig({ ...config, registrationFields: next });
  }

  function removeFieldAt(index: number) {
    if (!config) return;
    const target = config.registrationFields[index];
    if (target?.isBuiltIn) return;
    setConfig({
      ...config,
      registrationFields: config.registrationFields.filter((_, i) => i !== index),
    });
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
    { id: 'applications', label: 'Registrations', icon: ClipboardList },
    { id: 'fields', label: 'Form fields', icon: SlidersHorizontal },
    { id: 'qr', label: 'QR studio', icon: QrCode },
    { id: 'settings', label: 'Program settings', icon: Settings },
    { id: 'audit', label: 'Audit logs', icon: Shield, superAdminOnly: true },
  ];

  const visibleNavItems = navItems.filter(
    (item) => !item.superAdminOnly || admin.role === 'super_admin'
  );
  const canDeleteApplications = admin.role === 'super_admin';

  function renderSidebarContent(variant: 'desktop' | 'mobile') {
    const isMobile = variant === 'mobile';
    return (
      <>
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 pb-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--text-primary)] text-white shadow-sm"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect x="2" y="2" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" />
                <rect x="9" y="2" width="5" height="5" rx="1" fill="currentColor" />
                <rect x="2" y="9" width="5" height="5" rx="1" fill="currentColor" />
                <path d="M9.5 11.5H13.5M11.5 9.5V13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </span>
            <div className="min-w-0">
              <div className="text-[16px] font-bold leading-tight tracking-[-0.01em] text-[var(--text-primary)]">
                Admin
              </div>
              <div className="truncate text-[12px] text-[var(--text-muted)]">
                {config?.eventName || 'Nexcore Institute'}
              </div>
            </div>
          </div>

          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]"
              aria-label="Close navigation sidebar"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          )}
        </div>

        <nav
          className="min-h-0 flex-1 overflow-y-auto px-3 pb-3"
          aria-label={isMobile ? 'Mobile dashboard sections' : 'Dashboard sections'}
        >
          <div className="space-y-1">
            {visibleNavItems.map((item, idx) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  initial={isMobile ? { opacity: 0, x: -14 } : false}
                  animate={isMobile ? { opacity: 1, x: 0 } : undefined}
                  transition={
                    isMobile
                      ? { delay: 0.04 + idx * 0.035, duration: 0.24, ease: SIDEBAR_EASE }
                      : undefined
                  }
                  onClick={() => {
                    setActiveTab(item.id);
                    if (isMobile) setMobileNavOpen(false);
                  }}
                  className={`relative flex h-10 w-full items-center gap-3 rounded-[11px] px-3.5 text-[14px] transition-colors duration-150 ${
                    isActive
                      ? 'font-semibold text-white'
                      : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId={isMobile ? 'mobile-sidebar-pill' : 'desktop-sidebar-pill'}
                      transition={{ duration: 0.24, ease: SIDEBAR_EASE }}
                      className="absolute inset-0 rounded-[11px] bg-[var(--accent)] shadow-[0_6px_16px_-4px_rgba(37,99,235,0.45)]"
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-[17px] w-[17px] shrink-0 transition-colors duration-150 ${
                      isActive ? 'text-white' : 'text-[var(--text-muted)]'
                    }`}
                    strokeWidth={1.75}
                  />
                  <span className="relative z-10 truncate">{item.label}</span>
                </motion.button>
              );
            })}
          </div>

          <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
            <p className="px-3.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Public links
            </p>
            <Link
              href="/"
              onClick={() => {
                if (isMobile) setMobileNavOpen(false);
              }}
              className="flex h-9 items-center gap-3 rounded-[10px] px-3.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]"
            >
              <ExternalLink className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.6} />
              Registration form
            </Link>
            <Link
              href="/scanner"
              onClick={() => {
                if (isMobile) setMobileNavOpen(false);
              }}
              className="flex h-9 items-center gap-3 rounded-[10px] px-3.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]"
            >
              <ExternalLink className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.6} />
              QR scanner
            </Link>
          </div>
        </nav>

        <div className="mt-auto shrink-0 border-t border-[var(--border-hairline)] p-3">
          <div className="mb-1 truncate px-3.5 text-[11px] text-[var(--text-muted)]">
            {admin?.name} · {admin?.role === 'super_admin' ? 'Super admin' : 'Reviewer'}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-10 w-full items-center gap-3 rounded-[11px] px-3.5 text-[14px] font-medium text-[var(--negative)] transition-colors hover:bg-[var(--negative)]/10"
          >
            <LogOut className="h-[17px] w-[17px] shrink-0" strokeWidth={1.75} />
            Logout
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg-page)] text-[var(--text-primary)] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[256px] shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-card)] lg:sticky lg:top-0 lg:flex lg:h-screen lg:overflow-hidden">
        {renderSidebarContent('desktop')}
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

        {/* Mobile Slide-Over Sidebar */}
        <AnimatePresence>
          {mobileNavOpen && (
            <div
              className="fixed inset-0 z-50 flex lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Dashboard navigation"
            >
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease: SIDEBAR_EASE }}
                onClick={() => setMobileNavOpen(false)}
                className="fixed inset-0 bg-black/35 backdrop-blur-[3px]"
              />
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.85 }}
                className="relative z-10 flex h-[100dvh] w-[272px] max-w-[82vw] flex-col overflow-hidden overscroll-contain bg-[var(--bg-card)] shadow-[12px_0_40px_-10px_rgba(0,0,0,0.22)]"
              >
                {renderSidebarContent('mobile')}
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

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

          {/* 4 Summary Metric Cards */}
          <section
            aria-label="Program metrics"
            className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
          >
            {[
              {
                label: 'Total registrations',
                value: stats?.totalApplications ?? 0,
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
              {
                label: 'Direct registrations',
                value: stats?.directRegistrations ?? 0,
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
                        <span className="font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                          {formatDate(item.createdAt)}
                        </span>
                      </div>
                      <div>
                        <p className="text-[15px] font-medium text-[var(--text-primary)]">
                          {item.fullName || item.applicationId}
                        </p>
                        <p className="break-all text-[12px] text-[var(--text-muted)]">
                          {item.email || '—'}
                        </p>
                      </div>
                      <div className="text-[13px] text-[var(--text-secondary)]">
                        <p>{item.collegeName || '—'}</p>
                        <p className="text-[12px] text-[var(--text-muted)]">
                          {[item.courseDegree, item.yearOfStudy].filter(Boolean).join(' · ') || '—'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[12px] text-[var(--text-muted)]">
                        <span className="font-mono">
                          {item.source === 'qr'
                            ? `qr${item.utmCampaign ? ` (${item.utmCampaign})` : ''}`
                            : item.referredByCode
                              ? `ref (${item.referredByCode})`
                              : 'direct'}
                          {item.approachedBy ? ` · ${item.approachedBy}` : ''}
                        </span>
                        {canDeleteApplications && (
                          <DeleteRegistrationControl
                            id={item.applicationId}
                            confirming={confirmDeleteId === item._id}
                            deleting={deletingId === item._id}
                            onRequestConfirm={() => setConfirmDeleteId(item._id)}
                            onCancel={() => setConfirmDeleteId(null)}
                            onConfirm={() => handleDeleteApplication(item)}
                          />
                        )}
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
                          onClick={() => toggleSort('createdAt')}
                          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                        >
                          Submitted
                          <ArrowDownUp className="h-3 w-3" strokeWidth={1.5} />
                        </button>
                      </th>
                      <th className="px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {tableLoading ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-[var(--text-muted)]">
                          Loading registrations...
                        </td>
                      </tr>
                    ) : applications.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center">
                          <div className="mx-auto flex max-w-xs flex-col items-center">
                            <Inbox className="h-6 w-6 text-[var(--text-muted)]" strokeWidth={1.5} />
                            <p className="mt-2 text-[14px] font-medium text-[var(--text-primary)]">
                              No matching registrations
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
                              {item.fullName || '—'}
                            </div>
                            <div className="text-[12px] text-[var(--text-muted)]">
                              {item.email || '—'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-[var(--text-primary)]">
                              {item.collegeName || '—'}
                            </div>
                            <div className="text-[12px] text-[var(--text-muted)]">
                              {[item.courseDegree, item.yearOfStudy].filter(Boolean).join(' · ') || '—'}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[12px] text-[var(--text-secondary)]">
                            <div className="font-mono">
                              {item.source === 'qr'
                                ? `qr${item.utmCampaign ? ` (${item.utmCampaign})` : ''}`
                                : item.referredByCode
                                  ? `ref (${item.referredByCode})`
                                  : 'direct'}
                            </div>
                            {item.approachedBy && (
                              <div className="text-[var(--text-muted)]">
                                By: {item.approachedBy}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                            {formatDate(item.createdAt)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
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
                              {canDeleteApplications && (
                                <DeleteRegistrationControl
                                  id={item.applicationId}
                                  confirming={confirmDeleteId === item._id}
                                  deleting={deletingId === item._id}
                                  onRequestConfirm={() => setConfirmDeleteId(item._id)}
                                  onCancel={() => setConfirmDeleteId(null)}
                                  onConfirm={() => handleDeleteApplication(item)}
                                />
                              )}
                            </div>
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

          {/* TAB: FORM FIELDS */}
          {activeTab === 'fields' && config && (
            <section className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 sm:p-6">
              <div className="flex flex-col gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-[17px] font-medium text-[var(--text-primary)] sm:text-[18px]">
                    Registration form builder
                  </h2>
                  <p className="mt-1 text-[13px] text-[var(--text-secondary)] sm:text-[14px]">
                    Create new custom fields, toggle required or optional status, hide fields, or reorder how they appear on the registration form.
                  </p>
                </div>

                {admin.role === 'super_admin' ? (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={addCustomField}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-page)] px-4 text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)] sm:w-auto"
                    >
                      <Plus className="h-4 w-4" strokeWidth={1.5} />
                      Add new field
                    </button>
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={handleSaveConfig}
                      className="inline-flex h-10 w-full items-center justify-center rounded-[8px] bg-[var(--accent)] px-5 text-[14px] font-medium text-[var(--bg-card)] hover:bg-[var(--accent-hover)] disabled:opacity-60 sm:w-auto"
                    >
                      {savingConfig ? 'Saving...' : 'Save form fields'}
                    </button>
                  </div>
                ) : (
                  <span className="rounded-[6px] bg-[var(--bg-raised)] px-3 py-1.5 text-[12px] text-[var(--text-secondary)]">
                    Read-only (Super admin required to edit)
                  </span>
                )}
              </div>

              <div className="mt-5 space-y-3">
                {config.registrationFields.map((field, idx) => (
                  <div
                    key={field.key}
                    className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[12px] font-medium text-[var(--text-primary)]">
                          {field.key}
                        </span>
                        <span className="rounded-[6px] bg-[var(--bg-card)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                          {field.isBuiltIn ? 'Built-in' : 'Custom'}
                        </span>
                        {!field.enabled && (
                          <span className="rounded-[6px] bg-[var(--warning-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--warning)]">
                            Hidden
                          </span>
                        )}
                      </div>

                      {admin.role === 'super_admin' && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveField(idx, -1)}
                            aria-label="Move field up"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                          >
                            <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === config.registrationFields.length - 1}
                            onClick={() => moveField(idx, 1)}
                            aria-label="Move field down"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                          >
                            <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </button>
                          {!field.isBuiltIn && (
                            <button
                              type="button"
                              onClick={() => removeFieldAt(idx)}
                              aria-label="Delete custom field"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--negative)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                          Field label
                        </label>
                        <input
                          type="text"
                          disabled={admin.role !== 'super_admin'}
                          value={field.label}
                          onChange={(e) => updateFieldAt(idx, { label: e.target.value })}
                          className="mt-1 h-9 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px]"
                        />
                      </div>

                      <div>
                        <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                          Field type
                        </label>
                        <select
                          disabled={admin.role !== 'super_admin'}
                          value={field.type}
                          onChange={(e) => {
                            const nextType = e.target.value as FormFieldType;
                            setOptionsDrafts((prev) => {
                              const copy = { ...prev };
                              delete copy[field.key];
                              return copy;
                            });
                            updateFieldAt(idx, {
                              type: nextType,
                              ...(nextType === 'select' && (!field.options || field.options.length === 0)
                                ? { options: ['Option 1', 'Option 2'] }
                                : {}),
                            });
                          }}
                          className="mt-1 h-9 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                        >
                          {FORM_FIELD_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                          Placeholder
                        </label>
                        <input
                          type="text"
                          disabled={admin.role !== 'super_admin'}
                          value={field.placeholder || ''}
                          onChange={(e) =>
                            updateFieldAt(idx, { placeholder: e.target.value })
                          }
                          placeholder="Hint text"
                          className="mt-1 h-9 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-4 pt-2 sm:pt-5">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[var(--text-primary)]">
                          <input
                            type="checkbox"
                            disabled={admin.role !== 'super_admin'}
                            checked={field.required}
                            onChange={(e) =>
                              updateFieldAt(idx, { required: e.target.checked })
                            }
                            className="h-4 w-4 accent-[var(--accent)]"
                          />
                          Required
                        </label>

                        <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[var(--text-primary)]">
                          <input
                            type="checkbox"
                            disabled={admin.role !== 'super_admin'}
                            checked={field.enabled}
                            onChange={(e) =>
                              updateFieldAt(idx, { enabled: e.target.checked })
                            }
                            className="h-4 w-4 accent-[var(--accent)]"
                          />
                          Visible
                        </label>
                      </div>
                    </div>

                    {!field.isBuiltIn && (
                      <div className="mt-3 grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                            Field key (API / CSV identifier)
                          </label>
                          <input
                            type="text"
                            disabled={admin.role !== 'super_admin'}
                            value={field.key}
                            onChange={(e) =>
                              updateFieldAt(idx, {
                                key: e.target.value.replace(/[^a-zA-Z0-9_]/g, '_'),
                              })
                            }
                            className="mt-1 h-9 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 font-mono text-[12px]"
                          />
                        </div>
                      </div>
                    )}

                    {field.type === 'select' && (
                      <div className="mt-3">
                        <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                          Dropdown options (comma-separated)
                        </label>
                        <input
                          type="text"
                          disabled={admin.role !== 'super_admin'}
                          value={
                            optionsDrafts[field.key] !== undefined
                              ? optionsDrafts[field.key]
                              : (field.options || []).join(', ')
                          }
                          onChange={(e) => {
                            const raw = e.target.value;
                            setOptionsDrafts((prev) => ({
                              ...prev,
                              [field.key]: raw,
                            }));
                            updateFieldAt(idx, {
                              options: raw
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            });
                          }}
                          onBlur={() =>
                            setOptionsDrafts((prev) => {
                              const copy = { ...prev };
                              delete copy[field.key];
                              return copy;
                            })
                          }
                          placeholder="Option 1, Option 2, Option 3"
                          className="mt-1 h-9 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px]"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* TAB 2: QR STUDIO */}
          {activeTab === 'qr' && (
            <section className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 sm:p-6 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
                      Registration QR generator
                    </h2>
                    <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
                      Generate print-ready QR codes pointing to the production registration page with campaign attribution parameters.
                    </p>
                  </div>
                  <Link
                    href="/scanner"
                    target="_blank"
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  >
                    Open standalone scanner
                    <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </Link>
                </div>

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

          {/* TAB 3: SETTINGS */}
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
      <AnimatePresence>
        {selectedApp && (
          <div
            className="fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-label="Application details"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: SIDEBAR_EASE }}
              onClick={() => setSelectedApp(null)}
              className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.28, ease: SIDEBAR_EASE }}
              className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-card)] shadow-2xl"
            >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <p className="font-mono text-[12px] text-[var(--text-muted)]">
                  {selectedApp.applicationId}
                </p>
                <h2 className="mt-0.5 truncate text-[17px] font-medium text-[var(--text-primary)] sm:text-[18px]">
                  {selectedApp.fullName || selectedApp.applicationId}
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
                  <p className="text-[12px] text-[var(--text-muted)]">Registration ID</p>
                  <p className="mt-1 font-mono text-[13px] font-medium text-[var(--text-primary)]">
                    {selectedApp.applicationId}
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="text-[12px] text-[var(--text-muted)]">Submitted</p>
                  <p className="mt-1 font-mono text-[12px] text-[var(--text-secondary)]">
                    {formatDateTime(selectedApp.createdAt)}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-[13px] font-medium text-[var(--text-muted)]">
                  Personal & academic information
                </h3>
                <dl className="grid grid-cols-1 gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-[12px] text-[var(--text-muted)]">Email</dt>
                    <dd className="mt-0.5 break-all text-[var(--text-primary)]">
                      {selectedApp.email || <span className="text-[var(--text-muted)]">Not provided</span>}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[var(--text-muted)]">Phone / WhatsApp</dt>
                    <dd className="mt-0.5 font-mono text-[13px] text-[var(--text-primary)]">
                      {selectedApp.phone || <span className="text-[var(--text-muted)]">Not provided</span>}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[var(--text-muted)]">City</dt>
                    <dd className="mt-0.5 text-[var(--text-primary)]">
                      {selectedApp.city || <span className="text-[var(--text-muted)]">Not provided</span>}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[var(--text-muted)]">Year of study</dt>
                    <dd className="mt-0.5 text-[var(--text-primary)]">
                      {selectedApp.yearOfStudy || <span className="text-[var(--text-muted)]">Not provided</span>}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[12px] text-[var(--text-muted)]">
                      College / Institute
                    </dt>
                    <dd className="mt-0.5 text-[var(--text-primary)]">
                      {selectedApp.collegeName || <span className="text-[var(--text-muted)]">Not provided</span>}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[12px] text-[var(--text-muted)]">Course / Degree</dt>
                    <dd className="mt-0.5 text-[var(--text-primary)]">
                      {selectedApp.courseDegree || <span className="text-[var(--text-muted)]">Not provided</span>}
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
                  {selectedApp.customFields &&
                    Object.entries(selectedApp.customFields).map(([key, val]) => {
                      const label =
                        config?.registrationFields?.find((f) => f.key === key)?.label ||
                        key;
                      return (
                        <div key={key} className="sm:col-span-2">
                          <dt className="text-[12px] text-[var(--text-muted)]">{label}</dt>
                          <dd className="mt-0.5 break-words text-[var(--text-primary)]">
                            {val || <span className="text-[var(--text-muted)]">Not provided</span>}
                          </dd>
                        </div>
                      );
                    })}
                </dl>
              </div>

              <div className="space-y-2">
                <h3 className="text-[13px] font-medium text-[var(--text-muted)]">
                  Attribution
                </h3>
                <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4 text-[13px] text-[var(--text-secondary)]">
                  <div>
                    Source: <span className="font-mono">{selectedApp.source}</span>
                    {selectedApp.utmCampaign ? ` · Campaign: ${selectedApp.utmCampaign}` : ''}
                    {selectedApp.referredByCode
                      ? ` · Referred by: ${selectedApp.referredByCode}`
                      : ''}
                  </div>
                </div>
              </div>

              {canDeleteApplications && (
                <div className="border-t border-[var(--border-hairline)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[12px] text-[var(--text-muted)]">
                      Permanently remove this registration record.
                    </span>
                    <DeleteRegistrationControl
                      id={selectedApp.applicationId}
                      confirming={confirmDeleteId === selectedApp._id}
                      deleting={deletingId === selectedApp._id}
                      variant="full"
                      onRequestConfirm={() => setConfirmDeleteId(selectedApp._id)}
                      onCancel={() => setConfirmDeleteId(null)}
                      onConfirm={() => handleDeleteApplication(selectedApp)}
                    />
                  </div>
                </div>
              )}
            </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
