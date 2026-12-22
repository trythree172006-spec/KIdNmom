import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Download,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Store,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import { DEFAULT_STORE_SETTINGS, normalizeThemeColors } from '@/data/settings';
import {
  ADMIN_MODULES,
  canAccessModule,
  createAdminStaffUser,
  exportDemoBackupJson,
  getActivityLogs,
  getAdminUsers,
  getSettings,
  importDemoBackupJson,
  logAdminActivity,
  resetDemoData,
  STORE_UPDATED_EVENT,
  toggleAdminUserActive,
  updateAdminUserPermissions,
  updateSettings,
} from '@/services';
import { AdminCategoriesPage } from './AdminCategoriesPage';
import { AdminContentPage } from './AdminContentPage';
import { AdminEnquiriesPage } from './AdminEnquiriesPage';
import { AdminInventoryPage } from './AdminInventoryPage';
import { AdminReportsPage } from './AdminReportsPage';
import { AdminReviewsPage } from './AdminReviewsPage';
import type {
  ActivityLogEntry,
  AdminModuleKey,
  AdminPermissionLevel,
  AdminUser,
  StoreSettings,
} from '@/types/store';
import { downloadCsv } from '@/utils/csvExport';
import { compressUploadedImage } from '@/utils/imageUpload';
import { usePageMeta } from '@/utils/usePageMeta';

type SettingsTab =
  | 'brand'
  | 'business'
  | 'store-payments'
  | 'staff'
  | 'logs-demo'
  | 'sections'
  | 'collections'
  | 'inventory'
  | 'reviews'
  | 'content'
  | 'reports'
  | 'enquiries';

