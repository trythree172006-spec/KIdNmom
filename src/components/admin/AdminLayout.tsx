import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Boxes,
  ChevronRight,
  CreditCard,
  ExternalLink,
  FileText,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Settings,
  ShoppingBag,
  Star,
  Tag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import {
  ADMIN_MODULES,
  canAccessModule,
  getBackInStockRequests,
  getEnquiries,
  STORE_UPDATED_EVENT,
} from '@/services';
import type { AdminModuleKey } from '@/types/store';

const MODULE_ICONS: Record<AdminModuleKey, React.ReactNode> = {
  dashboard: <LayoutDashboard className="w-4 h-4 shrink-0" />,
  products: <ShoppingBag className="w-4 h-4 shrink-0" />,
  categories: <FolderTree className="w-4 h-4 shrink-0" />,
  inventory: <Boxes className="w-4 h-4 shrink-0" />,
  offers: <Tag className="w-4 h-4 shrink-0" />,
  orders: <Package className="w-4 h-4 shrink-0" />,
  customers: <Users className="w-4 h-4 shrink-0" />,
  payments: <CreditCard className="w-4 h-4 shrink-0" />,
  shipping: <Truck className="w-4 h-4 shrink-0" />,
  reviews: <Star className="w-4 h-4 shrink-0" />,
  content: <FileText className="w-4 h-4 shrink-0" />,
  reports: <BarChart3 className="w-4 h-4 shrink-0" />,
  enquiries: <MessageSquare className="w-4 h-4 shrink-0" />,
  settings: <Settings className="w-4 h-4 shrink-0" />,
};

interface AdminLayoutProps {
  pageTitle: string;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ pageTitle, children }) => {
  const navigate = useNavigate();
  const { adminUser, signOut } = useAdminAuth();
  const { settings, toasts, showToast } = useStore();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newEnquiriesCount, setNewEnquiriesCount] = useState(0);

  useEffect(() => {
    const loadCounts = () => {
      void Promise.all([getEnquiries(), getBackInStockRequests()]).then(
        ([enqs, bis]) => {
          const openEnqs = enqs.filter((e) => e.status === 'New').length;
          const openBis = bis.filter((b) => (b.status ?? 'New') === 'New').length;
          setNewEnquiriesCount(openEnqs + openBis);
        }
      );
    };
    loadCounts();
    window.addEventListener(STORE_UPDATED_EVENT, loadCounts);
    window.addEventListener('storage', loadCounts);
    return () => {
      window.removeEventListener(STORE_UPDATED_EVENT, loadCounts);
      window.removeEventListener('storage', loadCounts);
    };
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const visibleModules = ADMIN_MODULES.filter(
    (mod) =>
      canAccessModule(adminUser, mod.key) &&
      (mod.key !== 'settings' || adminUser?.role === 'owner')
  );

  const handleLogout = async () => {
    await signOut();
    showToast('Signed out of Admin Dashboard', 'info');
    navigate('/admin/login');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition ${
      isActive
        ? 'bg-[var(--color-primary)] text-[var(--color-card)] font-semibold shadow-xs'
        : 'text-[var(--color-card)]/85 hover:bg-[var(--color-card)]/10 hover:text-[var(--color-card)]'
    }`;

  const renderNavContent = (onItemClick?: () => void) => (
    <div className="flex flex-col h-full bg-[var(--color-deep)] text-[var(--color-card)]">
      <div className="px-5 py-4 border-b border-[var(--color-card)]/15 flex items-center justify-between gap-2">
        <div>
          <p className="font-display text-2xl font-semibold tracking-wide text-[var(--color-card)] leading-none">
            {settings?.brandName ?? 'Kids N Mom'}
          </p>
          <p className="text-[10px] uppercase tracking-[0.18em] text-[var(--color-primary)] mt-1 font-semibold">
            Admin Demo · Phase 2
          </p>
        </div>
        {onItemClick && (
          <button
            type="button"
            onClick={onItemClick}
            aria-label="Close admin navigation"
            className="lg:hidden p-1.5 rounded-full hover:bg-[var(--color-card)]/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav
        aria-label="Admin sidebar navigation"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1 no-scrollbar"
      >
        {visibleModules.map((mod) => (
          <NavLink
            key={mod.key}
            to={mod.path}
            onClick={onItemClick}
            className={navLinkClass}
          >
            {MODULE_ICONS[mod.key]}
            <span className="flex-1">{mod.label}</span>
            {mod.key === 'enquiries' && newEnquiriesCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--color-accent)] text-[var(--color-card)] text-[10px] font-bold">
                {newEnquiriesCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-[var(--color-card)]/15 text-[11px] text-[var(--color-card)]/90 space-y-2">
        <Link
          to="/"
          className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--color-card)]/10 hover:bg-[var(--color-card)]/15 text-[var(--color-card)] font-medium transition"
        >
          <span>Open Storefront</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
        <p className="leading-relaxed">
          Changes save to shared localStorage services and reflect on the storefront immediately.
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-deep)] flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="no-print hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderNavContent()}
      </aside>

      {/* Mobile / Tablet Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-[var(--color-deep)]/50 backdrop-blur-[2px] lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation drawer"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] h-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNavContent(() => setDrawerOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 bg-[var(--color-card)] border-b border-[var(--color-border)] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-2 -ml-1.5 rounded-full hover:bg-[var(--color-bg)] text-[var(--color-deep)] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Admin breadcrumb" className="min-w-0">
              <ol className="flex items-center gap-1.5 text-xs sm:text-sm text-[var(--color-deep-muted)]">
                <li>
                  <Link
                    to="/admin/dashboard"
                    className="hover:text-[var(--color-deep)] hover:underline"
                  >
                    Admin
                  </Link>
                </li>
                <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
                <li className="font-semibold text-[var(--color-deep)] truncate">{pageTitle}</li>
              </ol>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] hover:bg-[var(--color-bg)] transition"
            >
              <span>Storefront</span>
              <ExternalLink className="w-3 h-3" />
            </Link>

            {adminUser && (
              <div className="flex items-center gap-2 pl-2 sm:border-l sm:border-[var(--color-border)]">
                <div className="hidden md:block text-right">
                  <p className="text-xs font-semibold text-[var(--color-deep)] leading-tight">
                    {adminUser.name}
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-[var(--color-deep-muted)] font-bold">
                    {adminUser.role}
                  </p>
                </div>
                <span className="md:hidden px-2 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[10px] font-bold uppercase text-[var(--color-deep)]">
                  {adminUser.role}
                </span>

                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  aria-label="Logout of admin"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Page Workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-xs sm:max-w-sm"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="px-4 py-2.5 rounded-xl bg-[var(--color-deep)] text-[var(--color-card)] text-xs sm:text-sm font-medium shadow-lg border border-[var(--color-primary)]/40"
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
