import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  IndianRupee,
  Package,
  ShoppingBag,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import { getDashboardMetrics, STORE_UPDATED_EVENT, type DashboardMetrics } from '@/services';
import { usePageMeta } from '@/utils/usePageMeta';

export const AdminDashboardPage: React.FC = () => {
  usePageMeta('Admin — Dashboard', 'Store overview, revenue, orders, low stock, and sales chart.');
  const { settings } = useStore();
  const { adminUser } = useAdminAuth();
  const currency = settings?.currencySymbol ?? '₹';

  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [chartRange, setChartRange] = useState<'7d' | '6m'>('7d');

  const loadMetrics = useCallback(async () => {
    const data = await getDashboardMetrics();
    setMetrics(data);
  }, []);

  useEffect(() => {
    void loadMetrics();
    const onUpdate = () => void loadMetrics();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    window.addEventListener('storage', onUpdate);
    return () => {
      window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
      window.removeEventListener('storage', onUpdate);
    };
  }, [loadMetrics]);

  if (!metrics) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div
              key={n}
              className="h-28 rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)]"
            />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)]" />
      </div>
    );
  }

  const chartSeries =
    chartRange === '7d' ? metrics.salesLast7Days : metrics.salesLast6Months;
  const maxRevenue = Math.max(1, ...chartSeries.map((pt) => pt.revenue));
  const seriesRevenueTotal = chartSeries.reduce((s, pt) => s + pt.revenue, 0);
  const seriesOrdersTotal = chartSeries.reduce((s, pt) => s + pt.orders, 0);

  const kpiCards = [
    {
      label: 'Total Revenue (Demo)',
      value: `${currency}${metrics.totalRevenue.toLocaleString('en-IN')}`,
      sub: 'Excludes cancelled & refunded',
      icon: <IndianRupee className="w-5 h-5" />,
      tone: 'accent' as const,
    },
    {
      label: 'Total Orders',
      value: metrics.totalOrders.toLocaleString('en-IN'),
      sub: 'All demo storefront orders',
      icon: <Package className="w-5 h-5" />,
      tone: 'primary' as const,
    },
    {
      label: 'Total Products',
      value: metrics.totalProducts.toLocaleString('en-IN'),
      sub: `Across ${metrics.totalCategories} categories`,
      icon: <ShoppingBag className="w-5 h-5" />,
      tone: 'deep' as const,
    },
    {
      label: 'Total Customers',
      value: metrics.totalCustomers.toLocaleString('en-IN'),
      sub: 'Registered & ordering buyers',
      icon: <Users className="w-5 h-5" />,
      tone: 'deep' as const,
    },
    {
      label: 'Pending Orders',
      value: metrics.pendingOrders.toLocaleString('en-IN'),
      sub: 'Awaiting acceptance',
      icon: <Clock className="w-5 h-5" />,
      tone: 'primary' as const,
    },
    {
      label: 'Delivered Orders',
      value: metrics.deliveredOrders.toLocaleString('en-IN'),
      sub: 'Completed deliveries',
      icon: <CheckCircle2 className="w-5 h-5" />,
      tone: 'primary' as const,
    },
    {
      label: 'Cancelled Orders',
      value: metrics.cancelledOrders.toLocaleString('en-IN'),
      sub: 'Stock restored automatically',
      icon: <XCircle className="w-5 h-5" />,
      tone: 'accent' as const,
    },
    {
      label: 'Low-Stock Products (≤ 5)',
      value: metrics.lowStockProductsCount.toLocaleString('en-IN'),
      sub: 'Products with ≤ 5 variant stock',
      icon: <AlertTriangle className="w-5 h-5" />,
      tone: 'accent' as const,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Dashboard Overview
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Signed in as <strong>{adminUser?.name}</strong> · Live metrics computed from shared
            demo store services.
          </p>
        </div>

        <span className="self-start sm:self-auto px-3 py-1 rounded-full bg-[var(--color-primary-soft)] text-[11px] font-semibold text-[var(--color-deep)]">
          Demo Metrics · LocalStorage Synced
        </span>
      </div>

      {/* 8 KPI Metric Cards */}
      <section aria-label="Store metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <article
            key={card.label}
            className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 sm:p-5 flex items-start justify-between gap-3 shadow-xs"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--color-deep-muted)]">{card.label}</p>
              <p
                className={`text-2xl sm:text-[26px] font-bold mt-1 ${
                  card.tone === 'accent'
                    ? 'text-[var(--color-accent)]'
                    : 'text-[var(--color-deep)]'
                }`}
              >
                {card.value}
              </p>
              <p className="text-[11px] text-[var(--color-deep-muted)] mt-1">{card.sub}</p>
            </div>

            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                card.tone === 'accent'
                  ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                  : 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
              }`}
            >
              {card.icon}
            </div>
          </article>
        ))}
      </section>

      {/* Lightweight Sales Chart + Low Stock Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Sales Chart */}
        <section className="xl:col-span-8 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[var(--color-primary)]" />
                <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                  Sales Performance (Demo)
                </h2>
              </div>
              <p className="text-xs text-[var(--color-deep-muted)] mt-0.5">
                {chartRange === '7d' ? 'Last 7 days' : 'Last 6 months'}:{' '}
                <strong className="text-[var(--color-deep)]">
                  {currency}
                  {seriesRevenueTotal.toLocaleString('en-IN')}
                </strong>{' '}
                across {seriesOrdersTotal} {seriesOrdersTotal === 1 ? 'order' : 'orders'}
              </p>
            </div>

            <div className="inline-flex rounded-full bg-[var(--color-bg)] p-1 text-xs font-semibold self-start">
              <button
                type="button"
                onClick={() => setChartRange('7d')}
                className={`px-3.5 py-1.5 rounded-full transition cursor-pointer ${
                  chartRange === '7d'
                    ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                    : 'text-[var(--color-deep)]'
                }`}
              >
                Last 7 Days
              </button>
              <button
                type="button"
                onClick={() => setChartRange('6m')}
                className={`px-3.5 py-1.5 rounded-full transition cursor-pointer ${
                  chartRange === '6m'
                    ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                    : 'text-[var(--color-deep)]'
                }`}
              >
                Last 6 Months
              </button>
            </div>
          </div>

          {/* Responsive Lightweight Bar Chart */}
          <div className="overflow-x-auto pb-1">
            <div className="min-w-[420px] grid grid-cols-7 gap-3 items-end h-52 pt-6 px-2 border-b border-[var(--color-border)]"
              style={{
                gridTemplateColumns: `repeat(${chartSeries.length}, minmax(0, 1fr))`,
              }}
            >
              {chartSeries.map((pt) => {
                const heightPct =
                  pt.revenue > 0 ? Math.max(10, Math.round((pt.revenue / maxRevenue) * 100)) : 4;
                return (
                  <div
                    key={pt.label}
                    className="h-full flex flex-col items-center justify-end gap-1.5 group"
                  >
                    <span className="text-[10px] font-semibold text-[var(--color-deep-muted)] text-center">
                      {pt.revenue > 0 ? `${currency}${pt.revenue.toLocaleString('en-IN')}` : '—'}
                    </span>
                    <div
                      title={`${pt.label}: ${currency}${pt.revenue.toLocaleString('en-IN')} (${pt.orders} orders)`}
                      className={`w-full max-w-[44px] rounded-t-lg transition-all duration-300 ${
                        pt.revenue > 0
                          ? 'bg-[var(--color-primary)] group-hover:bg-[var(--color-deep)]'
                          : 'bg-[var(--color-bg)]'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>

            <div
              className="min-w-[420px] grid gap-3 pt-2 px-2"
              style={{
                gridTemplateColumns: `repeat(${chartSeries.length}, minmax(0, 1fr))`,
              }}
            >
              {chartSeries.map((pt) => (
                <div key={`${pt.label}-lbl`} className="text-center">
                  <p className="text-[11px] font-semibold text-[var(--color-deep)]">{pt.label}</p>
                  <p className="text-[10px] text-[var(--color-deep-muted)]">
                    {pt.orders} {pt.orders === 1 ? 'ord' : 'ords'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Low-Stock Alerts */}
        <section className="xl:col-span-4 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[var(--color-accent)]" />
              <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                Low-Stock Alerts
              </h2>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-xs font-bold">
              {metrics.lowStockProductsCount}
            </span>
          </div>

          {metrics.lowStockProducts.length === 0 ? (
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] py-4">
              All product variants currently have more than 5 units in stock.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)] max-h-72 overflow-y-auto pr-1">
              {metrics.lowStockProducts.map((item) => (
                <li
                  key={item.productId}
                  className="py-2.5 first:pt-0 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--color-deep)] truncate">
                      {item.productName}
                    </p>
                    <p className="text-[11px] text-[var(--color-deep-muted)]">
                      {item.sku} · {item.lowVariantCount} low{' '}
                      {item.lowVariantCount === 1 ? 'variant' : 'variants'}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                      item.minVariantStock <= 0
                        ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                        : 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                    }`}
                  >
                    {item.minVariantStock <= 0
                      ? `${item.outOfStockVariantCount} OOS`
                      : `Min ${item.minVariantStock}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recent Orders + Best-Selling Products */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Recent Orders */}
        <section className="xl:col-span-7 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              Recent Orders
            </h2>
            <span className="text-xs text-[var(--color-deep-muted)]">
              Latest {metrics.recentOrders.length} orders
            </span>
          </div>

          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full min-w-[540px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                  <th className="py-2.5 pr-3 font-semibold">Order</th>
                  <th className="py-2.5 px-3 font-semibold">Customer</th>
                  <th className="py-2.5 px-3 font-semibold">Payment</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {metrics.recentOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-[var(--color-bg)]/60">
                    <td className="py-3 pr-3 font-semibold text-[var(--color-deep)] whitespace-nowrap">
                      <p>{ord.orderNumber}</p>
                      <p className="text-[11px] font-normal text-[var(--color-deep-muted)]">
                        {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-[var(--color-deep)]">{ord.customer.name}</p>
                      <p className="text-[11px] text-[var(--color-deep-muted)]">
                        {ord.customer.mobile}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--color-deep-muted)] whitespace-nowrap">
                      {ord.paymentMethod}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          ord.status === 'Cancelled' || ord.status === 'Refunded'
                            ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                            : 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                        }`}
                      >
                        {ord.status}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right font-bold text-[var(--color-accent)] whitespace-nowrap">
                      {currency}
                      {ord.total.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Best-Selling Products */}
        <section className="xl:col-span-5 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
            Best-Selling Products
          </h2>

          <div className="divide-y divide-[var(--color-border)]">
            {metrics.bestSellingProducts.map((prod) => (
              <div key={prod.productId} className="py-3 first:pt-0 flex items-center gap-3">
                <img
                  src={prod.image}
                  alt={prod.name}
                  className="w-11 aspect-[3/4] rounded-lg object-cover bg-[var(--color-bg)] border border-[var(--color-border)] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-[var(--color-deep)] truncate">
                    {prod.name}
                  </p>
                  <p className="text-[11px] text-[var(--color-deep-muted)]">
                    {prod.sku} · {currency}
                    {prod.sellingPrice.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-bold text-[var(--color-deep)]">
                    {prod.unitsSold} sold
                  </p>
                  <p className="text-[11px] text-[var(--color-deep-muted)]">
                    {prod.revenue > 0
                      ? `${currency}${prod.revenue.toLocaleString('en-IN')}`
                      : `Score ${prod.popularityScore}`}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Activity Log Feed */}
      <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--color-primary)]" />
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              Recent Admin Activity Log
            </h2>
          </div>
          <span className="text-xs text-[var(--color-deep-muted)]">
            Recorded via activity log service
          </span>
        </div>

        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full min-w-[560px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                <th className="py-2 pr-3 font-semibold">User</th>
                <th className="py-2 px-3 font-semibold">Action</th>
                <th className="py-2 px-3 font-semibold">Item Changed</th>
                <th className="py-2 pl-3 text-right font-semibold">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {metrics.recentLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    <span className="font-semibold text-[var(--color-deep)]">{log.userName}</span>
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[var(--color-bg)] text-[10px] uppercase text-[var(--color-deep-muted)]">
                      {log.userRole}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-[var(--color-deep)] whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-2.5 px-3 text-[var(--color-deep-muted)]">{log.itemChanged}</td>
                  <td className="py-2.5 pl-3 text-right text-[var(--color-deep-muted)] whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
