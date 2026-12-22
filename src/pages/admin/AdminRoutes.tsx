import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminAuthProvider, useAdminAuth } from '@/context/AdminAuthContext';
import { ADMIN_MODULES, canAccessModule } from '@/services';
import type { AdminModuleKey } from '@/types/store';
import { AdminAccessDeniedPage } from './AdminAccessDeniedPage';
import { AdminCategoriesPage } from './AdminCategoriesPage';
import { AdminContentPage } from './AdminContentPage';
import { AdminCustomersPage } from './AdminCustomersPage';
import { AdminDashboardPage } from './AdminDashboardPage';
import { AdminEnquiriesPage } from './AdminEnquiriesPage';
import { AdminInventoryPage } from './AdminInventoryPage';
import { AdminLoginPage } from './AdminLoginPage';
import { AdminOffersPage } from './AdminOffersPage';
import { AdminOrdersPage } from './AdminOrdersPage';
import { AdminPaymentsPage } from './AdminPaymentsPage';
import { AdminProductsPage } from './AdminProductsPage';
import { AdminReportsPage } from './AdminReportsPage';
import { AdminReviewsPage } from './AdminReviewsPage';
import { AdminSettingsPage } from './AdminSettingsPage';
import { AdminShippingPage } from './AdminShippingPage';

interface GuardedAdminScreenProps {
  moduleKey: AdminModuleKey;
  title: string;
  ownerOnly?: boolean;
  children: React.ReactNode;
}

const GuardedAdminScreen: React.FC<GuardedAdminScreenProps> = ({
  moduleKey,
  title,
  ownerOnly = false,
  children,
}) => {
  const { adminUser, loading } = useAdminAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-6 text-sm text-[var(--color-deep-muted)]">
        Loading admin workspace…
      </div>
    );
  }

  if (!adminUser) {
    return <Navigate to="/admin/login" replace />;
  }

  const allowed =
    canAccessModule(adminUser, moduleKey) &&
    (!ownerOnly || adminUser.role === 'owner');

  return (
    <AdminLayout pageTitle={allowed ? title : 'Access Denied'}>
      {allowed ? children : <AdminAccessDeniedPage moduleLabel={title} />}
    </AdminLayout>
  );
};

const AdminIndexRedirect: React.FC = () => {
  const { adminUser, loading } = useAdminAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-6 text-sm text-[var(--color-deep-muted)]">
        Loading admin workspace…
      </div>
    );
  }

  if (!adminUser) {
    return <Navigate to="/admin/login" replace />;
  }

  const firstAllowed = ADMIN_MODULES.find((m) => canAccessModule(adminUser, m.key));
  return <Navigate to={firstAllowed?.path ?? '/admin/dashboard'} replace />;
};

export const AdminRoutes: React.FC = () => {
  return (
    <AdminAuthProvider>
      <Routes>
        <Route path="login" element={<AdminLoginPage />} />
        <Route index element={<AdminIndexRedirect />} />

        <Route
          path="dashboard"
          element={
            <GuardedAdminScreen moduleKey="dashboard" title="Dashboard">
              <AdminDashboardPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="products"
          element={
            <GuardedAdminScreen moduleKey="products" title="All Products">
              <AdminProductsPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="categories"
          element={
            <GuardedAdminScreen moduleKey="categories" title="Categories">
              <AdminCategoriesPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="inventory"
          element={
            <GuardedAdminScreen moduleKey="inventory" title="Inventory">
              <AdminInventoryPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="offers"
          element={
            <GuardedAdminScreen moduleKey="offers" title="Offers & Discounts">
              <AdminOffersPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="orders"
          element={
            <GuardedAdminScreen moduleKey="orders" title="Orders">
              <AdminOrdersPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="customers"
          element={
            <GuardedAdminScreen moduleKey="customers" title="Customers">
              <AdminCustomersPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="payments"
          element={
            <GuardedAdminScreen moduleKey="payments" title="Payments">
              <AdminPaymentsPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="shipping"
          element={
            <GuardedAdminScreen moduleKey="shipping" title="Shipping & Print Labels">
              <AdminShippingPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="reviews"
          element={
            <GuardedAdminScreen moduleKey="reviews" title="Reviews">
              <AdminReviewsPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="content"
          element={
            <GuardedAdminScreen moduleKey="content" title="Website Content">
              <AdminContentPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="reports"
          element={
            <GuardedAdminScreen moduleKey="reports" title="Reports">
              <AdminReportsPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="enquiries"
          element={
            <GuardedAdminScreen moduleKey="enquiries" title="Enquiries">
              <AdminEnquiriesPage />
            </GuardedAdminScreen>
          }
        />

        <Route
          path="settings"
          element={
            <GuardedAdminScreen moduleKey="settings" title="Settings" ownerOnly>
              <AdminSettingsPage />
            </GuardedAdminScreen>
          }
        />

        <Route path="*" element={<AdminIndexRedirect />} />
      </Routes>
    </AdminAuthProvider>
  );
};

export default AdminRoutes;
