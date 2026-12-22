import type {
  ActivityLogEntry,
  AdminModuleKey,
  AdminPermissionLevel,
  AdminUser,
  Order,
  Product,
} from '@/types/store';
import { apiGet, apiPost, setCsrfToken } from '@/api/client';
import { getCategories, getProducts } from './catalogService';
import { getEnquiries, getRegisteredCustomers } from './customerService';
import { asyncResult, emitStoreUpdate, readStore, STORE_KEYS, writeStore } from './db';
import { getOrders } from './orderService';

export interface AdminModuleDefinition {
  key: AdminModuleKey;
  label: string;
  path: string;
  stepNote: string;
}

/**
 * Fixed 14-module menu structure per Section 3 of the master specification.
 */
export const ADMIN_MODULES: AdminModuleDefinition[] = [
  { key: 'dashboard', label: 'Dashboard', path: '/admin/dashboard', stepNote: 'Step A' },
  { key: 'products', label: 'Products', path: '/admin/products', stepNote: 'Step B' },
  { key: 'categories', label: 'Categories', path: '/admin/categories', stepNote: 'Step B' },
  { key: 'inventory', label: 'Inventory', path: '/admin/inventory', stepNote: 'Step B' },
  { key: 'offers', label: 'Offers', path: '/admin/offers', stepNote: 'Step D' },
  { key: 'orders', label: 'Orders', path: '/admin/orders', stepNote: 'Step C' },
  { key: 'customers', label: 'Customers', path: '/admin/customers', stepNote: 'Step D' },
  { key: 'payments', label: 'Payments', path: '/admin/payments', stepNote: 'Step C' },
  { key: 'shipping', label: 'Shipping', path: '/admin/shipping', stepNote: 'Step C' },
  { key: 'reviews', label: 'Reviews', path: '/admin/reviews', stepNote: 'Step D' },
  { key: 'content', label: 'Website Content', path: '/admin/content', stepNote: 'Step D' },
  { key: 'reports', label: 'Reports', path: '/admin/reports', stepNote: 'Step E' },
  { key: 'enquiries', label: 'Enquiries', path: '/admin/enquiries', stepNote: 'Step D' },
  { key: 'settings', label: 'Settings', path: '/admin/settings', stepNote: 'Step E' },
];

function makeFullPermissions(): Record<AdminModuleKey, AdminPermissionLevel> {
  return {
    dashboard: 'edit',
    products: 'edit',
    categories: 'edit',
    inventory: 'edit',
    offers: 'edit',
    orders: 'edit',
    customers: 'edit',
    payments: 'edit',
    shipping: 'edit',
    reviews: 'edit',
    content: 'edit',
    reports: 'edit',
    enquiries: 'edit',
    settings: 'edit',
  };
}

function makeStaffDefaultPermissions(): Record<AdminModuleKey, AdminPermissionLevel> {
  return {
    dashboard: 'view',
    products: 'view',
    categories: 'none',
    inventory: 'view',
    offers: 'none',
    orders: 'edit',
    customers: 'view',
    payments: 'none',
    shipping: 'edit',
    reviews: 'view',
    content: 'none',
    reports: 'none',
    enquiries: 'edit',
    settings: 'none',
  };
}

export const DEFAULT_ADMIN_USERS: AdminUser[] = [
  {
    id: 'adm-owner-1',
    name: 'Store Owner (Demo)',
    email: 'owner@kidsnmom-demo.example',
    role: 'owner',
    password: 'owner123',
    active: true,
    permissions: makeFullPermissions(),
    createdAt: '2026-11-01T09:00:00.000Z',
  },
  {
    id: 'adm-staff-1',
    name: 'Orders & Support Staff (Demo)',
    email: 'staff@kidsnmom-demo.example',
    role: 'staff',
    password: 'staff123',
    active: true,
    permissions: makeStaffDefaultPermissions(),
    createdAt: '2026-11-10T10:30:00.000Z',
  },
];

