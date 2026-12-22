import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileDown,
  FileText,
  Info,
  Printer,
  Save,
  Search,
  Tag,
  Truck,
} from 'lucide-react';
import {
  BulkPrintModal,
  type ShippingPrintDocType,
} from '@/components/admin/ShippingPrintSheets';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import {
  canEditModule,
  getOrders,
  getSettings,
  getShippingSettings,
  hasRealAwb,
  logAdminActivity,
  shiprocketAdapter,
  STORE_UPDATED_EVENT,
  updateShippingSettings,
} from '@/services';
import type { Order, OrderStatus } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

const ALL_ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Returned',
  'Refunded',
];

type PaymentTypeFilter = 'all' | 'Prepaid' | 'COD' | 'UPI' | 'Card' | 'Net Banking';

interface PrintModalState {
  open: boolean;
  docType: ShippingPrintDocType;
  orders: Order[];
  autoAction: 'print' | 'pdf' | null;
}

export const AdminShippingPage: React.FC = () => {
  usePageMeta(
    'Admin — Shipping & Print Labels',
    'Bulk print 4×6 shipping labels, A4 packing slips, download PDFs, and configure shipping rules.'
  );
  const { adminUser } = useAdminAuth();
  const { showToast } = useStore();
  const canEdit = canEditModule(adminUser, 'shipping');

  // Orders & Selection
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentTypeFilter>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Print Modal
  const [printState, setPrintState] = useState<PrintModalState>({
    open: false,
    docType: 'shipping-label',
    orders: [],
    autoAction: null,
  });

  // Shipping Rules Card
  const [rulesOpen, setRulesOpen] = useState(false);
  const [shippingCharge, setShippingCharge] = useState('99');
  const [freeThreshold, setFreeThreshold] = useState('1499');
  const [estimatedDeliveryText, setEstimatedDeliveryText] = useState('');
  const [serviceableLocations, setServiceableLocations] = useState('');
  const [shippingRules, setShippingRules] = useState('');
  const [currency, setCurrency] = useState('₹');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [loadedSettings, loadedShipping, loadedOrders] = await Promise.all([
        getSettings(),
        getShippingSettings().catch(() => null),
        getOrders(),
      ]);
      setShippingCharge(String(loadedShipping?.shippingCharge ?? loadedSettings.shippingCharge));
      setFreeThreshold(
        String(loadedShipping?.freeShippingThreshold ?? loadedSettings.freeShippingThreshold)
      );
      setEstimatedDeliveryText(
        loadedShipping?.estimatedDeliveryText || loadedSettings.estimatedDeliveryText
      );
      setServiceableLocations(
        loadedShipping?.serviceableLocations ||
          loadedSettings.serviceableLocations ||
          'All serviceable Indian PIN codes'
      );
      setShippingRules(
        loadedShipping?.shippingRules ||
          loadedSettings.shippingRules ||
          'Orders dispatch within 24–48 business hours. Free standard shipping applies automatically above the configured threshold.'
      );
      setCurrency(loadedSettings.currencySymbol);
      setOrders(loadedOrders);
      setSelectedIds((prev) => prev.filter((id) => loadedOrders.some((o) => o.id === id)));
    } catch (err) {
      setOrders([]);
      setLoadError(err instanceof Error ? err.message : 'Unable to load shipping orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const onUpdate = () => void loadData();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadData]);

  const filteredOrders = useMemo(() => {
    let list = orders;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.customer.name.toLowerCase().includes(q) ||
          o.customer.mobile.toLowerCase().includes(q) ||
          o.shippingAddress.city.toLowerCase().includes(q) ||
          o.shippingAddress.pinCode.toLowerCase().includes(q) ||
          (o.tracking.awbNumber ?? '').toLowerCase().includes(q)
      );
    }
    if (statusFilter !== 'all') {
      list = list.filter((o) => o.status === statusFilter);
    }
    if (paymentFilter === 'Prepaid') {
      list = list.filter((o) => o.paymentMethod !== 'COD');
    } else if (paymentFilter !== 'all') {
      list = list.filter((o) => o.paymentMethod === paymentFilter);
    }
    if (dateFrom) {
      list = list.filter((o) => o.createdAt.slice(0, 10) >= dateFrom);
    }
    if (dateTo) {
      list = list.filter((o) => o.createdAt.slice(0, 10) <= dateTo);
    }
    return list;
  }, [orders, search, statusFilter, paymentFilter, dateFrom, dateTo]);

  const selectedOrders = useMemo(
    () => orders.filter((o) => selectedIds.includes(o.id)),
    [orders, selectedIds]
  );

  const allVisibleSelected =
    filteredOrders.length > 0 && filteredOrders.every((o) => selectedIds.includes(o.id));

  const toggleSelectAll = () => {
    const visibleIds = filteredOrders.map((o) => o.id);
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openPrintPreview = (
    targetOrders: Order[],
    docType: ShippingPrintDocType,
    autoAction: 'print' | 'pdf' | null = null
  ) => {
    if (targetOrders.length === 0) {
      showToast('Select at least one order first.', 'info');
      return;
    }
    setPrintState({ open: true, docType, orders: targetOrders, autoAction });
  };

  const hasFilters = Boolean(
    search.trim() || statusFilter !== 'all' || paymentFilter !== 'all' || dateFrom || dateTo
  );

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setPaymentFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const chargeNum = Math.max(0, Math.round(Number(shippingCharge) || 0));
    const thresholdNum = Math.max(0, Math.round(Number(freeThreshold) || 0));

    setSaving(true);
    try {
      await updateShippingSettings({
        shippingCharge: chargeNum,
        freeShippingThreshold: thresholdNum,
        estimatedDeliveryText: estimatedDeliveryText.trim() || '3–6 business days',
        serviceableLocations: serviceableLocations.trim(),
        shippingRules: shippingRules.trim(),
      });
      await logAdminActivity({
        module: 'shipping',
        action: 'Updated Shipping Rules',
        itemChanged: `Charge ${currency}${chargeNum}, Free ≥ ${currency}${thresholdNum}`,
      });
      showToast('Shipping rules saved — storefront cart & checkout updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save shipping rules.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header (hidden on print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Shipping &amp; Print Labels
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Print 4×6 inch shipping labels and A4 packing slips for single or multiple real orders.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)] self-start sm:self-auto">
          <Info className="w-3.5 h-3.5 text-[var(--color-deep)]" />
          {shiprocketAdapter.providerName}: {shiprocketAdapter.connected ? 'Connected' : 'Not Connected'}
        </span>
      </div>

      {/* Shiprocket Adapter Placeholder Notice */}
      {!shiprocketAdapter.connected && (
        <div className="no-print rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] px-4 py-3 flex items-start gap-2.5 text-xs text-[var(--color-deep-muted)]">
          <Truck className="w-4 h-4 shrink-0 mt-0.5 text-[var(--color-primary)]" />
          <p>
            <strong className="text-[var(--color-deep)]">
              Shiprocket integration adapter is ready (not connected yet).
            </strong>{' '}
            AWB numbers and barcodes are printed <strong>only</strong> when an order carries a real
            courier AWB. No fake AWB numbers or tracking codes are generated.
          </p>
        </div>
      )}

      {/* Error Banner */}
      {loadError && (
        <div
          role="alert"
          className="no-print rounded-2xl border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-xs sm:text-sm font-semibold text-[var(--color-accent)]">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="self-start sm:self-auto px-4 py-1.5 rounded-full bg-[var(--color-card)] border border-[var(--color-accent)] text-xs font-semibold text-[var(--color-accent)] cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filters & Bulk Print Toolbar */}
      <div className="no-print bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[var(--color-deep-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order ID, name, mobile, city, PIN, AWB…"
              aria-label="Search shipping orders"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
            aria-label="Filter by order status"
            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)]"
          >
            <option value="all">All Statuses</option>
            {ALL_ORDER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value as PaymentTypeFilter)}
            aria-label="Filter by payment type"
            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)]"
          >
            <option value="all">All Payment Types</option>
            <option value="Prepaid">Prepaid (All Online)</option>
            <option value="COD">COD</option>
            <option value="UPI">UPI</option>
            <option value="Card">Card</option>
            <option value="Net Banking">Net Banking</option>
          </select>

          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Filter from date"
              className="w-full px-2 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[11px] text-[var(--color-deep)]"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Filter to date"
              className="w-full px-2 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[11px] text-[var(--color-deep)]"
            />
          </div>
        </div>

        {/* Bulk Action Bar */}
        <div className="pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--color-deep)]">
              {selectedOrders.length} {selectedOrders.length === 1 ? 'order' : 'orders'} selected
            </span>
            {selectedOrders.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-[var(--color-deep-muted)] hover:underline cursor-pointer"
              >
                Clear selection
              </button>
            )}
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-[var(--color-accent)] font-semibold hover:underline cursor-pointer ml-1"
              >
                Clear filters
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={selectedOrders.length === 0}
              onClick={() => openPrintPreview(selectedOrders, 'shipping-label', null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Shipping Label{selectedOrders.length > 1 ? 's' : ''}</span>
            </button>

            <button
              type="button"
              disabled={selectedOrders.length === 0}
              onClick={() => openPrintPreview(selectedOrders, 'packing-slip', null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Print Packing Slip{selectedOrders.length > 1 ? 's' : ''}</span>
            </button>

            <button
              type="button"
              disabled={selectedOrders.length === 0}
              onClick={() => openPrintPreview(selectedOrders, 'shipping-label', 'pdf')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[var(--color-deep)] text-[var(--color-deep)] font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Labels PDF</span>
            </button>

            <button
              type="button"
              disabled={selectedOrders.length === 0}
              onClick={() => openPrintPreview(selectedOrders, 'packing-slip', 'pdf')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[var(--color-border)] text-[var(--color-deep)] font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Slips PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <div className="no-print bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-[var(--color-deep-muted)]">Loading orders…</p>
        ) : loadError && orders.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="font-display text-2xl font-semibold text-[var(--color-accent)]">
              Unable to load orders
            </p>
            <p className="text-xs text-[var(--color-deep-muted)]">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Tag className="w-8 h-8 mx-auto text-[var(--color-deep-muted)]" />
            <p className="text-sm font-semibold text-[var(--color-deep)]">
              No matching orders to print
            </p>
            <p className="text-xs text-[var(--color-deep-muted)]">
              {hasFilters
                ? 'Adjust your status, payment type, date, or search filters.'
                : 'Orders will appear here automatically once placed.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                  <th className="py-3 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all visible orders"
                      className="w-4 h-4 accent-[var(--color-primary)]"
                    />
                  </th>
                  <th className="py-3 px-3 font-semibold">Order ID &amp; Date</th>
                  <th className="py-3 px-3 font-semibold">Customer &amp; Address</th>
                  <th className="py-3 px-3 font-semibold">Items</th>
                  <th className="py-3 px-3 font-semibold">Payment</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-3 font-semibold">AWB</th>
                  <th className="py-3 px-4 text-right font-semibold">Print / PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredOrders.map((ord) => {
                  const isCod = ord.paymentMethod === 'COD';
                  const realAwb = hasRealAwb(ord.tracking.awbNumber);
                  const isChecked = selectedIds.includes(ord.id);

                  return (
                    <tr
                      key={ord.id}
                      className={isChecked ? 'bg-[var(--color-primary-soft)]/60' : 'hover:bg-[var(--color-bg)]/45'}
                    >
                      <td className="py-3 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(ord.id)}
                          aria-label={`Select order ${ord.orderNumber}`}
                          className="w-4 h-4 accent-[var(--color-primary)]"
                        />
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-bold text-[var(--color-deep)]">{ord.orderNumber}</p>
                        <p className="text-[11px] text-[var(--color-deep-muted)]">
                          {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                      </td>

                      <td className="py-3 px-3 max-w-[230px]">
                        <p className="font-semibold text-[var(--color-deep)]">
                          {ord.shippingAddress.fullName || ord.customer.name}
                        </p>
                        <p className="text-[11px] text-[var(--color-deep-muted)]">
                          {ord.shippingAddress.mobile || ord.customer.mobile}
                        </p>
                        <p className="text-[11px] text-[var(--color-deep-muted)] truncate">
                          {ord.shippingAddress.city}, {ord.shippingAddress.state} -{' '}
                          {ord.shippingAddress.pinCode}
                        </p>
                      </td>

                      <td className="py-3 px-3 min-w-[190px] max-w-[250px]">
                        <ul className="space-y-0.5 text-[11px] text-[var(--color-deep-muted)]">
                          {ord.items.slice(0, 2).map((item, idx) => (
                            <li key={`${item.variantSku}-${idx}`} className="truncate">
                              <span className="text-[var(--color-deep)] font-medium">
                                {item.name}
                              </span>{' '}
                              · {SIZE_DISPLAY_LABELS[item.size] ?? item.size}, {item.colour} ×{' '}
                              {item.quantity}
                            </li>
                          ))}
                          {ord.items.length > 2 && (
                            <li className="font-semibold text-[var(--color-deep)]">
                              +{ord.items.length - 2} more
                            </li>
                          )}
                        </ul>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isCod
                              ? 'bg-[var(--color-deep)] text-[var(--color-card)]'
                              : 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                          }`}
                        >
                          {isCod ? 'COD' : 'Prepaid'}
                        </span>
                        <p className="text-[11px] text-[var(--color-deep-muted)] mt-0.5">
                          {isCod
                            ? `Collect ${currency}${ord.total.toLocaleString('en-IN')}`
                            : ord.paymentMethod}
                        </p>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[10px] font-bold text-[var(--color-deep)]">
                          {ord.status}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-[11px]">
                        {realAwb ? (
                          <div>
                            <p className="font-mono font-semibold text-[var(--color-deep)]">
                              {ord.tracking.awbNumber.trim()}
                            </p>
                            <p className="text-[10px] text-[var(--color-deep-muted)]">
                              {ord.tracking.courierName}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[var(--color-deep-muted)]">Not assigned</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPrintPreview([ord], 'shipping-label', null)}
                            className="px-2.5 py-1 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-[11px] font-bold cursor-pointer"
                          >
                            Label
                          </button>
                          <button
                            type="button"
                            onClick={() => openPrintPreview([ord], 'packing-slip', null)}
                            className="px-2.5 py-1 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-[11px] font-bold cursor-pointer"
                          >
                            Slip
                          </button>
                          <button
                            type="button"
                            onClick={() => openPrintPreview([ord], 'shipping-label', 'pdf')}
                            aria-label={`Download shipping label PDF for ${ord.orderNumber}`}
                            className="px-2.5 py-1 rounded-full border border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-deep)] hover:border-[var(--color-primary)] cursor-pointer"
                          >
                            PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Collapsible Storefront Shipping Rules */}
      <section className="no-print bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        <button
          type="button"
          onClick={() => setRulesOpen((prev) => !prev)}
          aria-expanded={rulesOpen}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[var(--color-bg)]/50 cursor-pointer"
        >
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--color-deep)]">
              Storefront Shipping Rules
            </h2>
            <p className="text-xs text-[var(--color-deep-muted)]">
              Standard charge: {currency}
              {shippingCharge} · Free shipping ≥ {currency}
              {freeThreshold}
            </p>
          </div>
          {rulesOpen ? (
            <ChevronUp className="w-4 h-4 text-[var(--color-deep-muted)] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--color-deep-muted)] shrink-0" />
          )}
        </button>

        {rulesOpen && (
          <form
            onSubmit={(e) => void handleSaveRules(e)}
            className="px-5 pb-5 pt-2 border-t border-[var(--color-border)] space-y-4"
          >
            {!canEdit && (
              <p className="rounded-xl bg-[var(--color-primary-soft)] px-3 py-2 text-xs font-semibold text-[var(--color-deep)]">
                View-only permission: shipping rules cannot be edited.
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Standard Shipping Charge ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={shippingCharge}
                  onChange={(e) => setShippingCharge(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Free-Shipping Threshold ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={freeThreshold}
                  onChange={(e) => setFreeThreshold(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Estimated Delivery Text</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={estimatedDeliveryText}
                  onChange={(e) => setEstimatedDeliveryText(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Delivery Locations</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={serviceableLocations}
                  onChange={(e) => setServiceableLocations(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Shipping Rules &amp; Notes</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={shippingRules}
                  onChange={(e) => setShippingRules(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
                />
              </div>
            </div>

            {canEdit && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving…' : 'Save Shipping Rules'}</span>
                </button>
              </div>
            )}
          </form>
        )}
      </section>

      {/* Bulk / Single Separate Print Layout Modal */}
      <BulkPrintModal
        open={printState.open}
        orders={printState.orders}
        docType={printState.docType}
        autoAction={printState.autoAction}
        onClose={() => setPrintState((prev) => ({ ...prev, open: false, autoAction: null }))}
      />
    </div>
  );
};
