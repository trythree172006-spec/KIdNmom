import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Info,
  Package,
  Printer,
  RotateCcw,
  Search,
  Tag,
  Truck,
  XCircle,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { OrderPrintModal, type PrintDocType } from '@/components/admin/OrderPrintModal';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import {
  assignCourierAndGenerateAwb,
  canEditModule,
  exportOrdersCsvFromApi,
  getAdminReturns,
  getAllowedNextOrderStatuses,
  getOrders,
  logAdminActivity,
  scheduleOrderPickup,
  SIMULATED_SHIPROCKET_COURIERS,
  STORE_UPDATED_EVENT,
  updateOrderStatus,
  updateReturnRequestStatus,
} from '@/services';
import type { Order, OrderStatus, PaymentMethod, ReturnExchangeRequest } from '@/types/store';
import { downloadCsv } from '@/utils/csvExport';
import { usePageMeta } from '@/utils/usePageMeta';

type OrdersPageTab = 'orders' | 'returns';
type ReturnFilterType = 'all' | 'returns' | 'cancellations';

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

export const AdminOrdersPage: React.FC = () => {
  usePageMeta(
    'Admin — Orders & Dispatch',
    'Process orders, print packing slips & demo invoices, manage Shiprocket demo AWB & returns.'
  );
  const { adminUser } = useAdminAuth();
  const { settings, showToast } = useStore();
  const currency = settings?.currencySymbol ?? '₹';
  const canEdit = canEditModule(adminUser, 'orders');

  const [orders, setOrders] = useState<Order[]>([]);
  const [returnOrders, setReturnOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pageTab, setPageTab] = useState<OrdersPageTab>('orders');

  // Orders filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentMethod>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Selected order & actions
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(null);
  const [reasonMode, setReasonMode] = useState<'reject' | 'cancel' | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [courierChoice, setCourierChoice] = useState(SIMULATED_SHIPROCKET_COURIERS[0]);

  // Print modal
  const [printState, setPrintState] = useState<{ open: boolean; doc: PrintDocType }>({
    open: false,
    doc: 'packing-slip',
  });

  // Returns tab state
  const [returnFilter, setReturnFilter] = useState<ReturnFilterType>('all');
  const [returnNotes, setReturnNotes] = useState<Record<string, string>>({});
  const [refundInputs, setRefundInputs] = useState<Record<string, string>>({});

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [data, retData] = await Promise.all([getOrders(), getAdminReturns()]);
      setOrders(data);
      setReturnOrders(retData);
      setSelectedOrderNumber((prev) =>
        prev && data.some((o) => o.orderNumber === prev)
          ? prev
          : data[0]?.orderNumber ?? null
      );
    } catch (err) {
      setOrders([]);
      setReturnOrders([]);
      setLoadError(err instanceof Error ? err.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
    const onUpdate = () => void loadOrders();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => {
      window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
    };
  }, [loadOrders]);

  const newOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'Pending').length,
    [orders]
  );

  const pendingReturnsCount = useMemo(
    () => orders.filter((o) => o.returnRequest?.status === 'Requested').length,
    [orders]
  );

  const filteredOrders = useMemo(() => {
    let list = [...orders];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.customer.name.toLowerCase().includes(q) ||
          o.customer.mobile.toLowerCase().includes(q)
      );
    }

    if (statusFilter !== 'all') {
      list = list.filter((o) => o.status === statusFilter);
    }

    if (paymentFilter !== 'all') {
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

  const selectedOrder = useMemo(
    () => orders.find((o) => o.orderNumber === selectedOrderNumber) ?? null,
    [orders, selectedOrderNumber]
  );

  useEffect(() => {
    if (selectedOrder) {
      setCourierChoice(
        SIMULATED_SHIPROCKET_COURIERS.includes(selectedOrder.tracking.courierName)
          ? selectedOrder.tracking.courierName
          : SIMULATED_SHIPROCKET_COURIERS[0]
      );
    }
    setReasonMode(null);
    setReasonText('');
    setReasonError(null);
    setConfirmCancelOpen(false);
  }, [selectedOrder?.orderNumber]);

  const handleStatusChange = async (
    order: Order,
    nextStatus: OrderStatus,
    note?: string,
    isRejection = false
  ) => {
    if (!canEdit) return;
    try {
      await updateOrderStatus(order.orderNumber, nextStatus, note, {
        rejectionReason: isRejection ? note : undefined,
      });
      await logAdminActivity({
        module: 'orders',
        action: isRejection
          ? 'Rejected Order'
          : nextStatus === 'Cancelled'
          ? 'Cancelled Order'
          : 'Updated Order Status',
        itemChanged: `${order.orderNumber} → ${nextStatus}${note ? ` (${note})` : ''}`,
      });
      showToast(
        nextStatus === 'Cancelled'
          ? `${order.orderNumber} cancelled & stock restored`
          : `${order.orderNumber} updated to ${nextStatus}`,
        nextStatus === 'Cancelled' ? 'info' : 'success'
      );
      setReasonMode(null);
      setReasonText('');
      setReasonError(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  const handleConfirmReasonAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !reasonMode) return;
    if (reasonText.trim().length < 4) {
      setReasonError('Please enter a reason (at least 4 characters).');
      return;
    }
    setReasonError(null);
    setConfirmCancelOpen(true);
  };

  const handleExecuteConfirmedCancel = async () => {
    if (!selectedOrder || !reasonMode) return;
    setConfirmCancelOpen(false);
    await handleStatusChange(
      selectedOrder,
      'Cancelled',
      reasonText.trim(),
      reasonMode === 'reject'
    );
  };

  const handleGenerateAwb = async () => {
    if (!canEdit || !selectedOrder) return;
    try {
      const updated = await assignCourierAndGenerateAwb(
        selectedOrder.orderNumber,
        courierChoice
      );
      await logAdminActivity({
        module: 'orders',
        action: 'Generated Demo AWB',
        itemChanged: `${selectedOrder.orderNumber} → ${updated.tracking.awbNumber}`,
      });
      showToast(`Generated Demo AWB: ${updated.tracking.awbNumber}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate AWB', 'error');
    }
  };

  const handleSchedulePickup = async () => {
    if (!canEdit || !selectedOrder) return;
    try {
      await scheduleOrderPickup(selectedOrder.orderNumber);
      await logAdminActivity({
        module: 'orders',
        action: 'Scheduled Demo Pickup',
        itemChanged: `${selectedOrder.orderNumber} (${selectedOrder.tracking.awbNumber})`,
      });
      showToast('Simulated courier pickup scheduled', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not schedule pickup', 'error');
    }
  };

  const handleDownloadOrderCsv = async (order: Order) => {
    const headers = [
      'Order Number',
      'Date',
      'Status',
      'Customer Name',
      'Mobile',
      'Email',
      'Complete Address',
      'Item Name',
      'Variant SKU',
      'Colour',
      'Size',
      'Qty',
      'Unit Price',
      'Line Total',
      'Discount',
      'Coupon',
      'Shipping',
      'Order Total',
      'Payment Method',
      'Payment Status (Demo)',
      'Courier',
      'AWB',
    ];
    const rows = order.items.map((item) => [
      order.orderNumber,
      new Date(order.createdAt).toISOString().slice(0, 10),
      order.status,
      order.customer.name,
      order.customer.mobile,
      order.customer.email,
      order.shippingAddress.formatted,
      item.name,
      item.variantSku,
      item.colour,
      item.size,
      item.quantity,
      item.unitPrice,
      item.lineTotal,
      order.discount,
      order.couponCode ?? '',
      order.shippingCharge,
      order.total,
      order.paymentMethod,
      order.paymentStatus,
      order.tracking.courierName,
      order.tracking.awbNumber,
    ]);
    downloadCsv(`${order.orderNumber}-details.csv`, headers, rows);
    await logAdminActivity({
      module: 'orders',
      action: 'Downloaded Order CSV',
      itemChanged: order.orderNumber,
    });
    showToast(`Downloaded CSV for ${order.orderNumber}`, 'success');
  };

  // Returns & Exchanges list
  const returnAndCancelRows = useMemo(() => {
    return returnOrders.filter((o) => {
      if (returnFilter === 'returns') return Boolean(o.returnRequest);
      if (returnFilter === 'cancellations') return o.status === 'Cancelled';
      return Boolean(o.returnRequest) || o.status === 'Cancelled';
    });
  }, [returnOrders, returnFilter]);

  const handleExportAllOrdersCsv = async () => {
    try {
      await exportOrdersCsvFromApi({
        search: search.trim() || undefined,
        status: statusFilter,
        paymentMethod: paymentFilter,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      showToast('Exported orders CSV from server', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to export orders CSV.', 'error');
    }
  };

  const handleReturnTransition = async (
    order: Order,
    nextStatus: ReturnExchangeRequest['status']
  ) => {
    if (!canEdit) return;
    const note = returnNotes[order.orderNumber] ?? '';
    const rawRefund = refundInputs[order.orderNumber];
    const refundAmt = rawRefund ? Number(rawRefund) : order.total;

    try {
      await updateReturnRequestStatus(order.orderNumber, nextStatus, {
        adminNote: note,
        refundAmount: refundAmt,
      });
      await logAdminActivity({
        module: 'orders',
        action: `Return/Exchange → ${nextStatus}`,
        itemChanged: `${order.orderNumber} (${order.returnRequest?.type ?? 'Return'})`,
      });
      showToast(`${order.orderNumber}: Return marked ${nextStatus}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Return update failed', 'error');
    }
  };

  const allowedNext = selectedOrder
    ? getAllowedNextOrderStatuses(selectedOrder.status)
    : [];

  return (
    <div className="space-y-6">
      {/* Header & Main Tabs */}
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Orders, Dispatch &amp; Returns
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Process storefront orders, print packing slips &amp; demo invoices, and manage returns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportAllOrdersCsv()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[var(--color-deep)] text-xs font-semibold text-[var(--color-deep)] hover:bg-[var(--color-bg)] transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setPageTab('orders')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
              pageTab === 'orders'
                ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                : 'bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)]'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Orders ({orders.length})</span>
            {newOrdersCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--color-accent)] text-[var(--color-card)] text-[10px] font-bold">
                {newOrdersCount} New
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setPageTab('returns')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
              pageTab === 'returns'
                ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                : 'bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)]'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Returns &amp; Exchanges</span>
            {pendingReturnsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--color-accent)] text-[var(--color-card)] text-[10px] font-bold">
                {pendingReturnsCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {!canEdit && (
        <div className="no-print rounded-2xl bg-[var(--color-primary-soft)] border border-[var(--color-primary)] px-4 py-3 text-xs font-semibold text-[var(--color-deep)]">
          View-only permission: you can view order details and print slips, but status &amp; return
          changes are restricted.
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="no-print rounded-2xl border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-xs sm:text-sm font-semibold text-[var(--color-accent)]">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadOrders()}
            className="self-start sm:self-auto px-4 py-1.5 rounded-full bg-[var(--color-card)] border border-[var(--color-accent)] text-xs font-semibold text-[var(--color-accent)] cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* TAB 1: ORDERS & DISPATCH */}
      {pageTab === 'orders' && (
        <div className="no-print space-y-5">
          {/* Filters */}
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative lg:col-span-2">
                <Search className="w-4 h-4 text-[var(--color-deep-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search order #, customer name or mobile…"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
                aria-label="Filter by order status"
                className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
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
                onChange={(e) => setPaymentFilter(e.target.value as 'all' | PaymentMethod)}
                aria-label="Filter by payment method"
                className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
              >
                <option value="all">All Payments</option>
                <option value="UPI">UPI</option>
                <option value="Card">Card</option>
                <option value="Net Banking">Net Banking</option>
                <option value="COD">COD</option>
              </select>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  aria-label="Filter from date"
                  className="w-full px-2 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[11px]"
                />
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  aria-label="Filter to date"
                  className="w-full px-2 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[11px]"
                />
              </div>
            </div>

            {newOrdersCount > 0 && (
              <div className="flex items-center justify-between pt-2 border-t border-[var(--color-border)] text-xs">
                <span className="font-semibold text-[var(--color-accent)]">
                  {newOrdersCount} new {newOrdersCount === 1 ? 'order' : 'orders'} awaiting acceptance
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setStatusFilter((prev) => (prev === 'Pending' ? 'all' : 'Pending'))
                  }
                  className="px-3 py-1 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-bold cursor-pointer"
                >
                  {statusFilter === 'Pending' ? 'Show All Orders' : 'Filter New Orders'}
                </button>
              </div>
            )}
          </div>

          {/* Orders Full-Width Table + Selected Order Detail */}
          <div className="space-y-6">
            {/* Full-Width Orders List */}
            <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
              {loading ? (
                <p className="p-6 text-sm text-[var(--color-deep-muted)]">Loading orders…</p>
              ) : filteredOrders.length === 0 ? (
                <p className="p-8 text-center text-sm text-[var(--color-deep-muted)]">
                  No orders match your current filters.
                </p>
              ) : (
                <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                  <table className="w-full min-w-[1040px] text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                        <th className="py-3 px-3 font-semibold">Order ID</th>
                        <th className="py-3 px-3 font-semibold">Customer</th>
                        <th className="py-3 px-3 font-semibold">Date</th>
                        <th className="py-3 px-3 font-semibold">Items</th>
                        <th className="py-3 px-3 text-right font-semibold">Total</th>
                        <th className="py-3 px-3 font-semibold">Payment</th>
                        <th className="py-3 px-3 font-semibold">Order Status</th>
                        <th className="py-3 px-3 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {filteredOrders.map((ord) => {
                        const isSelected = ord.orderNumber === selectedOrder?.orderNumber;
                        return (
                          <tr
                            key={ord.id}
                            onClick={() => setSelectedOrderNumber(ord.orderNumber)}
                            className={`cursor-pointer transition ${
                              isSelected
                                ? 'bg-[var(--color-primary-soft)]'
                                : 'hover:bg-[var(--color-bg)]/60'
                            }`}
                          >
                            <td className="py-3 px-3 whitespace-nowrap font-bold text-[var(--color-deep)]">
                              {ord.orderNumber}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <p className="font-semibold text-[var(--color-deep)]">
                                {ord.customer.name}
                              </p>
                              <p className="text-[11px] text-[var(--color-deep-muted)]">
                                {ord.customer.mobile}
                              </p>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap text-[var(--color-deep-muted)]">
                              <p>
                                {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </p>
                              <p className="text-[11px]">
                                {new Date(ord.createdAt).toLocaleTimeString('en-IN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                            </td>
                            <td className="py-3 px-3 min-w-[220px] max-w-[300px]">
                              <ul className="space-y-0.5 text-[11px] text-[var(--color-deep-muted)]">
                                {ord.items.slice(0, 3).map((item, idx) => (
                                  <li key={`${item.variantSku}-${idx}`} className="truncate">
                                    <span className="font-medium text-[var(--color-deep)]">
                                      {item.name}
                                    </span>{' '}
                                    · {item.colour}, {SIZE_DISPLAY_LABELS[item.size] ?? item.size} ×{' '}
                                    {item.quantity}
                                  </li>
                                ))}
                                {ord.items.length > 3 && (
                                  <li className="font-semibold text-[var(--color-deep)]">
                                    +{ord.items.length - 3} more item(s)
                                  </li>
                                )}
                              </ul>
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-[var(--color-accent)] whitespace-nowrap">
                              {currency}
                              {ord.total.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <p className="font-semibold text-[var(--color-deep)]">
                                {ord.paymentMethod}
                              </p>
                              <span
                                className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  ord.paymentStatus === 'Paid'
                                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                                    : ord.paymentStatus === 'Failed' ||
                                      ord.paymentStatus === 'Refunded'
                                    ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                                    : 'bg-[var(--color-bg)] text-[var(--color-deep-muted)] border border-[var(--color-border)]'
                                }`}
                              >
                                {ord.paymentStatus}
                              </span>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                  ord.status === 'Pending' ||
                                  ord.status === 'Cancelled' ||
                                  ord.status === 'Refunded' ||
                                  ord.status === 'Returned'
                                    ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                                    : 'bg-[var(--color-bg)] text-[var(--color-deep)] border border-[var(--color-border)]'
                                }`}
                              >
                                {ord.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedOrderNumber(ord.orderNumber);
                                }}
                                className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                                  isSelected
                                    ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                                    : 'border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-deep)] hover:border-[var(--color-primary)]'
                                }`}
                              >
                                {isSelected ? 'Selected' : 'Manage'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Selected Order Detail */}
            <div>
              {!selectedOrder ? (
                <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-10 text-center text-sm text-[var(--color-deep-muted)]">
                  Select an order from the list to inspect details, print slips, and update dispatch.
                </div>
              ) : (
                <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-6">
                  {/* Order Top Header & Print / CSV Controls */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--color-border)]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)]">
                          {selectedOrder.orderNumber}
                        </h2>
                        <span className="px-3 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-bold text-[var(--color-deep)]">
                          {selectedOrder.status}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-deep-muted)] mt-1">
                        Placed on{' '}
                        {new Date(selectedOrder.createdAt).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {selectedOrder.paymentMethod} ({selectedOrder.paymentStatus})
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPrintState({ open: true, doc: 'packing-slip' })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary)] cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Packing Slip</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintState({ open: true, doc: 'invoice' })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary)] cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Demo Invoice</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintState({ open: true, doc: 'shipping-label' })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary)] cursor-pointer"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>Label</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadOrderCsv(selectedOrder)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary)] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>CSV</span>
                      </button>
                    </div>
                  </div>

                  {/* Status Processing Controls */}
                  {canEdit && (
                    <div className="rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-deep)]">
                          Order Processing Actions
                        </span>
                        <span className="text-[11px] text-[var(--color-deep-muted)]">
                          Flow enforced — invalid status jumps are blocked
                        </span>
                      </div>

                      {/* Linear Flow Indicator */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                        {(
                          [
                            'Pending',
                            'Confirmed',
                            'Processing',
                            'Packed',
                            'Shipped',
                            'Out for Delivery',
                            'Delivered',
                          ] as OrderStatus[]
                        ).map((step, idx, arr) => {
                          const currentIdx = arr.indexOf(selectedOrder.status);
                          const isCurrent = step === selectedOrder.status;
                          const isPast = currentIdx !== -1 && idx < currentIdx;
                          return (
                            <React.Fragment key={step}>
                              <span
                                className={`px-2 py-0.5 rounded-full ${
                                  isCurrent
                                    ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                                    : isPast
                                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                                    : 'bg-[var(--color-card)] text-[var(--color-deep-muted)] border border-[var(--color-border)]'
                                }`}
                              >
                                {step}
                              </span>
                              {idx < arr.length - 1 && (
                                <span className="text-[var(--color-deep-muted)]">→</span>
                              )}
                            </React.Fragment>
                          );
                        })}
                        {(selectedOrder.status === 'Cancelled' ||
                          selectedOrder.status === 'Returned' ||
                          selectedOrder.status === 'Refunded') && (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                            {selectedOrder.status}
                          </span>
                        )}
                      </div>

                      {selectedOrder.status === 'Pending' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void handleStatusChange(
                                selectedOrder,
                                'Confirmed',
                                'Order accepted by admin'
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Accept Order</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReasonMode('reject');
                              setReasonError(null);
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[var(--color-accent)] text-[var(--color-accent)] text-xs font-bold hover:bg-[var(--color-accent-soft)] cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject Order</span>
                          </button>
                        </div>
                      ) : allowedNext.length === 0 ? (
                        <p className="text-xs text-[var(--color-deep-muted)]">
                          Order is in terminal status ({selectedOrder.status}). No further status
                          changes available.
                        </p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          {allowedNext
                            .filter((st) => st !== 'Cancelled')
                            .map((nextSt) => {
                              const isReturnOrRefund =
                                nextSt === 'Returned' || nextSt === 'Refunded';
                              return (
                                <button
                                  key={nextSt}
                                  type="button"
                                  onClick={() => void handleStatusChange(selectedOrder, nextSt)}
                                  className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer ${
                                    isReturnOrRefund
                                      ? 'border border-[var(--color-deep)] bg-[var(--color-card)] text-[var(--color-deep)] hover:bg-[var(--color-primary-soft)]'
                                      : 'bg-[var(--color-primary)] text-[var(--color-card)] hover:bg-[var(--color-primary-hover)]'
                                  }`}
                                >
                                  Mark {nextSt}
                                </button>
                              );
                            })}

                          {allowedNext.includes('Cancelled') && (
                            <button
                              type="button"
                              onClick={() => {
                                setReasonMode('cancel');
                                setReasonError(null);
                              }}
                              className="px-4 py-2 rounded-full border border-[var(--color-accent)] text-[var(--color-accent)] text-xs font-bold hover:bg-[var(--color-accent-soft)] cursor-pointer"
                            >
                              Cancel Order (Restore Stock)
                            </button>
                          )}
                        </div>
                      )}

                      {reasonMode && (
                        <form
                          onSubmit={handleConfirmReasonAction}
                          className="pt-2 border-t border-[var(--color-border)] space-y-2"
                        >
                          <label className="block text-xs font-semibold text-[var(--color-accent)]">
                            Mandatory Reason to {reasonMode === 'reject' ? 'Reject' : 'Cancel'} Order *
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={reasonText}
                              onChange={(e) => setReasonText(e.target.value)}
                              placeholder="Enter reason (stock will restore automatically)…"
                              className="flex-1 px-3 py-2 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)] text-xs sm:text-sm"
                            />
                            <button
                              type="submit"
                              className="px-4 py-2 rounded-full bg-[var(--color-accent)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                            >
                              Review &amp; {reasonMode === 'reject' ? 'Reject' : 'Cancel'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReasonMode(null);
                                setReasonError(null);
                              }}
                              className="px-3 py-2 rounded-full border border-[var(--color-border)] text-xs font-semibold cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </div>
                          {reasonError && (
                            <p className="text-xs font-semibold text-[var(--color-accent)]">
                              {reasonError}
                            </p>
                          )}
                        </form>
                      )}
                    </div>
                  )}

                  {/* Customer & Complete Separated Address */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="rounded-xl bg-[var(--color-bg)] p-4 space-y-1.5">
                      <p className="font-bold uppercase tracking-wider text-[11px] text-[var(--color-deep-muted)]">
                        Customer Details
                      </p>
                      <p className="text-sm font-semibold text-[var(--color-deep)]">
                        {selectedOrder.customer.name}
                      </p>
                      <p>Mobile: {selectedOrder.customer.mobile}</p>
                      <p className="break-all">Email: {selectedOrder.customer.email}</p>
                      {selectedOrder.cancellationReason && (
                        <p className="text-[var(--color-accent)] font-semibold pt-1">
                          Cancel/Reject Reason: {selectedOrder.cancellationReason}
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl bg-[var(--color-bg)] p-4 space-y-1">
                      <p className="font-bold uppercase tracking-wider text-[11px] text-[var(--color-deep-muted)] mb-1">
                        Complete Delivery Address (All Fields)
                      </p>
                      <p>
                        <strong>House / Flat:</strong> {selectedOrder.shippingAddress.houseFlat}
                      </p>
                      <p>
                        <strong>Street &amp; Area:</strong> {selectedOrder.shippingAddress.streetArea}
                      </p>
                      <p>
                        <strong>Landmark:</strong>{' '}
                        {selectedOrder.shippingAddress.landmark || '—'}
                      </p>
                      <p>
                        <strong>City:</strong> {selectedOrder.shippingAddress.city} ·{' '}
                        <strong>District:</strong> {selectedOrder.shippingAddress.district}
                      </p>
                      <p>
                        <strong>State:</strong> {selectedOrder.shippingAddress.state} ·{' '}
                        <strong>PIN:</strong> {selectedOrder.shippingAddress.pinCode} ·{' '}
                        <strong>Country:</strong> {selectedOrder.shippingAddress.country}
                      </p>
                    </div>
                  </div>

                  {/* Items & Totals */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-deep-muted)]">
                      Order Items
                    </h3>
                    <div className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-xl px-4">
                      {selectedOrder.items.map((item) => (
                        <div key={item.variantSku} className="py-3 flex items-center gap-3 text-xs">
                          <img
                            src={item.image}
                            alt={item.name}
                            className="w-11 aspect-[3/4] rounded-lg object-cover bg-[var(--color-bg)] shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-[var(--color-deep)]">{item.name}</p>
                            <p className="text-[11px] text-[var(--color-deep-muted)]">
                              {item.colour} · {SIZE_DISPLAY_LABELS[item.size] ?? item.size} · SKU{' '}
                              {item.variantSku} · Qty {item.quantity} × {currency}
                              {item.unitPrice.toLocaleString('en-IN')}
                            </p>
                          </div>
                          <p className="font-bold text-[var(--color-deep)]">
                            {currency}
                            {item.lineTotal.toLocaleString('en-IN')}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap justify-between gap-2 text-xs bg-[var(--color-bg)] rounded-xl p-3.5">
                      <span>
                        Subtotal: <strong>{currency}{selectedOrder.subtotal.toLocaleString('en-IN')}</strong>
                      </span>
                      <span>
                        Discount{selectedOrder.couponCode ? ` (${selectedOrder.couponCode})` : ''}:{' '}
                        <strong>-{currency}{selectedOrder.discount.toLocaleString('en-IN')}</strong>
                      </span>
                      <span>
                        Shipping:{' '}
                        <strong>
                          {selectedOrder.shippingCharge === 0
                            ? 'FREE'
                            : `${currency}${selectedOrder.shippingCharge.toLocaleString('en-IN')}`}
                        </strong>
                      </span>
                      <span className="text-sm font-bold text-[var(--color-accent)]">
                        Total: {currency}{selectedOrder.total.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {/* Shipping & Courier Section (Shiprocket Demo) */}
                  <div className="rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Truck className="w-4 h-4 text-[var(--color-primary)]" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-deep)]">
                          Shipping &amp; Courier
                        </h3>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[10px] font-semibold text-[var(--color-deep)]">
                        <Info className="w-3 h-3" />
                        Demo: Shiprocket is connected in Phase 5
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-[var(--color-bg)] rounded-xl p-3">
                      <div>
                        <p className="text-[var(--color-deep-muted)]">Courier</p>
                        <p className="font-semibold">{selectedOrder.tracking.courierName}</p>
                      </div>
                      <div>
                        <p className="text-[var(--color-deep-muted)]">AWB Number</p>
                        <p className="font-bold">{selectedOrder.tracking.awbNumber}</p>
                      </div>
                      <div>
                        <p className="text-[var(--color-deep-muted)]">Pickup Status</p>
                        <p className="font-semibold">{selectedOrder.tracking.pickupStatus}</p>
                      </div>
                    </div>

                    {canEdit &&
                      selectedOrder.status !== 'Cancelled' &&
                      selectedOrder.status !== 'Refunded' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <select
                            value={courierChoice}
                            onChange={(e) => setCourierChoice(e.target.value)}
                            aria-label="Choose simulated Shiprocket courier"
                            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs font-medium"
                          >
                            {SIMULATED_SHIPROCKET_COURIERS.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => void handleGenerateAwb()}
                            className="px-3.5 py-2 rounded-full border border-[var(--color-deep)] text-xs font-semibold hover:bg-[var(--color-bg)] cursor-pointer"
                          >
                            Generate AWB
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleSchedulePickup()}
                            className="px-3.5 py-2 rounded-full border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary)] cursor-pointer"
                          >
                            Schedule Pickup
                          </button>

                          {allowedNext.includes('Shipped') && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleStatusChange(
                                  selectedOrder,
                                  'Shipped',
                                  `Marked shipped via ${selectedOrder.tracking.courierName} (AWB ${selectedOrder.tracking.awbNumber})`
                                )
                              }
                              className="px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] cursor-pointer"
                            >
                              Mark Shipped
                            </button>
                          )}

                          {allowedNext.includes('Delivered') && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleStatusChange(
                                  selectedOrder,
                                  'Delivered',
                                  'Delivery confirmed manually (Demo)'
                                )
                              }
                              className="px-4 py-2 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                            >
                              Mark Delivered
                            </button>
                          )}
                        </div>
                      )}
                  </div>

                  {/* Order Status History */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-deep-muted)]">
                      Order Status History
                    </h3>
                    <ol className="space-y-2.5 border-l-2 border-[var(--color-primary)] pl-4 ml-1.5 text-xs">
                      {selectedOrder.tracking.timeline.map((step, idx) => (
                        <li key={`${step.timestamp}-${idx}`}>
                          <p className="font-semibold text-[var(--color-deep)]">
                            {step.title}{' '}
                            <span className="font-normal text-[var(--color-deep-muted)]">
                              ·{' '}
                              {new Date(step.timestamp).toLocaleString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </p>
                          <p className="text-[var(--color-deep-muted)]">{step.description}</p>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RETURNS & EXCHANGES */}
      {pageTab === 'returns' && (
        <div className="no-print space-y-5">
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Requests & Cancellations' },
                  { id: 'returns', label: 'Returns & Exchanges' },
                  { id: 'cancellations', label: 'Cancellations' },
                ] as Array<{ id: ReturnFilterType; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setReturnFilter(f.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                    returnFilter === f.id
                      ? 'bg-[var(--color-primary)] text-[var(--color-card)] font-bold'
                      : 'bg-[var(--color-bg)] text-[var(--color-deep)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-[var(--color-deep-muted)]">
              Updates reflect on customer /account immediately
            </span>
          </div>

          {returnAndCancelRows.length === 0 ? (
            <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-10 text-center space-y-2">
              <p className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                No return, exchange, or cancellation requests
              </p>
              <p className="text-xs text-[var(--color-deep-muted)]">
                Requests submitted by customers from My Account appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {returnAndCancelRows.map((ord) => {
                const req = ord.returnRequest;
                const noteVal = returnNotes[ord.orderNumber] ?? '';
                const refundVal = refundInputs[ord.orderNumber] ?? String(ord.total);

                return (
                  <article
                    key={ord.id}
                    className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-[var(--color-deep)]">
                            {ord.orderNumber}
                          </h2>
                          <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-bold text-[var(--color-deep)]">
                            {req ? req.type : 'Cancellation'}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-xs font-bold text-[var(--color-accent)]">
                            {req ? req.status : ord.status}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--color-deep-muted)] mt-1">
                          {ord.customer.name} ({ord.customer.mobile}) · Requested{' '}
                          {new Date(req?.requestedAt ?? ord.updatedAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                      </div>

                      <p className="text-sm font-bold text-[var(--color-accent)]">
                        {currency}
                        {ord.total.toLocaleString('en-IN')}
                      </p>
                    </div>

                    <div className="rounded-xl bg-[var(--color-bg)] p-3.5 text-xs space-y-1">
                      <p>
                        <strong>Reason:</strong>{' '}
                        {req?.reason ?? ord.cancellationReason ?? 'Cancelled'}
                      </p>
                      {req?.notes && (
                        <p className="text-[var(--color-deep-muted)]">
                          <strong>Customer Notes:</strong> {req.notes}
                        </p>
                      )}
                      {req?.reversePickupAwb && (
                        <p>
                          <strong>Reverse Pickup (Demo):</strong> {req.reversePickupCourier} · AWB{' '}
                          {req.reversePickupAwb}
                        </p>
                      )}
                      <p className="text-[var(--color-deep-muted)]">
                        <strong>Items:</strong>{' '}
                        {ord.items
                          .map((i) => `${i.name} (${i.colour}, ${i.size} × ${i.quantity})`)
                          .join(', ')}
                      </p>
                    </div>

                    {req && canEdit && req.status !== 'Rejected' && req.status !== 'Refunded' && req.status !== 'Exchanged' && (
                      <div className="pt-2 border-t border-[var(--color-border)] space-y-3">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={noteVal}
                            onChange={(e) =>
                              setReturnNotes((prev) => ({
                                ...prev,
                                [ord.orderNumber]: e.target.value,
                              }))
                            }
                            placeholder="Admin note (required for rejection)…"
                            className="flex-1 px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
                          />

                          {req.status === 'Received' && req.type === 'Return' && (
                            <input
                              type="number"
                              min={1}
                              max={ord.total}
                              value={refundVal}
                              onChange={(e) =>
                                setRefundInputs((prev) => ({
                                  ...prev,
                                  [ord.orderNumber]: e.target.value,
                                }))
                              }
                              aria-label="Refund amount"
                              className="w-28 px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs font-bold"
                            />
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {req.status === 'Requested' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleReturnTransition(ord, 'Approved')}
                                className="px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                              >
                                Approve Request
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleReturnTransition(ord, 'Rejected')}
                                className="px-4 py-2 rounded-full border border-[var(--color-accent)] text-[var(--color-accent)] text-xs font-bold cursor-pointer"
                              >
                                Reject Request
                              </button>
                            </>
                          )}

                          {req.status === 'Approved' && (
                            <button
                              type="button"
                              onClick={() => void handleReturnTransition(ord, 'Pickup Scheduled')}
                              className="px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                            >
                              Arrange Reverse Pickup (Simulated)
                            </button>
                          )}

                          {req.status === 'Pickup Scheduled' && (
                            <button
                              type="button"
                              onClick={() => void handleReturnTransition(ord, 'Received')}
                              className="px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                            >
                              Mark Received (Restore Stock)
                            </button>
                          )}

                          {req.status === 'Received' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleReturnTransition(ord, 'Refunded')}
                                className="px-4 py-2 rounded-full bg-[var(--color-accent)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                              >
                                Mark Refunded (Demo)
                              </button>
                              {req.type !== 'Return' && (
                                <button
                                  type="button"
                                  onClick={() => void handleReturnTransition(ord, 'Exchanged')}
                                  className="px-4 py-2 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
                                >
                                  Mark Exchanged (Demo)
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    {req?.history && req.history.length > 0 && (
                      <div className="pt-2 border-t border-[var(--color-border)] text-[11px] text-[var(--color-deep-muted)] space-y-1">
                        <p className="font-bold uppercase tracking-wider text-[10px]">
                          Return History
                        </p>
                        {req.history.map((h, i) => (
                          <p key={i}>
                            <strong>{h.status}</strong> ·{' '}
                            {new Date(h.timestamp).toLocaleString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                            {h.note ? ` — ${h.note}` : ''}
                          </p>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Printable A4 Modal */}
      <OrderPrintModal
        open={printState.open}
        order={selectedOrder}
        initialDoc={printState.doc}
        onClose={() => setPrintState((prev) => ({ ...prev, open: false }))}
      />

      {/* Cancel / Reject Confirmation Dialog */}
      <ConfirmDialog
        open={confirmCancelOpen && Boolean(selectedOrder) && Boolean(reasonMode)}
        title={reasonMode === 'reject' ? 'Confirm Order Rejection' : 'Confirm Order Cancellation'}
        message={`Are you sure you want to ${reasonMode === 'reject' ? 'reject' : 'cancel'} order ${selectedOrder?.orderNumber ?? ''}? Reason: "${reasonText.trim()}". Reserved stock will be restored automatically.`}
        confirmLabel={reasonMode === 'reject' ? 'Reject Order' : 'Cancel Order'}
        onConfirm={() => void handleExecuteConfirmedCancel()}
        onCancel={() => setConfirmCancelOpen(false)}
      />
    </div>
  );
};