const DEFAULT_ACTIVITY_LOGS: ActivityLogEntry[] = [
  {
    id: 'log-seed-1',
    userId: 'adm-owner-1',
    userName: 'Store Owner (Demo)',
    userRole: 'owner',
    module: 'settings',
    action: 'Seeded Demo Store',
    itemChanged: 'Initial sample catalog, orders & policies',
    timestamp: '2026-12-15T09:00:00.000Z',
  },
  {
    id: 'log-seed-2',
    userId: 'adm-staff-1',
    userName: 'Orders & Support Staff (Demo)',
    userRole: 'staff',
    module: 'orders',
    action: 'Updated Order Status',
    itemChanged: 'KNM-2026-1002 → Shipped',
    timestamp: '2026-12-15T10:00:00.000Z',
  },
  {
    id: 'log-seed-3',
    userId: 'adm-owner-1',
    userName: 'Store Owner (Demo)',
    userRole: 'owner',
    module: 'offers',
    action: 'Enabled Coupon',
    itemChanged: 'MOM10, WELCOME200, TWIN15',
    timestamp: '2026-12-15T11:30:00.000Z',
  },
];

export function canAccessModule(user: AdminUser | null, moduleKey: AdminModuleKey): boolean {
  if (!user || !user.active) return false;
  if (user.role === 'owner') return true;
  return (user.permissions[moduleKey] ?? 'none') !== 'none';
}

export function canEditModule(user: AdminUser | null, moduleKey: AdminModuleKey): boolean {
  if (!user || !user.active) return false;
  if (user.role === 'owner') return true;
  return user.permissions[moduleKey] === 'edit';
}

export async function getAdminUsers(): Promise<AdminUser[]> {
  return asyncResult(readStore<AdminUser[]>(STORE_KEYS.adminUsers, DEFAULT_ADMIN_USERS));
}

export async function getCurrentAdminUser(): Promise<AdminUser | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await apiGet<{ admin: AdminUser | null; csrfToken?: string }>('/admin/auth/me');
    if (res.admin) {
      if (res.csrfToken) {
        setCsrfToken('admin', res.csrfToken);
      }
    } else {
      setCsrfToken('admin', null);
      if (res.csrfToken) {
        setCsrfToken('anon', res.csrfToken);
      }
    }
    return res.admin ?? null;
  } catch {
    return null;
  }
}

export async function loginAdmin(email: string, password: string): Promise<AdminUser> {
  const res = await apiPost<{ admin: AdminUser; csrfToken: string }>('/admin/auth/login', {
    email: email.trim().toLowerCase(),
    password,
  });
  setCsrfToken('admin', res.csrfToken);
  emitStoreUpdate(STORE_KEYS.adminSession);
  return res.admin;
}

export async function logoutAdmin(): Promise<void> {
  try {
    const res = await apiPost<{ loggedOut: boolean; csrfToken?: string }>('/admin/auth/logout', {});
    setCsrfToken('admin', null);
    if (res.csrfToken) {
      setCsrfToken('anon', res.csrfToken);
    }
  } finally {
    emitStoreUpdate(STORE_KEYS.adminSession);
  }
}

export async function updateAdminUserPermissions(
  userId: string,
  permissions: Record<AdminModuleKey, AdminPermissionLevel>
): Promise<AdminUser> {
  const users = await getAdminUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) throw new Error(`Admin user not found: ${userId}`);
  const target = users[idx];
  const updated: AdminUser = {
    ...target,
    permissions: target.role === 'owner' ? makeFullPermissions() : permissions,
  };
  const next = [...users];
  next[idx] = updated;
  writeStore(STORE_KEYS.adminUsers, next);

  await logAdminActivity({
    module: 'settings',
    action: 'Updated Staff Permissions',
    itemChanged: updated.name,
  });

  return asyncResult(updated);
}

