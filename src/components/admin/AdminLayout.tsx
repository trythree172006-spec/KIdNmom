import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  Settings,
  ShoppingBag,
  Tag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import { canAccessModule, canEditModule } from '@/services';

interface AdminLayoutProps {
  pageTitle: string;
  children: React.ReactNode;
}

interface SidebarNavItem {
  key: string;
  label: string;
  to: string;
  icon: React.ReactNode;
  visible: boolean;
  isActive: boolean;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ pageTitle, children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { adminUser, signOut } = useAdminAuth();
  const { settings, toasts, showToast } = useStore();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const isAddingProduct =
    location.pathname === '/admin/products' &&
    new URLSearchParams(location.search).get('new') === '1';

  const navItems: SidebarNavItem[] = [
    {
      key: 'dashboard',
      label: 'Dashboard',
      to: '/admin/dashboard',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
      visible: canAccessModule(adminUser, 'dashboard'),
      isActive: location.pathname === '/admin/dashboard',
    },
    {
      key: 'add-product',
      label: 'Add Product',
      to: '/admin/products?new=1',
      icon: <PlusCircle className="w-4 h-4 shrink-0" />,
      visible: canEditModule(adminUser, 'products'),
      isActive: isAddingProduct,
    },
    {
      key: 'all-products',
      label: 'All Products',
      to: '/admin/products',
      icon: <ShoppingBag className="w-4 h-4 shrink-0" />,
      visible: canAccessModule(adminUser, 'products'),
      isActive: location.pathname === '/admin/products' && !isAddingProduct,
    },
    {
      key: 'offers',
      label: 'Offers & Discounts',
      to: '/admin/offers',
      icon: <Tag className="w-4 h-4 shrink-0" />,
      visible: canAccessModule(adminUser, 'offers'),
      isActive: location.pathname === '/admin/offers',
    },
    {
      key: 'orders',
      label: 'Orders',
      to: '/admin/orders',
      icon: <Package className="w-4 h-4 shrink-0" />,
      visible: canAccessModule(adminUser, 'orders'),
      isActive: location.pathname === '/admin/orders',
    },
    {
      key: 'customers',
      label: 'Customers',
      to: '/admin/customers',
      icon: <Users className="w-4 h-4 shrink-0" />,
      visible: canAccessModule(adminUser, 'customers'),
      isActive: location.pathname === '/admin/customers',
    },
    {
      key: 'payments',
      label: 'Payments',
      to: '/admin/payments',
      icon: <CreditCard className="w-4 h-4 shrink-0" />,
      visible: canAccessModule(adminUser, 'payments'),
      isActive: location.pathname === '/admin/payments',
    },
    {
      key: 'shipping',
      label: 'Shipping & Print Labels',
      to: '/admin/shipping',
      icon: <Truck className="w-4 h-4 shrink-0" />,
      visible: canAccessModule(adminUser, 'shipping'),
      isActive: location.pathname === '/admin/shipping',
    },
    {
      key: 'settings',
      label: 'Settings',
      to: '/admin/settings',
      icon: <Settings className="w-4 h-4 shrink-0" />,
      visible: adminUser?.role === 'owner' && canAccessModule(adminUser, 'settings'),
      isActive: location.pathname === '/admin/settings',
    },
  ].filter((item) => item.visible);

  const handleLogout = async () => {
    try {
      await signOut();
      showToast('Signed out of Admin Dashboard', 'info');
      navigate('/admin/login', { replace: true });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to sign out. Please try again.',
        'error'
      );
    }
  };

  const renderNavContent = (onItemClick?: () => void) => (
    <div className="flex flex-col h-full bg-[var(--color-deep)] text-[var(--color-card)]">
      <div className="px-5 py-4 border-b border-[var(--color-card)]/15 flex items-center justify-between gap-2">
        <div className="min-w-0">
          {settings?.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={settings.brandName || 'Kid N Mom'}
              className="h-7 w-auto object-contain max-w-[160px]"
            />
          ) : (
            <p className="font-display text-2xl font-semibold tracking-wide text-[var(--color-card)] leading-none truncate">
              {settings?.brandName ?? 'Kid N Mom'}
            </p>
          )}
          <p className="text-[10px] uppercase tracking-[0.18em] text-[var(--color-primary)] mt-1 font-semibold">
            Kid N Mom Admin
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
        {navItems.map((item) => (
          <Link
            key={item.key}
            to={item.to}
            onClick={onItemClick}
            aria-current={item.isActive ? 'page' : undefined}
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition ${
              item.isActive
                ? 'bg-[var(--color-primary)] text-[var(--color-card)] font-semibold shadow-xs'
                : 'text-[var(--color-card)]/85 hover:bg-[var(--color-card)]/10 hover:text-[var(--color-card)]'
            }`}
          >
            {item.icon}
            <span className="flex-1 truncate">{item.label}</span>
          </Link>
        ))}

        <button
          type="button"
          onClick={() => {
            onItemClick?.();
            void handleLogout();
          }}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium text-[var(--color-card)]/85 hover:bg-[var(--color-accent)]/25 hover:text-[var(--color-card)] transition cursor-pointer mt-2"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span className="flex-1 text-left">Logout</span>
        </button>
      </nav>

      <div className="p-4 border-t border-[var(--color-card)]/15 text-[11px] text-[var(--color-card)]/90 space-y-2">
        <Link
          to="/"
          className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--color-card)]/10 hover:bg-[var(--color-card)]/15 text-[var(--color-card)] font-medium transition"
        >
          <span>Open Storefront</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
        <p className="leading-relaxed opacity-85">
          Sections, Collections, Inventory, Reviews, Content, Reports &amp; Enquiries live under
          Settings.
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
          className="no-print fixed inset-0 z-50 bg-[var(--color-deep)]/50 backdrop-blur-[2px] lg:hidden"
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
        <main className="flex-1 p-4 sm:p-6 lg:p-8 print:p-0">{children}</main>
      </div>

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-xs sm:max-w-sm"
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