export const AdminSettingsPage: React.FC = () => {
  usePageMeta('Admin — Settings', 'Brand theme, business info, maintenance mode, staff roles, and activity logs.');
  const { adminUser } = useAdminAuth();
  const { refreshStore, showToast } = useStore();

  const [tab, setTab] = useState<SettingsTab>('brand');
  const [form, setForm] = useState<StoreSettings | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);

  // Staff creation form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffError, setStaffError] = useState<string | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');

  // Activity log filters
  const [logUserFilter, setLogUserFilter] = useState('all');
  const [logModuleFilter, setLogModuleFilter] = useState('all');
  const [logFromDate, setLogFromDate] = useState('');
  const [logToDate, setLogToDate] = useState('');

  // Confirmation dialogs
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [pendingImportJson, setPendingImportJson] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [stRes, usersRes, logsRes] = await Promise.allSettled([
        getSettings(),
        getAdminUsers(),
        getActivityLogs(300),
      ]);
      const st = stRes.status === 'fulfilled' ? stRes.value : DEFAULT_STORE_SETTINGS;
      const admUsers = usersRes.status === 'fulfilled' ? usersRes.value : [];
      const actLogs = logsRes.status === 'fulfilled' ? logsRes.value : [];
      setForm({ ...st, colors: normalizeThemeColors(st.colors) });
      setUsers(admUsers);
      setLogs(actLogs);
      setSelectedStaffId((prev) =>
        prev && admUsers.some((u) => u.id === prev)
          ? prev
          : admUsers.find((u) => u.role === 'staff')?.id ?? admUsers[0]?.id ?? ''
      );
    } catch {
      setForm(DEFAULT_STORE_SETTINGS);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const onUpdate = () => void loadAll();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadAll]);

  const selectedStaff = useMemo(
    () => users.find((u) => u.id === selectedStaffId) ?? null,
    [users, selectedStaffId]
  );

  const filteredLogs = useMemo(() => {
    return logs.filter((entry) => {
      if (logUserFilter !== 'all' && entry.userId !== logUserFilter) return false;
      if (logModuleFilter !== 'all' && entry.module !== logModuleFilter) return false;
      const ymd = entry.timestamp.slice(0, 10);
      if (logFromDate && ymd < logFromDate) return false;
      if (logToDate && ymd > logToDate) return false;
      return true;
    });
  }, [logs, logUserFilter, logModuleFilter, logFromDate, logToDate]);

  if (!form) {
    return <p className="p-6 text-sm text-[var(--color-deep-muted)]">Loading settings…</p>;
  }

  const themeColors = normalizeThemeColors(form.colors);

  const handleUploadAsset = async (
    field: 'logoUrl' | 'faviconUrl',
    file: File | undefined
  ) => {
    if (!file) return;
    try {
      const compressed = await compressUploadedImage(file, field === 'faviconUrl' ? 256 : 600, 0.85);
      setForm((prev) => (prev ? { ...prev, [field]: compressed } : prev));
      showToast(
        `${field === 'logoUrl' ? 'Logo' : 'Favicon'} uploaded (click Save to apply)`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    }
  };

  const handleSaveSettings = async (sectionLabel: string) => {
    try {
      const pm = form.paymentMethods ?? {
        upi: form.onlinePaymentsEnabled,
        card: form.onlinePaymentsEnabled,
        netBanking: form.onlinePaymentsEnabled,
        cod: form.codEnabled,
      };
      await updateSettings({
        ...form,
        paymentMethods: pm,
        onlinePaymentsEnabled: pm.upi || pm.card || pm.netBanking,
        codEnabled: pm.cod,
      });
      await refreshStore();
      showToast(`${sectionLabel} saved and applied across storefront`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    }
  };

  const handleResetColors = async () => {
    const nextColors = { ...DEFAULT_STORE_SETTINGS.colors };
    setForm((prev) => (prev ? { ...prev, colors: nextColors } : prev));
    await updateSettings({ colors: nextColors });
    await logAdminActivity({
      module: 'settings',
      action: 'Reset Brand Theme Colours',
      itemChanged: 'Restored default 5-colour palette',
    });
    await refreshStore();
    showToast('Brand colours reset to default palette', 'info');
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffError(null);
    if (!staffName.trim() || !staffEmail.trim().includes('@') || staffPassword.length < 4) {
      setStaffError('Enter a staff name, valid email, and password (at least 4 characters).');
      return;
    }
    try {
      const created = await createAdminStaffUser({
        name: staffName,
        email: staffEmail,
        password: staffPassword,
      });
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      setSelectedStaffId(created.id);
      showToast(`Created staff account: ${created.name}`, 'success');
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Could not create staff account.');
    }
  };

  const handlePermissionChange = async (
    staff: AdminUser,
    moduleKey: AdminModuleKey,
    level: AdminPermissionLevel
  ) => {
    if (staff.role === 'owner') return;
    const nextPerms = { ...staff.permissions, [moduleKey]: level };
    await updateAdminUserPermissions(staff.id, nextPerms);
    showToast(`Updated ${staff.name} → ${moduleKey}: ${level}`, 'success');
  };

  const handleToggleStaffActive = async (staff: AdminUser) => {
    try {
      const updated = await toggleAdminUserActive(staff.id);
      showToast(
        `${updated.name} ${updated.active ? 'activated' : 'deactivated'}`,
        'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cannot toggle user', 'error');
    }
  };

  const handleExportLogsCsv = async () => {
    downloadCsv(
      `admin-activity-log-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'User', 'Role', 'Module', 'Action', 'Item Changed'],
      filteredLogs.map((l) => [
        l.timestamp,
        l.userName,
        l.userRole,
        l.module,
        l.action,
        l.itemChanged,
      ])
    );
    await logAdminActivity({
      module: 'settings',
      action: 'Exported Activity Log CSV',
      itemChanged: `${filteredLogs.length} entries`,
    });
    showToast(`Exported ${filteredLogs.length} activity log rows`, 'success');
  };

  const handleResetDemo = async () => {
    await resetDemoData();
    await refreshStore();
    await logAdminActivity({
      module: 'settings',
      action: 'Reset Demo Store Data',
      itemChanged: 'Re-seeded initial Phase 1 & 2 demo dataset',
      user: adminUser,
    });
    setResetConfirmOpen(false);
    showToast('Demo data reset to initial seeded state', 'success');
  };

  const handleExportBackupJson = async () => {
    const json = await exportDemoBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kids-n-mom-demo-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    await logAdminActivity({
      module: 'settings',
      action: 'Exported JSON Backup',
      itemChanged: 'Full localStorage demo snapshot',
    });
    showToast('Downloaded demo backup JSON', 'success');
  };

  const handleConfirmImportJson = async () => {
    if (!pendingImportJson) return;
    try {
      const count = await importDemoBackupJson(pendingImportJson);
      await refreshStore();
      await logAdminActivity({
        module: 'settings',
        action: 'Imported JSON Backup',
        itemChanged: `Restored ${count} demo data collections`,
        user: adminUser,
      });
      setPendingImportJson(null);
      showToast(`Restored ${count} demo data collections`, 'success');
    } catch (err) {
      setPendingImportJson(null);
      showToast(err instanceof Error ? err.message : 'Import failed', 'error');
    }
  };

  const pmState = form.paymentMethods ?? {
    upi: form.onlinePaymentsEnabled,
    card: form.onlinePaymentsEnabled,
    netBanking: form.onlinePaymentsEnabled,
    cod: form.codEnabled,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Store Settings (Owner Only)
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Brand theme variables, business &amp; tax details, maintenance mode, staff roles, and
            demo backups.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)] self-start sm:self-auto">
          <Shield className="w-3.5 h-3.5 text-[var(--color-primary)]" />
          Owner Access
        </span>
      </div>

      {/* Sub Tabs */}
      <div className="space-y-2 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'brand', label: 'Brand & Theme' },
              { id: 'business', label: 'Business & Tax' },
              { id: 'store-payments', label: 'Maintenance, SEO & Payments' },
              { id: 'staff', label: 'Staff & Permissions' },
              { id: 'logs-demo', label: 'Activity Log & Demo Tools' },
            ] as Array<{ id: SettingsTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                tab === t.id
                  ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                  : 'text-[var(--color-deep)] hover:bg-[var(--color-bg)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--color-border)]">
          <span className="px-2 text-[10px] font-bold uppercase tracking-wider text-[var(--color-deep-muted)]">
            Store Modules:
          </span>
          {(
            [
              { id: 'sections', label: 'Sections', module: 'categories' as AdminModuleKey },
              { id: 'collections', label: 'Collections', module: 'categories' as AdminModuleKey },
              { id: 'inventory', label: 'Inventory', module: 'inventory' as AdminModuleKey },
              { id: 'reviews', label: 'Reviews', module: 'reviews' as AdminModuleKey },
              { id: 'content', label: 'Website Content', module: 'content' as AdminModuleKey },
              { id: 'reports', label: 'Reports', module: 'reports' as AdminModuleKey },
              { id: 'enquiries', label: 'Enquiries', module: 'enquiries' as AdminModuleKey },
            ] as Array<{ id: SettingsTab; label: string; module: AdminModuleKey }>
          )
            .filter((t) => canAccessModule(adminUser, t.module))
            .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  tab === t.id
                    ? 'bg-[var(--color-deep)] text-[var(--color-card)]'
                    : 'bg-[var(--color-bg)] text-[var(--color-deep)] hover:bg-[var(--color-primary-soft)]'
                }`}
              >
                {t.label}
              </button>
            ))}
        </div>
      </div>

      {/* TAB 1: BRAND & THEME VARIABLES */}
      {tab === 'brand' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-7 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-[var(--color-primary)]" />
                <h2 className="font-display text-2xl font-semibold">Brand Identity &amp; Palette</h2>
              </div>
              <button
                type="button"
                onClick={() => void handleSaveSettings('Brand & Theme')}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Brand</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Brand Name</label>
                <input
                  type="text"
                  value={form.brandName}
                  onChange={(e) =>
                    setForm({ ...form, brandName: e.target.value, logoText: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Tagline</label>
                <input
                  type="text"
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                />
              </div>
            </div>

            {/* Logo & Favicon Upload */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Header Logo (Optional)</span>
                  <div className="flex gap-1.5">
                    <label className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-[11px] font-semibold cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          void handleUploadAsset('logoUrl', e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {form.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, logoUrl: undefined })}
                        className="text-[11px] text-[var(--color-accent)] font-semibold cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                {form.logoUrl ? (
                  <img
                    src={form.logoUrl}
                    alt="Uploaded logo"
                    className="h-12 object-contain bg-[var(--color-card)] rounded-lg p-1"
                  />
                ) : (
                  <p className="text-xs text-[var(--color-deep-muted)]">
                    Using serif text logo: <strong>{form.logoText}</strong>
                  </p>
                )}
              </div>

              <div className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Favicon (Optional)</span>
                  <div className="flex gap-1.5">
                    <label className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-[11px] font-semibold cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          void handleUploadAsset('faviconUrl', e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {form.faviconUrl && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, faviconUrl: undefined })}
                        className="text-[11px] text-[var(--color-accent)] font-semibold cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                {form.faviconUrl ? (
                  <img
                    src={form.faviconUrl}
                    alt="Uploaded favicon"
                    className="w-9 h-9 object-contain bg-[var(--color-card)] rounded-lg p-1"
                  />
                ) : (
                  <p className="text-xs text-[var(--color-deep-muted)]">Default browser icon</p>
                )}
              </div>
            </div>

            {/* Theme Colour Variables */}
            <div className="space-y-3 pt-2 border-t border-[var(--color-border)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Theme Variables
                </span>
                <button
                  type="button"
                  onClick={() => void handleResetColors()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-accent)] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to default</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {(
                  [
                    { key: 'bg', label: '--color-bg (Page Background)' },
                    { key: 'primary', label: '--color-primary (Buttons & Highlights)' },
                    { key: 'deep', label: '--color-deep (Text, Bar & Footer)' },
                    { key: 'accent', label: '--color-accent (Prices & Alerts)' },
                    { key: 'card', label: '--color-card (Cards & Header)' },
                    { key: 'soft', label: '--color-soft (Banners & Alternate Sections)' },
                    { key: 'gold', label: '--color-gold (Badges & Stars)' },
                  ] as const
                ).map((item) => {
                  const currentVal = themeColors[item.key];
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] p-2.5"
                    >
                      <label htmlFor={`clr-${item.key}`} className="font-medium">
                        {item.label}
                      </label>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono">{currentVal}</span>
                        <input
                          id={`clr-${item.key}`}
                          type="color"
                          value={currentVal}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              colors: { ...themeColors, [item.key]: e.target.value },
                            })
                          }
                          className="w-8 h-8 rounded-lg border border-[var(--color-border)] cursor-pointer"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Theme Preview Card */}
          <aside className="xl:col-span-5 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4">
            <h3 className="font-display text-2xl font-semibold">Live Theme Preview</h3>
            <div
              className="rounded-2xl overflow-hidden border border-[var(--color-border)]"
              style={{ backgroundColor: themeColors.bg, color: themeColors.deep }}
            >
              <div
                className="px-4 py-2 text-center text-[11px] font-semibold"
                style={{ backgroundColor: themeColors.deep, color: themeColors.card }}
              >
                Free Shipping Available · {form.brandName}
              </div>
              <div
                className="px-4 py-2.5 text-center border-b border-[var(--color-border)] font-display text-lg font-semibold"
                style={{ backgroundColor: themeColors.card, color: themeColors.deep }}
              >
                {form.brandName}
              </div>
              <div
                className="p-4 space-y-3"
                style={{ backgroundColor: themeColors.soft }}
              >
                <div
                  className="rounded-xl p-4 space-y-2"
                  style={{ backgroundColor: themeColors.card }}
                >
                  <p className="font-display text-xl font-semibold">{form.brandName}</p>
                  <p className="text-xs opacity-80">{form.tagline}</p>
                  <div className="flex items-center gap-2 pt-1">
                    <span
                      className="text-base font-bold"
                      style={{ color: themeColors.accent }}
                    >
                      {form.currencySymbol}1,299
                    </span>
                    <span className="text-xs line-through opacity-60">
                      {form.currencySymbol}1,699
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                      style={{
                        backgroundColor: themeColors.gold,
                        color: themeColors.deep,
                      }}
                    >
                      24% OFF
                    </span>
                  </div>
                  <button
                    type="button"
                    className="mt-2 px-5 py-2 rounded-full text-xs font-bold"
                    style={{ backgroundColor: themeColors.primary, color: themeColors.card }}
                  >
                    Shop Collection
                  </button>
                </div>
              </div>
              <div
                className="px-4 py-2.5 text-[11px] text-center"
                style={{ backgroundColor: themeColors.deep, color: themeColors.card }}
              >
                Footer Preview · {form.brandName}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* TAB 2: BUSINESS & TAX */}
      {tab === 'business' && (
        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold">
              Business, Currency &amp; GST Invoice Settings
            </h2>
            <button
              type="button"
              onClick={() => void handleSaveSettings('Business & Tax Settings')}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Business Settings</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs sm:text-sm">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Contact Phone</label>
              <input
                type="text"
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">WhatsApp Number</label>
              <input
                type="text"
                value={form.whatsappNumber}
                onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Business Email</label>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">Registered Studio Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Currency Symbol</label>
              <input
                type="text"
                value={form.currencySymbol}
                onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">
                GSTIN Placeholder (Demo Invoice)
              </label>
              <input
                type="text"
                value={form.gstinPlaceholder}
                onChange={(e) => setForm({ ...form, gstinPlaceholder: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">GST Tax Rate (%)</label>
              <input
                type="number"
                min={0}
                max={28}
                value={form.gstRatePercent ?? 5}
                onChange={(e) =>
                  setForm({ ...form, gstRatePercent: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">
                HSN Placeholder (Demo Invoice)
              </label>
              <input
                type="text"
                value={form.hsnPlaceholder ?? '6204 / 6111 (Placeholder)'}
                onChange={(e) => setForm({ ...form, hsnPlaceholder: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Instagram URL</label>
              <input
                type="text"
                value={form.socialLinks.instagram}
                onChange={(e) =>
                  setForm({
                    ...form,
                    socialLinks: { ...form.socialLinks, instagram: e.target.value },
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Facebook URL</label>
              <input
                type="text"
                value={form.socialLinks.facebook}
                onChange={(e) =>
                  setForm({
                    ...form,
                    socialLinks: { ...form.socialLinks, facebook: e.target.value },
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: STORE AVAILABILITY, MAINTENANCE, SEO & PAYMENT METHODS */}
      {tab === 'store-payments' && (
        <div className="space-y-6">
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-[var(--color-primary)]" />
                <h2 className="font-display text-2xl font-semibold">
                  Availability, Maintenance Mode &amp; SEO
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void handleSaveSettings('Store & Payment Settings')}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save All</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] cursor-pointer">
                <div>
                  <p className="font-bold">Storefront Open for Orders</p>
                  <p className="text-[var(--color-deep-muted)]">
                    Uncheck to pause storefront browsing
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={form.storeAvailable !== false}
                  onChange={(e) => setForm({ ...form, storeAvailable: e.target.checked })}
                  className="w-4 h-4 accent-[var(--color-primary)]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] cursor-pointer">
                <div>
                  <p className="font-bold text-[var(--color-accent)]">Maintenance Mode</p>
                  <p className="text-[var(--color-deep-muted)]">
                    Storefront shows maintenance screen while /admin stays active
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={form.maintenanceMode}
                  onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
                  className="w-4 h-4 accent-[var(--color-accent)]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] cursor-pointer sm:col-span-2">
                <div>
                  <p className="font-bold">Show Logo Intro Animation</p>
                  <p className="text-[var(--color-deep-muted)]">
                    Plays once per browser session on the homepage (respects reduced motion)
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={form.introEnabled !== false}
                  onChange={(e) => setForm({ ...form, introEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[var(--color-primary)]"
                />
              </label>
            </div>

            <div className="space-y-3 text-xs sm:text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Maintenance Message</label>
                <input
                  type="text"
                  value={form.maintenanceMessage ?? ''}
                  onChange={(e) => setForm({ ...form, maintenanceMessage: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Default SEO Title</label>
                  <input
                    type="text"
                    value={form.seoTitle ?? ''}
                    onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Default Meta Description
                  </label>
                  <input
                    type="text"
                    value={form.seoDescription ?? ''}
                    onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[var(--color-border)]">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Low-Stock Message Threshold
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    value={form.lowStockMessageThreshold ?? 10}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        lowStockMessageThreshold: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Free Shipping Label
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={form.freeShippingLabel ?? 'All India Free Shipping'}
                    onChange={(e) => setForm({ ...form, freeShippingLabel: e.target.value })}
                    placeholder="All India Free Shipping"
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Tax Note</label>
                  <input
                    type="text"
                    maxLength={160}
                    value={form.taxNote ?? 'Taxes included.'}
                    onChange={(e) => setForm({ ...form, taxNote: e.target.value })}
                    placeholder="Taxes included."
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Payment Methods Toggles */}
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-2xl font-semibold">
              Checkout Payment Methods (Demo)
            </h2>
            <p className="text-xs text-[var(--color-deep-muted)]">
              Disabled payment methods are hidden on storefront /checkout immediately.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {(
                [
                  { key: 'upi', label: 'UPI (Demo)' },
                  { key: 'card', label: 'Credit / Debit Card (Demo)' },
                  { key: 'netBanking', label: 'Net Banking (Demo)' },
                  { key: 'cod', label: 'Cash on Delivery (Demo)' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] cursor-pointer"
                >
                  <span className="font-semibold">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={pmState[item.key]}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        paymentMethods: { ...pmState, [item.key]: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[var(--color-primary)]"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STAFF ACCOUNTS & PER-MODULE PERMISSIONS */}
      {tab === 'staff' && (
        <div className="space-y-6">
          {/* Create Staff Form */}
          <form
            onSubmit={(e) => void handleCreateStaff(e)}
            className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4"
          >
            <h2 className="font-display text-2xl font-semibold">Create Staff Account (Demo)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs sm:text-sm">
              <input
                type="text"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Staff Name"
                aria-label="Staff Name"
                className="px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
              <input
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="staff2@kidsnmom-demo.example"
                aria-label="Staff Email"
                className="px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
              <input
                type="password"
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                placeholder="Password"
                aria-label="Staff Password"
                className="px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Staff</span>
              </button>
            </div>
            {staffError && (
              <p className="text-xs font-semibold text-[var(--color-accent)]">{staffError}</p>
            )}
          </form>

          {/* Staff Directory & Module Permission Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 space-y-2.5">
              <h3 className="font-display text-xl font-semibold px-1">Admin &amp; Staff Users</h3>
              {users.map((u) => (
                <div
                  key={u.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedStaffId(u.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedStaffId(u.id);
                    }
                  }}
                  className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between gap-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] ${
                    selectedStaff?.id === u.id
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                      : 'border-[var(--color-border)] bg-[var(--color-bg)]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{u.name}</p>
                    <p className="text-[11px] text-[var(--color-deep-muted)] truncate">
                      {u.email} · {u.role.toUpperCase()}
                    </p>
                  </div>
                  {u.role === 'staff' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleToggleStaffActive(u);
                      }}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                        u.active
                          ? 'bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)]'
                          : 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                      }`}
                    >
                      {u.active ? 'Active' : 'Disabled'}
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="lg:col-span-7 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4">
              {selectedStaff && (
                <>
                  <div>
                    <h3 className="font-display text-2xl font-semibold">
                      Permissions: {selectedStaff.name}
                    </h3>
                    <p className="text-xs text-[var(--color-deep-muted)]">
                      {selectedStaff.role === 'owner'
                        ? 'Owner accounts always have full View & Edit access to all 14 modules.'
                        : 'Changes apply immediately to the staff sidebar and route guards.'}
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                          <th className="py-2.5 px-3 font-semibold">Module</th>
                          <th className="py-2.5 px-3 text-center font-semibold">None</th>
                          <th className="py-2.5 px-3 text-center font-semibold">View</th>
                          <th className="py-2.5 px-3 text-center font-semibold">Edit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {ADMIN_MODULES.map((mod) => {
                          const currentLevel: AdminPermissionLevel =
                            selectedStaff.role === 'owner'
                              ? 'edit'
                              : selectedStaff.permissions[mod.key] ?? 'none';
                          return (
                            <tr key={mod.key}>
                              <td className="py-2 px-3 font-semibold">
                                {mod.label}
                                {mod.key === 'settings' && (
                                  <span className="ml-1.5 text-[10px] font-normal text-[var(--color-deep-muted)]">
                                    (Owner only)
                                  </span>
                                )}
                              </td>
                              {(['none', 'view', 'edit'] as AdminPermissionLevel[]).map((lvl) => (
                                <td key={lvl} className="py-2 px-3 text-center">
                                  <input
                                    type="radio"
                                    name={`perm-${selectedStaff.id}-${mod.key}`}
                                    disabled={
                                      selectedStaff.role === 'owner' || mod.key === 'settings'
                                    }
                                    checked={
                                      mod.key === 'settings' && selectedStaff.role !== 'owner'
                                        ? lvl === 'none'
                                        : currentLevel === lvl
                                    }
                                    onChange={() =>
                                      void handlePermissionChange(selectedStaff, mod.key, lvl)
                                    }
                                    aria-label={`${mod.label} ${lvl}`}
                                    className="accent-[var(--color-primary)] cursor-pointer disabled:opacity-45"
                                  />
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: ACTIVITY LOG VIEWER & DEMO DATA TOOLS */}
      {tab === 'logs-demo' && (
        <div className="space-y-6">
          {/* Demo Backup & Reset Tools */}
          <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4">
            <h2 className="font-display text-2xl font-semibold">Demo Data Backup &amp; Reset</h2>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleExportBackupJson()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Demo Backup (JSON)</span>
              </button>

              <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[var(--color-deep)] text-xs font-semibold text-[var(--color-deep)] hover:bg-[var(--color-bg)] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Import Demo Backup (JSON)</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    void file.text().then((txt) => setPendingImportJson(txt));
                    e.target.value = '';
                  }}
                />
              </label>

              <button
                type="button"
                onClick={() => setResetConfirmOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[var(--color-accent)] text-[var(--color-accent)] text-xs font-bold hover:bg-[var(--color-accent-soft)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Demo Data</span>
              </button>
            </div>
          </section>

          {/* Activity Log Viewer */}
          <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[var(--color-primary)]" />
                <h2 className="font-display text-2xl font-semibold">
                  Admin Activity Log ({filteredLogs.length})
                </h2>
              </div>

              <button
                type="button"
                onClick={() => void handleExportLogsCsv()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <select
                value={logUserFilter}
                onChange={(e) => setLogUserFilter(e.target.value)}
                aria-label="Filter log by user"
                className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              >
                <option value="all">All Users</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>

              <select
                value={logModuleFilter}
                onChange={(e) => setLogModuleFilter(e.target.value)}
                aria-label="Filter log by module"
                className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              >
                <option value="all">All Modules</option>
                {ADMIN_MODULES.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={logFromDate}
                onChange={(e) => setLogFromDate(e.target.value)}
                aria-label="Log from date"
                className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
              <input
                type="date"
                value={logToDate}
                onChange={(e) => setLogToDate(e.target.value)}
                aria-label="Log to date"
                className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>

            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full min-w-[640px] text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                    <th className="py-2.5 px-3 font-semibold">Timestamp</th>
                    <th className="py-2.5 px-3 font-semibold">User</th>
                    <th className="py-2.5 px-3 font-semibold">Module</th>
                    <th className="py-2.5 px-3 font-semibold">Action</th>
                    <th className="py-2.5 px-3 font-semibold">Item Changed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {filteredLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2 px-3 whitespace-nowrap text-[var(--color-deep-muted)]">
                        {new Date(log.timestamp).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2 px-3 font-semibold">{log.userName}</td>
                      <td className="py-2 px-3 uppercase text-[11px]">{log.module}</td>
                      <td className="py-2 px-3 font-medium">{log.action}</td>
                      <td className="py-2 px-3 text-[var(--color-deep-muted)]">
                        {log.itemChanged}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Embedded Store Module Tabs (existing pages & routes untouched) */}
      {tab === 'sections' && <AdminCategoriesPage initialTab="sections" />}
      {tab === 'collections' && <AdminCategoriesPage initialTab="collections" />}
      {tab === 'inventory' && <AdminInventoryPage />}
      {tab === 'reviews' && <AdminReviewsPage />}
      {tab === 'content' && <AdminContentPage />}
      {tab === 'reports' && <AdminReportsPage />}
      {tab === 'enquiries' && <AdminEnquiriesPage />}

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset All Demo Data"
        message="This will erase all local edits, uploaded demo images, new orders, and custom coupons, and re-seed the original Kids N Mom demo dataset."
        confirmLabel="Reset Demo Data"
        onConfirm={() => void handleResetDemo()}
        onCancel={() => setResetConfirmOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(pendingImportJson)}
        title="Import Demo Backup"
        message="Importing this JSON backup will overwrite your current local demo products, orders, and settings."
        confirmLabel="Restore Backup"
        onConfirm={() => void handleConfirmImportJson()}
        onCancel={() => setPendingImportJson(null)}
      />
    </div>
  );
};