export async function createAdminStaffUser(payload: {
  name: string;
  email: string;
  password: string;
  permissions?: Record<AdminModuleKey, AdminPermissionLevel>;
}): Promise<AdminUser> {
  const users = await getAdminUsers();
  const cleanEmail = payload.email.trim().toLowerCase();
  if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('An admin or staff account with this email already exists.');
  }
  const created: AdminUser = {
    id: `adm-staff-${Date.now()}`,
    name: payload.name.trim(),
    email: cleanEmail,
    role: 'staff',
    password: payload.password,
    active: true,
    permissions: payload.permissions ?? makeStaffDefaultPermissions(),
    createdAt: new Date().toISOString(),
  };
  writeStore(STORE_KEYS.adminUsers, [...users, created]);

  await logAdminActivity({
    module: 'settings',
    action: 'Created Staff Account',
    itemChanged: `${created.name} (${created.email})`,
  });

  return asyncResult(created);
}

export async function toggleAdminUserActive(userId: string): Promise<AdminUser> {
  const users = await getAdminUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) throw new Error(`Admin user not found: ${userId}`);
  if (users[idx].role === 'owner') {
    throw new Error('The primary owner account cannot be disabled.');
  }
  const updated: AdminUser = { ...users[idx], active: !users[idx].active };
  const next = [...users];
  next[idx] = updated;
  writeStore(STORE_KEYS.adminUsers, next);

  await logAdminActivity({
    module: 'settings',
    action: updated.active ? 'Enabled Staff Account' : 'Disabled Staff Account',
    itemChanged: updated.name,
  });

  return asyncResult(updated);
}

// ---------------------------------------------------------------------------
// Activity Log Service (used by every admin save / delete / status change)
// ---------------------------------------------------------------------------

export async function exportDemoBackupJson(): Promise<string> {
  if (typeof window === 'undefined') return '{}';
  const payload: Record<string, unknown> = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (key && key.startsWith('knm_demo_v2_')) {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        try {
          payload[key] = JSON.parse(raw);
        } catch {
          payload[key] = raw;
        }
      }
    }
  }
  return asyncResult(
    JSON.stringify(
      {
        version: 'knm_demo_v2',
        exportedAt: new Date().toISOString(),
        data: payload,
      },
      null,
      2
    )
  );
}

export async function importDemoBackupJson(jsonText: string): Promise<number> {
  if (typeof window === 'undefined') return 0;
  let parsed: { version?: string; data?: Record<string, unknown> };
  try {
    parsed = JSON.parse(jsonText) as { version?: string; data?: Record<string, unknown> };
  } catch {
    throw new Error('Invalid JSON file. Please select a valid Kid N Mom demo backup.');
  }

  if (!parsed || typeof parsed.data !== 'object' || parsed.data === null) {
    throw new Error('Backup file is missing the "data" payload.');
  }

  let restoredKeys = 0;
  for (const [key, val] of Object.entries(parsed.data)) {
    if (key.startsWith('knm_demo_v2_')) {
      const serialized = typeof val === 'string' ? val : JSON.stringify(val);
      window.localStorage.setItem(key, serialized);
      restoredKeys++;
    }
  }
  if (restoredKeys === 0) {
    throw new Error('No Kid N Mom demo keys were found in this backup file.');
  }
  emitStoreUpdate('import');
  return asyncResult(restoredKeys);
}

export async function getActivityLogs(limit = 50): Promise<ActivityLogEntry[]> {
  const logs = readStore<ActivityLogEntry[]>(STORE_KEYS.activityLogs, DEFAULT_ACTIVITY_LOGS);
  const sorted = [...logs].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  return asyncResult(sorted.slice(0, limit));
}

