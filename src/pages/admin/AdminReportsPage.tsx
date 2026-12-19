import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Calendar, Download } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import {
  getAllCustomerSummaries,
  getCategories,
  getCoupons,
  getOrders,
  getProducts,
  logAdminActivity,
  STORE_UPDATED_EVENT,
  type CustomerSummary,
} from '@/services';
import type { Category, Coupon, Order, Product } from '@/types/store';
import { downloadCsv } from '@/utils/csvExport';
import { usePageMeta } from '@/utils/usePageMeta';

type RangePreset = 'today' | '7d' | '30d' | 'month' | 'all' | 'custom';
type ReportType =
  | 'sales'
  | 'products'
  | 'categories'
  | 'best-slow'
  | 'customers'
  | 'inventory'
  | 'orders'
  | 'payments'
  | 'coupons';
type SalesGranularity = 'daily' | 'weekly' | 'monthly';

interface ChartBar {
  label: string;
  value: number;
  subLabel?: string;
}

function toYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export const AdminReportsPage: React.FC = () => {
  usePageMeta('Admin — Reports & Analytics', 'Sales, product, category, customer, inventory, payment, and coupon reports.');
  const { settings, showToast } = useStore();
  const currency = settings?.currencySymbol ?? '₹';

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);

  const [rangePreset, setRangePreset] = useState<RangePreset>('30d');
  const [customFrom, setCustomFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return toYmd(d);
  });
  const [customTo, setCustomTo] = useState(() => toYmd(new Date()));
  const [reportType, setReportType] = useState<ReportType>('sales');
  const [granularity, setGranularity] = useState<SalesGranularity>('daily');

  const loadAll = useCallback(async () => {
    const [ords, prods, cats, cpns, custs] = await Promise.all([
      getOrders(),
      getProducts({ includeDisabled: true }),
      getCategories(true),
      getCoupons(true),
      getAllCustomerSummaries(),
    ]);
    setOrders(ords);
    setProducts(prods);
    setCategories(cats);
    setCoupons(cpns);
    setCustomers(custs);
  }, []);

  useEffect(() => {
    void loadAll();
    const onUpdate = () => void loadAll();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadAll]);

  const dateBounds = useMemo(() => {
    const now = new Date();
    const todayStr = toYmd(now);
    if (rangePreset === 'today') return { from: todayStr, to: todayStr };
    if (rangePreset === '7d') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      return { from: toYmd(start), to: todayStr };
    }
    if (rangePreset === '30d') {
      const start = new Date(now);
      start.setDate(now.getDate() - 29);
      return { from: toYmd(start), to: todayStr };
    }
    if (rangePreset === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: toYmd(start), to: todayStr };
    }
    if (rangePreset === 'custom') {
      return { from: customFrom, to: customTo };
    }
    return { from: '', to: '' };
  }, [rangePreset, customFrom, customTo]);

  const ordersInRange = useMemo(() => {
    return orders.filter((o) => {
      const ymd = toYmd(new Date(o.createdAt));
      if (dateBounds.from && ymd < dateBounds.from) return false;
      if (dateBounds.to && ymd > dateBounds.to) return false;
      return true;
    });
  }, [orders, dateBounds]);

  // Exclude Cancelled, Returned, Refunded from revenue
  const revenueOrders = useMemo(
    () =>
      ordersInRange.filter(
        (o) =>
          o.status !== 'Cancelled' &&
          o.status !== 'Returned' &&
          o.status !== 'Refunded'
      ),
    [ordersInRange]
  );

  const excludedOrders = useMemo(
    () =>
      ordersInRange.filter(
        (o) =>
          o.status === 'Cancelled' ||
          o.status === 'Returned' ||
          o.status === 'Refunded'
      ),
    [ordersInRange]
  );

  const netRevenue = useMemo(
    () => revenueOrders.reduce((s, o) => s + o.total, 0),
    [revenueOrders]
  );

  // ── 1. SALES BY DAY / WEEK / MONTH ──────────────────────────────────────────
  const salesRows = useMemo(() => {
    const buckets = new Map<
      string,
      { label: string; orders: number; excluded: number; revenue: number }
    >();

    for (const o of ordersInRange) {
      const d = new Date(o.createdAt);
      let key = '';
      let label = '';
      if (granularity === 'daily') {
        key = toYmd(d);
        label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      } else if (granularity === 'weekly') {
        const weekStart = new Date(d);
        weekStart.setDate(d.getDate() - d.getDay());
        key = toYmd(weekStart);
        label = `Wk ${weekStart.toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
        })}`;
      } else {
        key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      }

      const prev = buckets.get(key) ?? { label, orders: 0, excluded: 0, revenue: 0 };
      const isExcluded =
        o.status === 'Cancelled' || o.status === 'Returned' || o.status === 'Refunded';
      if (isExcluded) {
        prev.excluded += 1;
      } else {
        prev.orders += 1;
        prev.revenue += o.total;
      }
      buckets.set(key, prev);
    }

    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, val]) => val);
  }, [ordersInRange, granularity]);

  // ── 2. PRODUCT-WISE & BEST/SLOW MOVING ──────────────────────────────────────
  const productSalesRows = useMemo(() => {
    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const stats = new Map<string, { units: number; revenue: number }>();

    for (const o of revenueOrders) {
      for (const item of o.items) {
        const prev = stats.get(item.productId) ?? { units: 0, revenue: 0 };
        stats.set(item.productId, {
          units: prev.units + item.quantity,
          revenue: prev.revenue + item.lineTotal,
        });
      }
    }

    return products
      .map((p) => {
        const st = stats.get(p.id) ?? { units: 0, revenue: 0 };
        const stock = p.variants.reduce((sum, v) => sum + Math.max(0, v.stock), 0);
        return {
          id: p.id,
          name: p.name,
          sku: p.sku,
          category: catMap.get(p.categoryId) ?? 'Uncategorized',
          units: st.units,
          revenue: st.revenue,
          stock,
        };
      })
      .sort((a, b) => b.revenue - a.revenue || b.units - a.units);
  }, [products, categories, revenueOrders]);

  // ── 3. CATEGORY-WISE SALES ──────────────────────────────────────────────────
  const categorySalesRows = useMemo(() => {
    const prodCatMap = new Map(products.map((p) => [p.id, p.categoryId]));
    const stats = new Map<string, { units: number; revenue: number }>();

    for (const o of revenueOrders) {
      for (const item of o.items) {
        const catId = prodCatMap.get(item.productId) ?? 'other';
        const prev = stats.get(catId) ?? { units: 0, revenue: 0 };
        stats.set(catId, {
          units: prev.units + item.quantity,
          revenue: prev.revenue + item.lineTotal,
        });
      }
    }

    return categories
      .map((c) => {
        const st = stats.get(c.id) ?? { units: 0, revenue: 0 };
        return {
          name: c.name,
          units: st.units,
          revenue: st.revenue,
          sharePct: netRevenue > 0 ? Math.round((st.revenue / netRevenue) * 100) : 0,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);
  }, [categories, products, revenueOrders, netRevenue]);

  // ── 4. CUSTOMER PURCHASES (WITHIN RANGE) ────────────────────────────────────
  const customerRows = useMemo(() => {
    return customers
      .map((c) => {
        const custOrders = revenueOrders.filter(
          (o) => o.customer.email.toLowerCase() === c.email.toLowerCase()
        );
        const cancelledCount = excludedOrders.filter(
          (o) => o.customer.email.toLowerCase() === c.email.toLowerCase()
        ).length;
        return {
          name: c.name,
          email: c.email,
          mobile: c.mobile,
          orders: custOrders.length,
          cancelled: cancelledCount,
          spent: custOrders.reduce((s, o) => s + o.total, 0),
        };
      })
      .sort((a, b) => b.spent - a.spent);
  }, [customers, revenueOrders, excludedOrders]);

  // ── 5. INVENTORY ROWS ───────────────────────────────────────────────────────
  const inventoryRows = useMemo(() => {
    const rows: Array<{
      variantSku: string;
      product: string;
      colour: string;
      size: string;
      stock: number;
    }> = [];
    for (const p of products) {
      for (const v of p.variants) {
        if (!p.sizes.includes(v.size)) continue;
        rows.push({
          variantSku: v.sku,
          product: p.name,
          colour: v.colour,
          size: p.sizeLabels?.[v.size] || SIZE_DISPLAY_LABELS[v.size],
          stock: Math.max(0, v.stock),
        });
      }
    }
    return rows.sort((a, b) => a.stock - b.stock);
  }, [products]);

  // ── 6. PAYMENTS REPORT ──────────────────────────────────────────────────────
  const paymentRows = useMemo(() => {
    const methods: Array<'UPI' | 'Card' | 'Net Banking' | 'COD'> = [
      'UPI',
      'Card',
      'Net Banking',
      'COD',
    ];
    return methods.map((m) => {
      const valid = revenueOrders.filter((o) => o.paymentMethod === m);
      const refunded = ordersInRange.filter(
        (o) => o.paymentMethod === m && o.paymentStatus === 'Refunded (Simulated)'
      );
      return {
        method: m,
        orders: valid.length,
        volume: valid.reduce((s, o) => s + o.total, 0),
        refundedCount: refunded.length,
        refundedAmount: refunded.reduce(
          (s, o) => s + (o.refundDetails?.amount ?? o.total),
          0
        ),
      };
    });
  }, [revenueOrders, ordersInRange]);

  // ── 7. COUPON USAGE REPORT ──────────────────────────────────────────────────
  const couponRows = useMemo(() => {
    return coupons.map((c) => {
      const matching = revenueOrders.filter(
        (o) => (o.couponCode ?? '').toUpperCase() === c.code.toUpperCase()
      );
      return {
        code: c.code,
        title: c.title,
        type: c.type,
        usesInRange: matching.length,
        totalUses: c.usedCount,
        discountGiven: matching.reduce((s, o) => s + o.discount, 0),
      };
    });
  }, [coupons, revenueOrders]);

  // ── CHART DATA FOR ACTIVE REPORT ────────────────────────────────────────────
  const chartBars: ChartBar[] = useMemo(() => {
    if (reportType === 'sales') {
      return salesRows.map((r) => ({
        label: r.label,
        value: r.revenue,
        subLabel: `${r.orders} ord`,
      }));
    }
    if (reportType === 'products') {
      return productSalesRows.slice(0, 8).map((r) => ({
        label: r.name.slice(0, 14),
        value: r.revenue,
        subLabel: `${r.units} sold`,
      }));
    }
    if (reportType === 'categories') {
      return categorySalesRows.map((r) => ({
        label: r.name.slice(0, 14),
        value: r.revenue,
        subLabel: `${r.sharePct}%`,
      }));
    }
    if (reportType === 'best-slow') {
      return productSalesRows.slice(0, 8).map((r) => ({
        label: r.name.slice(0, 14),
        value: r.units,
        subLabel: `${r.units} units`,
      }));
    }
    if (reportType === 'customers') {
      return customerRows.slice(0, 8).map((r) => ({
        label: r.name.slice(0, 14),
        value: r.spent,
        subLabel: `${r.orders} ord`,
      }));
    }
    if (reportType === 'inventory') {
      const healthy = inventoryRows.filter((r) => r.stock > 5).length;
      const low = inventoryRows.filter((r) => r.stock > 0 && r.stock <= 5).length;
      const oos = inventoryRows.filter((r) => r.stock <= 0).length;
      return [
        { label: 'In Stock (>5)', value: healthy, subLabel: 'variants' },
        { label: 'Low (1–5)', value: low, subLabel: 'variants' },
        { label: 'Out (0)', value: oos, subLabel: 'variants' },
      ];
    }
    if (reportType === 'orders') {
      const counts = new Map<string, number>();
      for (const o of ordersInRange) {
        counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
      }
      return Array.from(counts.entries()).map(([label, value]) => ({
        label,
        value,
        subLabel: 'orders',
      }));
    }
    if (reportType === 'payments') {
      return paymentRows.map((r) => ({
        label: r.method,
        value: r.volume,
        subLabel: `${r.orders} ord`,
      }));
    }
    return couponRows.map((r) => ({
      label: r.code,
      value: r.discountGiven,
      subLabel: `${r.usesInRange} uses`,
    }));
  }, [
    reportType,
    salesRows,
    productSalesRows,
    categorySalesRows,
    customerRows,
    inventoryRows,
    ordersInRange,
    paymentRows,
    couponRows,
  ]);

  const maxBar = Math.max(1, ...chartBars.map((b) => b.value));

  const handleExportActiveCsv = async () => {
    const stamp = toYmd(new Date());
    if (reportType === 'sales') {
      downloadCsv(
        `report-sales-${granularity}-${stamp}.csv`,
        ['Period', 'Valid Orders', 'Excluded (Cancelled/Returned)', 'Net Revenue'],
        salesRows.map((r) => [r.label, r.orders, r.excluded, r.revenue])
      );
    } else if (reportType === 'products' || reportType === 'best-slow') {
      downloadCsv(
        `report-products-${stamp}.csv`,
        ['Product', 'SKU', 'Category', 'Units Sold', 'Revenue', 'Current Stock'],
        productSalesRows.map((r) => [r.name, r.sku, r.category, r.units, r.revenue, r.stock])
      );
    } else if (reportType === 'categories') {
      downloadCsv(
        `report-categories-${stamp}.csv`,
        ['Category', 'Units Sold', 'Revenue', 'Revenue Share %'],
        categorySalesRows.map((r) => [r.name, r.units, r.revenue, r.sharePct])
      );
    } else if (reportType === 'customers') {
      downloadCsv(
        `report-customers-${stamp}.csv`,
        ['Name', 'Email', 'Mobile', 'Valid Orders', 'Cancelled/Returned', 'Total Spent'],
        customerRows.map((r) => [r.name, r.email, r.mobile, r.orders, r.cancelled, r.spent])
      );
    } else if (reportType === 'inventory') {
      downloadCsv(
        `report-inventory-${stamp}.csv`,
        ['Variant SKU', 'Product', 'Colour', 'Size', 'Stock'],
        inventoryRows.map((r) => [r.variantSku, r.product, r.colour, r.size, r.stock])
      );
    } else if (reportType === 'orders') {
      downloadCsv(
        `report-orders-${stamp}.csv`,
        ['Order #', 'Date', 'Customer', 'Payment', 'Status', 'Discount', 'Shipping', 'Total'],
        ordersInRange.map((o) => [
          o.orderNumber,
          toYmd(new Date(o.createdAt)),
          o.customer.name,
          o.paymentMethod,
          o.status,
          o.discount,
          o.shippingCharge,
          o.total,
        ])
      );
    } else if (reportType === 'payments') {
      downloadCsv(
        `report-payments-${stamp}.csv`,
        ['Method', 'Valid Orders', 'Net Volume (Demo)', 'Refunded Count', 'Refunded Amount'],
        paymentRows.map((r) => [r.method, r.orders, r.volume, r.refundedCount, r.refundedAmount])
      );
    } else {
      downloadCsv(
        `report-coupons-${stamp}.csv`,
        ['Code', 'Title', 'Type', 'Uses in Range', 'Total Uses', 'Discount Given'],
        couponRows.map((r) => [
          r.code,
          r.title,
          r.type,
          r.usesInRange,
          r.totalUses,
          r.discountGiven,
        ])
      );
    }

    await logAdminActivity({
      module: 'reports',
      action: 'Exported Report CSV',
      itemChanged: `${reportType} (${rangePreset})`,
    });
    showToast(`Exported ${reportType} report CSV`, 'success');
  };

  const slowMovingRows = useMemo(
    () => [...productSalesRows].sort((a, b) => a.units - b.units || a.revenue - b.revenue),
    [productSalesRows]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Reports &amp; Analytics
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Cancelled, returned, and refunded orders are excluded from net revenue and shown
            separately.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleExportActiveCsv()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Date Range Picker + KPI Strip */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
          {(
            [
              { id: 'today', label: 'Today' },
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
              { id: 'month', label: 'This Month' },
              { id: 'all', label: 'All Time' },
              { id: 'custom', label: 'Custom' },
            ] as Array<{ id: RangePreset; label: string }>
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setRangePreset(p.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                rangePreset === p.id
                  ? 'bg-[var(--color-primary)] text-[var(--color-card)] font-bold'
                  : 'bg-[var(--color-bg)] text-[var(--color-deep)]'
              }`}
            >
              {p.label}
            </button>
          ))}

          {rangePreset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 ml-auto text-xs">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="Report start date"
                className="px-2.5 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
              <span>to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="Report end date"
                className="px-2.5 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)]"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[var(--color-border)]">
          <div className="rounded-xl bg-[var(--color-bg)] p-3.5">
            <p className="text-[11px] font-semibold text-[var(--color-deep-muted)]">
              Net Revenue (Valid Orders)
            </p>
            <p className="text-xl font-bold text-[var(--color-accent)] mt-0.5">
              {currency}
              {netRevenue.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--color-bg)] p-3.5">
            <p className="text-[11px] font-semibold text-[var(--color-deep-muted)]">
              Valid Orders
            </p>
            <p className="text-xl font-bold text-[var(--color-deep)] mt-0.5">
              {revenueOrders.length}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--color-bg)] p-3.5">
            <p className="text-[11px] font-semibold text-[var(--color-deep-muted)]">
              Excluded (Cancelled / Returned)
            </p>
            <p className="text-xl font-bold text-[var(--color-deep)] mt-0.5">
              {excludedOrders.length} ({currency}
              {excludedOrders.reduce((s, o) => s + o.total, 0).toLocaleString('en-IN')})
            </p>
          </div>
          <div className="rounded-xl bg-[var(--color-bg)] p-3.5">
            <p className="text-[11px] font-semibold text-[var(--color-deep-muted)]">
              Avg Order Value
            </p>
            <p className="text-xl font-bold text-[var(--color-deep)] mt-0.5">
              {currency}
              {(revenueOrders.length > 0
                ? Math.round(netRevenue / revenueOrders.length)
                : 0
              ).toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      </div>

      {/* Report Selector Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-2">
        {(
          [
            { id: 'sales', label: 'Sales' },
            { id: 'products', label: 'Product Sales' },
            { id: 'categories', label: 'Category Sales' },
            { id: 'best-slow', label: 'Best vs Slow Movers' },
            { id: 'customers', label: 'Customer Purchases' },
            { id: 'inventory', label: 'Inventory' },
            { id: 'orders', label: 'Orders' },
            { id: 'payments', label: 'Payments' },
            { id: 'coupons', label: 'Coupon Usage' },
          ] as Array<{ id: ReportType; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setReportType(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              reportType === tab.id
                ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                : 'text-[var(--color-deep)] hover:bg-[var(--color-bg)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Lightweight Chart */}
      <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[var(--color-primary)]" />
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              Visual Breakdown
            </h2>
          </div>

          {reportType === 'sales' && (
            <div className="inline-flex rounded-full bg-[var(--color-bg)] p-1 text-xs font-semibold">
              {(['daily', 'weekly', 'monthly'] as SalesGranularity[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGranularity(g)}
                  className={`px-3 py-1 rounded-full capitalize cursor-pointer ${
                    granularity === g
                      ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                      : 'text-[var(--color-deep)]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          )}
        </div>

        {chartBars.length === 0 ? (
          <p className="text-xs text-[var(--color-deep-muted)] py-6 text-center">
            No data in the selected date range.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <div
              className="min-w-[460px] grid gap-3 items-end h-44 pt-5 px-2 border-b border-[var(--color-border)]"
              style={{
                gridTemplateColumns: `repeat(${chartBars.length}, minmax(0, 1fr))`,
              }}
            >
              {chartBars.map((bar, idx) => {
                const heightPct =
                  bar.value > 0
                    ? Math.max(10, Math.round((bar.value / maxBar) * 100))
                    : 4;
                const isCount =
                  reportType === 'best-slow' ||
                  reportType === 'inventory' ||
                  reportType === 'orders';
                return (
                  <div
                    key={`${bar.label}-${idx}`}
                    className="h-full flex flex-col items-center justify-end gap-1"
                  >
                    <span className="text-[10px] font-semibold text-[var(--color-deep-muted)] text-center">
                      {isCount
                        ? bar.value
                        : `${currency}${bar.value.toLocaleString('en-IN')}`}
                    </span>
                    <div
                      className="w-full max-w-[44px] rounded-t-lg bg-[var(--color-primary)]"
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div
              className="min-w-[460px] grid gap-3 pt-2 px-2"
              style={{
                gridTemplateColumns: `repeat(${chartBars.length}, minmax(0, 1fr))`,
              }}
            >
              {chartBars.map((bar, idx) => (
                <div key={`${bar.label}-lbl-${idx}`} className="text-center">
                  <p className="text-[11px] font-semibold truncate">{bar.label}</p>
                  {bar.subLabel && (
                    <p className="text-[10px] text-[var(--color-deep-muted)]">{bar.subLabel}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Report Data Tables */}
      <section className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        <div className="overflow-x-auto">
          {reportType === 'sales' && (
            <table className="w-full min-w-[540px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Period ({granularity})</th>
                  <th className="py-3 px-3 font-semibold">Valid Orders</th>
                  <th className="py-3 px-3 font-semibold">Excluded (Cancel/Return)</th>
                  <th className="py-3 px-4 text-right font-semibold">Net Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {salesRows.map((r) => (
                  <tr key={r.label}>
                    <td className="py-3 px-4 font-semibold">{r.label}</td>
                    <td className="py-3 px-3">{r.orders}</td>
                    <td className="py-3 px-3 text-[var(--color-deep-muted)]">{r.excluded}</td>
                    <td className="py-3 px-4 text-right font-bold text-[var(--color-accent)]">
                      {currency}
                      {r.revenue.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {reportType === 'products' && (
            <table className="w-full min-w-[640px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Product</th>
                  <th className="py-3 px-3 font-semibold">SKU</th>
                  <th className="py-3 px-3 font-semibold">Category</th>
                  <th className="py-3 px-3 font-semibold">Units Sold</th>
                  <th className="py-3 px-3 font-semibold">Stock</th>
                  <th className="py-3 px-4 text-right font-semibold">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {productSalesRows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-semibold">{r.name}</td>
                    <td className="py-2.5 px-3 text-xs">{r.sku}</td>
                    <td className="py-2.5 px-3 text-xs text-[var(--color-deep-muted)]">
                      {r.category}
                    </td>
                    <td className="py-2.5 px-3 font-semibold">{r.units}</td>
                    <td className="py-2.5 px-3">{r.stock}</td>
                    <td className="py-2.5 px-4 text-right font-bold text-[var(--color-accent)]">
                      {currency}
                      {r.revenue.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {reportType === 'categories' && (
            <table className="w-full min-w-[540px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-3 font-semibold">Units Sold</th>
                  <th className="py-3 px-3 font-semibold">Share %</th>
                  <th className="py-3 px-4 text-right font-semibold">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {categorySalesRows.map((r) => (
                  <tr key={r.name}>
                    <td className="py-3 px-4 font-semibold">{r.name}</td>
                    <td className="py-3 px-3">{r.units}</td>
                    <td className="py-3 px-3">{r.sharePct}%</td>
                    <td className="py-3 px-4 text-right font-bold text-[var(--color-accent)]">
                      {currency}
                      {r.revenue.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {reportType === 'best-slow' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--color-border)]">
              <div className="p-4 space-y-2">
                <h3 className="font-display text-xl font-semibold">Best-Selling Products</h3>
                {productSalesRows.slice(0, 6).map((r) => (
                  <div key={r.id} className="flex justify-between text-xs py-1.5 border-b border-[var(--color-border)]">
                    <span className="font-medium">{r.name}</span>
                    <span className="font-bold">
                      {r.units} sold ({currency}
                      {r.revenue.toLocaleString('en-IN')})
                    </span>
                  </div>
                ))}
              </div>
              <div className="p-4 space-y-2">
                <h3 className="font-display text-xl font-semibold">Slow-Moving Products</h3>
                {slowMovingRows.slice(0, 6).map((r) => (
                  <div key={r.id} className="flex justify-between text-xs py-1.5 border-b border-[var(--color-border)]">
                    <span className="font-medium">{r.name}</span>
                    <span className="text-[var(--color-deep-muted)]">
                      {r.units} sold · Stock {r.stock}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {reportType === 'customers' && (
            <table className="w-full min-w-[640px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-3 font-semibold">Mobile</th>
                  <th className="py-3 px-3 font-semibold">Valid Orders</th>
                  <th className="py-3 px-3 font-semibold">Cancelled/Returned</th>
                  <th className="py-3 px-4 text-right font-semibold">Total Spent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {customerRows.map((r) => (
                  <tr key={r.email}>
                    <td className="py-2.5 px-4">
                      <p className="font-semibold">{r.name}</p>
                      <p className="text-[11px] text-[var(--color-deep-muted)]">{r.email}</p>
                    </td>
                    <td className="py-2.5 px-3 text-xs">{r.mobile}</td>
                    <td className="py-2.5 px-3 font-semibold">{r.orders}</td>
                    <td className="py-2.5 px-3 text-[var(--color-deep-muted)]">{r.cancelled}</td>
                    <td className="py-2.5 px-4 text-right font-bold text-[var(--color-accent)]">
                      {currency}
                      {r.spent.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {reportType === 'inventory' && (
            <table className="w-full min-w-[620px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Variant SKU</th>
                  <th className="py-3 px-3 font-semibold">Product</th>
                  <th className="py-3 px-3 font-semibold">Colour / Size</th>
                  <th className="py-3 px-4 text-right font-semibold">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {inventoryRows.map((r) => (
                  <tr key={r.variantSku}>
                    <td className="py-2 px-4 text-xs font-medium">{r.variantSku}</td>
                    <td className="py-2 px-3 font-semibold">{r.product}</td>
                    <td className="py-2 px-3 text-xs">
                      {r.colour} · {r.size}
                    </td>
                    <td
                      className={`py-2 px-4 text-right font-bold ${
                        r.stock <= 5 ? 'text-[var(--color-accent)]' : 'text-[var(--color-deep)]'
                      }`}
                    >
                      {r.stock}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {reportType === 'orders' && (
            <table className="w-full min-w-[680px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Order #</th>
                  <th className="py-3 px-3 font-semibold">Date</th>
                  <th className="py-3 px-3 font-semibold">Customer</th>
                  <th className="py-3 px-3 font-semibold">Payment</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {ordersInRange.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 px-4 font-semibold">{o.orderNumber}</td>
                    <td className="py-2.5 px-3 text-xs">{toYmd(new Date(o.createdAt))}</td>
                    <td className="py-2.5 px-3">{o.customer.name}</td>
                    <td className="py-2.5 px-3 text-xs">{o.paymentMethod}</td>
                    <td className="py-2.5 px-3 text-xs font-semibold">{o.status}</td>
                    <td className="py-2.5 px-4 text-right font-bold text-[var(--color-accent)]">
                      {currency}
                      {o.total.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {reportType === 'payments' && (
            <table className="w-full min-w-[580px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Payment Method (Demo)</th>
                  <th className="py-3 px-3 font-semibold">Valid Orders</th>
                  <th className="py-3 px-3 font-semibold">Refunded Orders</th>
                  <th className="py-3 px-3 font-semibold">Refunded Amount</th>
                  <th className="py-3 px-4 text-right font-semibold">Net Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {paymentRows.map((r) => (
                  <tr key={r.method}>
                    <td className="py-3 px-4 font-semibold">{r.method}</td>
                    <td className="py-3 px-3">{r.orders}</td>
                    <td className="py-3 px-3">{r.refundedCount}</td>
                    <td className="py-3 px-3">
                      {currency}
                      {r.refundedAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-[var(--color-accent)]">
                      {currency}
                      {r.volume.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {reportType === 'coupons' && (
            <table className="w-full min-w-[580px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Code</th>
                  <th className="py-3 px-3 font-semibold">Offer</th>
                  <th className="py-3 px-3 font-semibold">Uses (In Range)</th>
                  <th className="py-3 px-3 font-semibold">All-Time Uses</th>
                  <th className="py-3 px-4 text-right font-semibold">Discount Given</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {couponRows.map((r) => (
                  <tr key={r.code}>
                    <td className="py-3 px-4 font-bold">{r.code}</td>
                    <td className="py-3 px-3 text-xs">{r.title}</td>
                    <td className="py-3 px-3 font-semibold">{r.usesInRange}</td>
                    <td className="py-3 px-3">{r.totalUses}</td>
                    <td className="py-3 px-4 text-right font-bold text-[var(--color-accent)]">
                      {currency}
                      {r.discountGiven.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
};
