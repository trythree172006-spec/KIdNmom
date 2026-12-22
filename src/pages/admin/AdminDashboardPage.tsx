import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  IndianRupee,
  Package,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import {
  getLiveDashboardData,
  type LiveDashboardData,
  type LiveDashboardPeriod,
  type LiveSalesSeriesPoint,
} from '@/services';
import { usePageMeta } from '@/utils/usePageMeta';

function fmtMoney(currency: string, val: number): string {
  return `${currency}${Math.round(val).toLocaleString('en-IN')}`;
}

export const AdminDashboardPage: React.FC = () => {
  usePageMeta('Admin — Dashboard', 'Live sales, orders, customers, products, and stock alerts.');
  const { settings } = useStore();
  const { adminUser } = useAdminAuth();
  const currency = settings?.currencySymbol ?? '₹';

  const [period, setPeriod] = useState<LiveDashboardPeriod>('daily');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [appliedRange, setAppliedRange] = useState<{ from?: string; to?: string }>({});

  const [data, setData] = useState<LiveDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activePointKey, setActivePointKey] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getLiveDashboardData({
        period,
        from: appliedRange.from,
        to: appliedRange.to,
      });
      setData(res);
      setActivePointKey((prev) =>
        prev && res.series.some((pt) => pt.key === prev)
          ? prev
          : res.series.length > 0
            ? res.series[res.series.length - 1].key
            : null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard figures.');
    } finally {
      setLoading(false);
    }
  }, [period, appliedRange.from, appliedRange.to]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const activePoint: LiveSalesSeriesPoint | null = useMemo(() => {
    if (!data || data.series.length === 0) return null;
    return data.series.find((p) => p.key === activePointKey) ?? data.series[data.series.length - 1];
  }, [data, activePointKey]);

  const handleApplyRange = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedRange({
      from: fromDate || undefined,
      to: toDate || undefined,
    });
  };

  const handleResetRange = () => {
    setFromDate('');
    setToDate('');
    setAppliedRange({});
  };

  const handlePeriodChange = (next: LiveDashboardPeriod) => {
    setPeriod(next);
    setFromDate('');
    setToDate('');
    setAppliedRange({});
  };

  const chartMeta = useMemo(() => {
    const series = data?.series ?? [];
    const maxVal = Math.max(
      1,
      ...series.map((pt) => Math.max(pt.grossSales, pt.netSales, pt.refunds))
    );
    const hasActivity = series.some(
      (pt) => pt.grossSales > 0 || pt.netSales > 0 || pt.refunds > 0 || pt.orders > 0
    );
    const width = Math.max(600, series.length * 46);
    const height = 220;
    const padLeft = 18;
    const padRight = 18;
    const padTop = 20;
    const padBottom = 34;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;
    const slotW = series.length > 0 ? innerW / series.length : innerW;
    const barW = Math.min(28, Math.max(8, slotW * 0.54));

    const pts = series.map((pt, idx) => {
      const cx = padLeft + slotW * idx + slotW / 2;
      const barH = pt.netSales > 0 ? Math.max(4, (pt.netSales / maxVal) * innerH) : 0;
      const yNet = padTop + innerH - barH;
      const yGross =
        pt.grossSales > 0 ? padTop + innerH - Math.max(4, (pt.grossSales / maxVal) * innerH) : padTop + innerH;
      return { pt, cx, barW, barH, yNet, yGross };
    });

    const polyline = pts.map((p) => `${p.cx},${p.yNet}`).join(' ');
    return { width, height, padTop, padBottom, innerH, maxVal, hasActivity, pts, polyline };
  }, [data]);

  return (
    <div className="space-y-6">
      {/* Header + Controls */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
              Dashboard
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
              Signed in as <strong>{adminUser?.name}</strong> · Real-time SQL figures from orders
              &amp; payments (excludes cancelled/refunded orders and pending COD).
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[var(--color-border)] bg-[var(--color-card)] text-xs font-semibold text-[var(--color-deep)] hover:border-[var(--color-primary)] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Period + Date Range Toolbar */}
        <form
          onSubmit={handleApplyRange}
          className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="inline-flex rounded-full bg-[var(--color-bg)] p-1 text-xs font-semibold self-start">
            {(['daily', 'weekly', 'monthly'] as LiveDashboardPeriod[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handlePeriodChange(p)}
                className={`px-3.5 py-1.5 rounded-full capitalize transition cursor-pointer ${
                  period === p
                    ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                    : 'text-[var(--color-deep)] hover:text-[var(--color-primary)]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Calendar className="w-4 h-4 text-[var(--color-deep-muted)] hidden sm:block" />
            <label className="flex items-center gap-1.5">
              <span className="text-[var(--color-deep-muted)] font-semibold">From</span>
              <input
                type="date"
                value={fromDate || data?.range.from || ''}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-deep)]"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-[var(--color-deep-muted)] font-semibold">To</span>
              <input
                type="date"
                value={toDate || data?.range.to || ''}
                onChange={(e) => setToDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-deep)]"
              />
            </label>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] font-semibold cursor-pointer hover:opacity-90"
            >
              Apply
            </button>
            {(appliedRange.from || appliedRange.to) && (
              <button
                type="button"
                onClick={handleResetRange}
                className="px-3 py-1.5 rounded-full border border-[var(--color-border)] text-[var(--color-deep-muted)] font-semibold cursor-pointer hover:text-[var(--color-deep)]"
              >
                Reset
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-xs sm:text-sm font-semibold text-[var(--color-accent)]">{error}</p>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="self-start sm:self-auto px-4 py-1.5 rounded-full bg-[var(--color-card)] border border-[var(--color-accent)] text-xs font-semibold text-[var(--color-accent)] cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data ? (
        <div className="space-y-6 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-28 rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)]"
              />
            ))}
          </div>
          <div className="h-64 rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)]" />
        </div>
      ) : !data ? (
        !error ? (
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-10 text-center text-sm text-[var(--color-deep-muted)]">
            No dashboard data returned yet.
          </div>
        ) : null
      ) : (
        <>
          {/* Primary 6 KPI Cards */}
          <section
            aria-label="Key store metrics"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"
          >
            {[
              {
                label: "Today's Net Sales",
                value: fmtMoney(currency, data.kpis.today.netSales),
                sub: `Gross ${fmtMoney(currency, data.kpis.today.grossSales)} · Refunds ${fmtMoney(currency, data.kpis.today.refunds)}`,
                icon: <IndianRupee className="w-5 h-5" />,
                accent: false,
              },
              {
                label: "This Week's Net Sales",
                value: fmtMoney(currency, data.kpis.week.netSales),
                sub: `Gross ${fmtMoney(currency, data.kpis.week.grossSales)} · Refunds ${fmtMoney(currency, data.kpis.week.refunds)}`,
                icon: <TrendingUp className="w-5 h-5" />,
                accent: false,
              },
              {
                label: "This Month's Net Sales",
                value: fmtMoney(currency, data.kpis.month.netSales),
                sub: `Gross ${fmtMoney(currency, data.kpis.month.grossSales)} · Refunds ${fmtMoney(currency, data.kpis.month.refunds)}`,
                icon: <IndianRupee className="w-5 h-5" />,
                accent: false,
              },
              {
                label: 'Total Orders',
                value: data.counts.totalOrders.toLocaleString('en-IN'),
                sub: `${data.summary.ordersInRange.toLocaleString('en-IN')} in selected range`,
                icon: <Package className="w-5 h-5" />,
                accent: false,
              },
              {
                label: 'Total Customers',
                value: data.counts.totalCustomers.toLocaleString('en-IN'),
                sub: 'Registered customer accounts',
                icon: <Users className="w-5 h-5" />,
                accent: false,
              },
              {
                label: 'Total Products',
                value: data.counts.totalProducts.toLocaleString('en-IN'),
                sub: `${data.counts.lowStockProductsCount.toLocaleString('en-IN')} low-stock (≤ 5)`,
                icon: <ShoppingBag className="w-5 h-5" />,
                accent: false,
              },
            ].map((card) => (
              <article
                key={card.label}
                className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 sm:p-5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--color-deep-muted)]">
                    {card.label}
                  </p>
                  <p
                    className={`text-2xl sm:text-[26px] font-bold mt-1 ${
                      card.accent ? 'text-[var(--color-accent)]' : 'text-[var(--color-deep)]'
                    }`}
                  >
                    {card.value}
                  </p>
                  <p className="text-[11px] text-[var(--color-deep-muted)] mt-1">{card.sub}</p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-deep)] flex items-center justify-center shrink-0">
                  {card.icon}
                </div>
              </article>
            ))}
          </section>

          {/* Range Revenue Breakdown: Gross / Refunds / Net */}
          <section
            aria-label="Selected range sales breakdown"
            className="grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            <article className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 sm:p-5">
              <p className="text-xs font-semibold text-[var(--color-deep-muted)]">
                Gross Sales ({data.range.from} to {data.range.to})
              </p>
              <p className="text-2xl font-bold text-[var(--color-deep)] mt-1">
                {fmtMoney(currency, data.summary.grossSales)}
              </p>
              <p className="text-[11px] text-[var(--color-deep-muted)] mt-1">
                Collected payments (pre-refund)
              </p>
            </article>

            <article className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 sm:p-5">
              <p className="text-xs font-semibold text-[var(--color-deep-muted)]">
                Refunds ({data.range.from} to {data.range.to})
              </p>
              <p className="text-2xl font-bold text-[var(--color-accent)] mt-1">
                {fmtMoney(currency, data.summary.refunds)}
              </p>
              <p className="text-[11px] text-[var(--color-deep-muted)] mt-1">
                Refunded &amp; partially refunded amounts
              </p>
            </article>

            <article className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-primary)] p-4 sm:p-5">
              <p className="text-xs font-semibold text-[var(--color-deep-muted)]">
                Net Sales ({data.range.from} to {data.range.to})
              </p>
              <p className="text-2xl font-bold text-[var(--color-deep)] mt-1">
                {fmtMoney(currency, data.summary.netSales)}
              </p>
              <p className="text-[11px] text-[var(--color-deep-muted)] mt-1">
                {data.summary.pendingCodOrders > 0
                  ? `Excludes ${data.summary.pendingCodOrders} pending COD (${fmtMoney(currency, data.summary.pendingCodAmount)})`
                  : 'Excludes cancelled, refunded & pending COD'}
              </p>
            </article>
          </section>

          {/* Status & Stock Counts */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[
              {
                label: 'Pending Orders',
                value: data.counts.pendingOrders,
                icon: <Clock className="w-4 h-4" />,
                accent: false,
              },
              {
                label: 'Delivered Orders',
                value: data.counts.deliveredOrders,
                icon: <CheckCircle2 className="w-4 h-4" />,
                accent: false,
              },
              {
                label: 'Cancelled Orders',
                value: data.counts.cancelledOrders,
                icon: <XCircle className="w-4 h-4" />,
                accent: true,
              },
              {
                label: 'Low-Stock (≤ 5)',
                value: data.counts.lowStockProductsCount,
                icon: <AlertTriangle className="w-4 h-4" />,
                accent: true,
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 flex items-center justify-between gap-2"
              >
                <div>
                  <p className="text-xs font-semibold text-[var(--color-deep-muted)]">
                    {stat.label}
                  </p>
                  <p
                    className={`text-xl sm:text-2xl font-bold mt-0.5 ${
                      stat.accent ? 'text-[var(--color-accent)]' : 'text-[var(--color-deep)]'
                    }`}
                  >
                    {stat.value.toLocaleString('en-IN')}
                  </p>
                </div>
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    stat.accent
                      ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                      : 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                  }`}
                >
                  {stat.icon}
                </span>
              </div>
            ))}
          </section>

          {/* Interactive SVG Sales Trend Chart + Low-Stock Alerts */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <section className="xl:col-span-8 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                    Revenue Trend ({period.charAt(0).toUpperCase() + period.slice(1)})
                  </h2>
                  <p className="text-xs text-[var(--color-deep-muted)]">
                    Hover or select a bar to inspect Gross, Refunds, Net Sales, and Orders.
                  </p>
                </div>

                {activePoint && (
                  <div className="rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] px-3 py-2 text-[11px] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <span className="font-bold text-[var(--color-deep)]">{activePoint.label}</span>
                    <span>
                      Net: <strong>{fmtMoney(currency, activePoint.netSales)}</strong>
                    </span>
                    <span className="text-[var(--color-deep-muted)]">
                      Gross: {fmtMoney(currency, activePoint.grossSales)}
                    </span>
                    <span className="text-[var(--color-accent)]">
                      Refunds: {fmtMoney(currency, activePoint.refunds)}
                    </span>
                    <span className="text-[var(--color-deep-muted)]">
                      {activePoint.orders} {activePoint.orders === 1 ? 'order' : 'orders'}
                    </span>
                  </div>
                )}
              </div>

              {!chartMeta.hasActivity ? (
                <div className="py-12 text-center rounded-xl bg-[var(--color-bg)] text-xs sm:text-sm text-[var(--color-deep-muted)]">
                  No collected sales or orders found between {data.range.from} and {data.range.to}.
                </div>
              ) : (
                <div className="overflow-x-auto pb-1">
                  <svg
                    role="img"
                    aria-label="Interactive sales revenue chart"
                    viewBox={`0 0 ${chartMeta.width} ${chartMeta.height}`}
                    className="w-full h-56 min-w-[520px] block"
                  >
                    {/* Grid lines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                      const y = chartMeta.padTop + chartMeta.innerH * (1 - f);
                      return (
                        <line
                          key={f}
                          x1={0}
                          x2={chartMeta.width}
                          y1={y}
                          y2={y}
                          stroke="var(--color-border)"
                          strokeWidth={1}
                        />
                      );
                    })}

                    {/* Net sales bars */}
                    {chartMeta.pts.map(({ pt, cx, barW, barH, yNet }) => {
                      const isActive = activePoint?.key === pt.key;
                      return (
                        <g
                          key={pt.key}
                          tabIndex={0}
                          role="button"
                          aria-label={`${pt.label}: Net ${fmtMoney(currency, pt.netSales)}, Gross ${fmtMoney(currency, pt.grossSales)}, Refunds ${fmtMoney(currency, pt.refunds)}, ${pt.orders} orders`}
                          onMouseEnter={() => setActivePointKey(pt.key)}
                          onFocus={() => setActivePointKey(pt.key)}
                          onClick={() => setActivePointKey(pt.key)}
                          className="cursor-pointer focus:outline-none"
                        >
                          <rect
                            x={cx - barW / 2}
                            y={yNet}
                            width={barW}
                            height={Math.max(2, barH)}
                            rx={5}
                            fill={isActive ? 'var(--color-deep)' : 'var(--color-primary)'}
                            opacity={pt.netSales > 0 ? 1 : 0.25}
                          />
                          <rect
                            x={cx - Math.max(barW, 24) / 2}
                            y={chartMeta.padTop}
                            width={Math.max(barW, 24)}
                            height={chartMeta.innerH + chartMeta.padBottom}
                            fill="transparent"
                          />
                          <text
                            x={cx}
                            y={chartMeta.height - 10}
                            textAnchor="middle"
                            fontSize={10}
                            fill="var(--color-deep-muted)"
                            fontWeight={isActive ? 700 : 500}
                          >
                            {pt.label}
                          </text>
                        </g>
                      );
                    })}

                    {/* Trend polyline */}
                    <polyline
                      fill="none"
                      stroke="var(--color-accent)"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={chartMeta.polyline}
                      style={{ pointerEvents: 'none' }}
                    />
                    {chartMeta.pts.map(({ pt, cx, yNet }) => (
                      <circle
                        key={`${pt.key}-dot`}
                        cx={cx}
                        cy={yNet}
                        r={activePoint?.key === pt.key ? 4.5 : 3}
                        fill="var(--color-card)"
                        stroke="var(--color-accent)"
                        strokeWidth={2}
                        style={{ pointerEvents: 'none' }}
                      />
                    ))}
                  </svg>
                </div>
              )}
            </section>

            {/* Low-Stock Alerts */}
            <section className="xl:col-span-4 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[var(--color-accent)]" />
                  <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                    Low Stock (≤ 5)
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-xs font-bold">
                  {data.counts.lowStockProductsCount}
                </span>
              </div>

              {data.lowStockProducts.length === 0 ? (
                <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] py-6 text-center">
                  All product variants have more than 5 units in stock.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--color-border)] max-h-64 overflow-y-auto pr-1">
                  {data.lowStockProducts.map((item) => (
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

              <Link
                to="/admin/inventory"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-deep)] hover:text-[var(--color-primary)]"
              >
                <span>Manage Inventory</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </section>
          </div>

          {/* Recent Orders */}
          <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                Recent Orders
              </h2>
              <Link
                to="/admin/orders"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-deep)] hover:text-[var(--color-primary)]"
              >
                <span>View all orders</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {data.recentOrders.length === 0 ? (
              <p className="py-8 text-center text-xs sm:text-sm text-[var(--color-deep-muted)]">
                No orders placed yet.
              </p>
            ) : (
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[600px] text-left border-collapse text-xs sm:text-sm">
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
                    {data.recentOrders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-[var(--color-bg)]/60">
                        <td className="py-3 pr-3 font-semibold text-[var(--color-deep)] whitespace-nowrap">
                          <p>{ord.orderNumber}</p>
                          <p className="text-[11px] font-normal text-[var(--color-deep-muted)]">
                            {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-medium text-[var(--color-deep)]">{ord.customerName}</p>
                          <p className="text-[11px] text-[var(--color-deep-muted)]">
                            {ord.customerMobile}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-xs whitespace-nowrap">
                          <p className="font-medium text-[var(--color-deep)]">
                            {ord.paymentMethod}
                          </p>
                          <p className="text-[11px] text-[var(--color-deep-muted)]">
                            {ord.paymentStatus}
                          </p>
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
                          {fmtMoney(currency, ord.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