export async function logAdminActivity(input: {
  module: AdminModuleKey;
  action: string;
  itemChanged: string;
  details?: string;
  user?: AdminUser | null;
}): Promise<ActivityLogEntry> {
  const actor = input.user !== undefined ? input.user : await getCurrentAdminUser();
  const entry: ActivityLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: actor?.id ?? 'system',
    userName: actor?.name ?? 'Admin Session',
    userRole: actor?.role ?? 'owner',
    module: input.module,
    action: input.action,
    itemChanged: input.itemChanged,
    details: input.details,
    timestamp: new Date().toISOString(),
  };

  const current = readStore<ActivityLogEntry[]>(STORE_KEYS.activityLogs, DEFAULT_ACTIVITY_LOGS);
  const next = [entry, ...current].slice(0, 300);
  writeStore(STORE_KEYS.activityLogs, next);
  return asyncResult(entry);
}

// ---------------------------------------------------------------------------
// Dashboard Analytics (computed dynamically from existing services)
// ---------------------------------------------------------------------------

export interface SalesPoint {
  label: string;
  revenue: number;
  orders: number;
}

export interface LowStockProductSummary {
  productId: string;
  productName: string;
  sku: string;
  minVariantStock: number;
  lowVariantCount: number;
  outOfStockVariantCount: number;
}

export interface BestSellingProductSummary {
  productId: string;
  name: string;
  sku: string;
  image: string;
  sellingPrice: number;
  unitsSold: number;
  revenue: number;
  popularityScore: number;
}

export interface DashboardMetrics {
  totalRevenue: number;
  totalOrders: number;
  totalProducts: number;
  totalCategories: number;
  totalCustomers: number;
  pendingOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  openEnquiries: number;
  lowStockProductsCount: number;
  lowStockProducts: LowStockProductSummary[];
  recentOrders: Order[];
  bestSellingProducts: BestSellingProductSummary[];
  salesLast7Days: SalesPoint[];
  salesLast6Months: SalesPoint[];
  recentLogs: ActivityLogEntry[];
}

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  const [orders, products, categories, registeredCustomers, enquiries, recentLogs] =
    await Promise.all([
      getOrders(),
      getProducts({ includeDisabled: true }),
      getCategories(true),
      getRegisteredCustomers(),
      getEnquiries(),
      getActivityLogs(12),
    ]);

  const activeOrders = orders.filter(
    (o) => o.status !== 'Cancelled' && o.status !== 'Refunded'
  );
  const totalRevenue = activeOrders.reduce((sum, o) => sum + o.total, 0);
  const pendingOrders = orders.filter((o) => o.status === 'Pending').length;
  const deliveredOrders = orders.filter((o) => o.status === 'Delivered').length;
  const cancelledOrders = orders.filter((o) => o.status === 'Cancelled').length;

  // Distinct customer count across registered accounts + order emails/mobiles
  const customerKeys = new Set<string>();
  for (const c of registeredCustomers) {
    customerKeys.add(c.email.trim().toLowerCase());
  }
  for (const o of orders) {
    customerKeys.add(o.customer.email.trim().toLowerCase());
  }

  // Low-stock products (any enabled or total product having variant stock <= 5)
  const lowStockProducts: LowStockProductSummary[] = [];
  for (const p of products) {
    const lowVariants = p.variants.filter((v) => v.stock <= 5);
    if (lowVariants.length > 0) {
      const minStock = Math.min(...lowVariants.map((v) => v.stock));
      const outCount = lowVariants.filter((v) => v.stock <= 0).length;
      lowStockProducts.push({
        productId: p.id,
        productName: p.name,
        sku: p.sku,
        minVariantStock: minStock,
        lowVariantCount: lowVariants.length,
        outOfStockVariantCount: outCount,
      });
    }
  }
  lowStockProducts.sort((a, b) => a.minVariantStock - b.minVariantStock);

  // Best-selling products ranked by units sold in non-cancelled orders, tie-broken by popularityScore
  const salesByProduct = new Map<string, { units: number; revenue: number }>();
  for (const ord of activeOrders) {
    for (const item of ord.items) {
      const prev = salesByProduct.get(item.productId) ?? { units: 0, revenue: 0 };
      salesByProduct.set(item.productId, {
        units: prev.units + item.quantity,
        revenue: prev.revenue + item.lineTotal,
      });
    }
  }

  const bestSellingProducts: BestSellingProductSummary[] = products
    .map((p: Product) => {
      const stats = salesByProduct.get(p.id) ?? { units: 0, revenue: 0 };
      return {
        productId: p.id,
        name: p.name,
        sku: p.sku,
        image: p.colours[0]?.images[0] ?? '',
        sellingPrice: p.sellingPrice,
        unitsSold: stats.units,
        revenue: stats.revenue,
        popularityScore: p.popularityScore,
      };
    })
    .sort((a, b) => {
      if (b.unitsSold !== a.unitsSold) return b.unitsSold - a.unitsSold;
      return b.popularityScore - a.popularityScore;
    })
    .slice(0, 5);

  // Sales chart: Last 7 Days (ending today in local calendar date)
  const now = new Date();
  const toLocalYmd = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate()
    ).padStart(2, '0')}`;
  const salesLast7Days: SalesPoint[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    const ymd = toLocalYmd(d);
    const label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const dayOrders = activeOrders.filter((o) => toLocalYmd(new Date(o.createdAt)) === ymd);
    salesLast7Days.push({
      label,
      revenue: dayOrders.reduce((s, o) => s + o.total, 0),
      orders: dayOrders.length,
    });
  }

  // Sales chart: Last 6 Months (ending current month)
  const salesLast6Months: SalesPoint[] = [];
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    const monthOrders = activeOrders.filter((o) => o.createdAt.slice(0, 7) === ym);
    salesLast6Months.push({
      label,
      revenue: monthOrders.reduce((s, o) => s + o.total, 0),
      orders: monthOrders.length,
    });
  }

  return {
    totalRevenue,
    totalOrders: orders.length,
    totalProducts: products.length,
    totalCategories: categories.length,
    totalCustomers: customerKeys.size,
    pendingOrders,
    deliveredOrders,
    cancelledOrders,
    openEnquiries: enquiries.filter((e) => e.status === 'New').length,
    lowStockProductsCount: lowStockProducts.length,
    lowStockProducts,
    recentOrders: orders.slice(0, 6),
    bestSellingProducts,
    salesLast7Days,
    salesLast6Months,
    recentLogs,
  };
}

export type LiveDashboardPeriod = 'daily' | 'weekly' | 'monthly';

export interface LiveRevenueTriplet {
  grossSales: number;
  refunds: number;
  netSales: number;
}

export interface LiveSalesSeriesPoint extends LiveRevenueTriplet {
  key: string;
  label: string;
  orders: number;
}

export interface LiveRecentOrderRow {
  id: string;
  orderNumber: string;
  customerName: string;
  customerMobile: string;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  total: number;
  createdAt: string;
}

export interface LiveLowStockRow {
  productId: string;
  productName: string;
  sku: string;
  lowVariantCount: number;
  outOfStockVariantCount: number;
  minVariantStock: number;
}

export interface LiveDashboardData {
  period: LiveDashboardPeriod;
  range: { from: string; to: string };
  kpis: {
    today: LiveRevenueTriplet;
    week: LiveRevenueTriplet;
    month: LiveRevenueTriplet;
  };
  summary: LiveRevenueTriplet & {
    pendingCodAmount: number;
    pendingCodOrders: number;
    ordersInRange: number;
  };
  counts: {
    totalOrders: number;
    pendingOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
    totalCustomers: number;
    totalProducts: number;
    lowStockProductsCount: number;
  };
  series: LiveSalesSeriesPoint[];
  recentOrders: LiveRecentOrderRow[];
  lowStockProducts: LiveLowStockRow[];
}

export async function getLiveDashboardData(params: {
  period: LiveDashboardPeriod;
  from?: string;
  to?: string;
}): Promise<LiveDashboardData> {
  const qs = new URLSearchParams();
  qs.set('period', params.period);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  return apiGet<LiveDashboardData>(`/admin/dashboard?${qs.toString()}`);
}
