import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CreditCard, Download, RotateCcw, Search, X } from 'lucide-react';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import {
  canEditModule,
  getOrders,
  issueSimulatedRefund,
  logAdminActivity,
  STORE_UPDATED_EVENT,
} from '@/services';
import type { Order } from '@/types/store';
import { downloadCsv } from '@/utils/csvExport';
import { usePageMeta } from '@/utils/usePageMeta';

type PaymentTab = 'all' | 'successful' | 'cod' | 'pending' | 'failed' | 'refunded';

export const AdminPaymentsPage: React.FC = () => {
  usePageMeta('Admin — Payments', 'Simulated payment transactions, COD orders, refunds, and CSV export.');
  const { adminUser } = useAdminAuth();
  const { settings, showToast } = useStore();
  const currency = settings?.currencySymbol ?? '₹';
  const canEdit = canEditModule(adminUser, 'payments');

  const [orders, setOrders] = useState<Order[]>([]);
  const [tab, setTab] = useState<PaymentTab>('all');
  const [search, setSearch] = useState('');

  const [refundOrder, setRefundOrder] = useState<Order | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundError, setRefundError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const data = await getOrders();
    setOrders(data);
  }, []);

  useEffect(() => {
    void loadData();
    const onUpdate = () => void loadData();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadData]);

  const counts = useMemo(() => {
    const successful = orders.filter((o) => o.paymentStatus === 'Paid (Simulated)').length;
    const cod = orders.filter((o) => o.paymentMethod === 'COD').length;
    const pending = orders.filter(
      (o) => o.paymentStatus === 'Pending' || (o.paymentMethod === 'COD' && o.status !== 'Delivered' && o.status !== 'Cancelled' && o.status !== 'Refunded')
    ).length;
    const failed = orders.filter((o) => o.paymentStatus === 'Failed (Simulated)').length;
    const refunded = orders.filter((o) => o.paymentStatus === 'Refunded (Simulated)').length;
    return { successful, cod, pending, failed, refunded };
  }, [orders]);

  const filtered = useMemo(() => {
    let list = [...orders];
    if (tab === 'successful') {
      list = list.filter((o) => o.paymentStatus === 'Paid (Simulated)');
    } else if (tab === 'cod') {
      list = list.filter((o) => o.paymentMethod === 'COD');
    } else if (tab === 'pending') {
      list = list.filter(
        (o) =>
          o.paymentStatus === 'Pending' ||
          (o.paymentMethod === 'COD' &&
            o.status !== 'Delivered' &&
            o.status !== 'Cancelled' &&
            o.status !== 'Refunded')
      );
    } else if (tab === 'failed') {
      list = list.filter((o) => o.paymentStatus === 'Failed (Simulated)');
    } else if (tab === 'refunded') {
      list = list.filter((o) => o.paymentStatus === 'Refunded (Simulated)');
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.customer.name.toLowerCase().includes(q) ||
          (o.transactionId ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [orders, tab, search]);

  const openRefundModal = (ord: Order) => {
    setRefundOrder(ord);
    setRefundAmount(String(ord.total));
    setRefundReason('');
    setRefundError(null);
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !refundOrder) return;
    setRefundError(null);

    try {
      await issueSimulatedRefund(
        refundOrder.orderNumber,
        Number(refundAmount),
        refundReason
      );
      await logAdminActivity({
        module: 'payments',
        action: 'Issued Simulated Refund',
        itemChanged: `${refundOrder.orderNumber} · ${currency}${refundAmount} (${refundReason.trim()})`,
      });
      showToast(
        `Simulated refund of ${currency}${Number(refundAmount).toLocaleString('en-IN')} recorded`,
        'success'
      );
      setRefundOrder(null);
    } catch (err) {
      setRefundError(err instanceof Error ? err.message : 'Unable to process simulated refund.');
    }
  };

  const handleExportCsv = async () => {
    const headers = [
      'Order Number',
      'Date',
      'Customer',
      'Mobile',
      'Payment Method',
      'Transaction ID (Demo)',
      'Amount',
      'Payment Status (Demo)',
      'Refund Amount',
      'Refund Reason',
    ];
    const rows = filtered.map((o) => [
      o.orderNumber,
      new Date(o.createdAt).toISOString().slice(0, 10),
      o.customer.name,
      o.customer.mobile,
      o.paymentMethod,
      o.transactionId ?? `DEMO-${o.orderNumber}`,
      o.total,
      o.paymentStatus,
      o.refundDetails?.amount ?? '',
      o.refundDetails?.reason ?? '',
    ]);
    downloadCsv(`kids-n-mom-payments-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    await logAdminActivity({
      module: 'payments',
      action: 'Exported Payment Report CSV',
      itemChanged: `${filtered.length} payment records`,
    });
    showToast(`Exported ${filtered.length} payment records`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Payments (Demo)
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Simulated payment ledger, COD tracker, and demo gateway refunds. Live Razorpay/Cashfree
            connects in Phase 5.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleExportCsv()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Successful (Demo)', value: counts.successful },
          { label: 'Cash on Delivery Orders', value: counts.cod },
          { label: 'Pending / COD Collection', value: counts.pending },
          { label: 'Refunded / Failed (Demo)', value: counts.refunded + counts.failed },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4"
          >
            <p className="text-xs font-semibold text-[var(--color-deep-muted)]">{card.label}</p>
            <p className="text-2xl font-bold text-[var(--color-deep)] mt-1">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs + Search */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `All (${orders.length})` },
              { id: 'successful', label: `Successful (${counts.successful})` },
              { id: 'cod', label: `COD (${counts.cod})` },
              { id: 'pending', label: `Pending (${counts.pending})` },
              { id: 'failed', label: `Failed (${counts.failed})` },
              { id: 'refunded', label: `Refunded (${counts.refunded})` },
            ] as Array<{ id: PaymentTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                tab === item.id
                  ? 'bg-[var(--color-primary)] text-[var(--color-card)] font-bold'
                  : 'bg-[var(--color-bg)] text-[var(--color-deep)] hover:border-[var(--color-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-4 h-4 text-[var(--color-deep-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order #, customer, txn ID…"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
          />
        </div>
      </div>

      {/* Payments Table */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CreditCard className="w-8 h-8 mx-auto text-[var(--color-deep-muted)]" />
            <p className="text-sm font-semibold text-[var(--color-deep)]">
              No payment records in this view
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Order</th>
                  <th className="py-3 px-3 font-semibold">Customer</th>
                  <th className="py-3 px-3 font-semibold">Method &amp; Txn ID (Demo)</th>
                  <th className="py-3 px-3 font-semibold">Status (Demo)</th>
                  <th className="py-3 px-3 text-right font-semibold">Amount</th>
                  {canEdit && <th className="py-3 px-4 text-right font-semibold">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filtered.map((ord) => {
                  const canRefund =
                    ord.paymentStatus !== 'Refunded (Simulated)' &&
                    ord.paymentStatus !== 'Failed (Simulated)';
                  return (
                    <tr key={ord.id} className="hover:bg-[var(--color-bg)]/45">
                      <td className="py-3 px-4 font-semibold whitespace-nowrap">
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
                        <p className="font-medium">{ord.customer.name}</p>
                        <p className="text-[11px] text-[var(--color-deep-muted)]">
                          {ord.customer.mobile}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <p className="font-semibold">{ord.paymentMethod}</p>
                        <p className="text-[11px] text-[var(--color-deep-muted)]">
                          {ord.transactionId ?? `DEMO-${ord.orderNumber}`}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            ord.paymentStatus === 'Refunded (Simulated)' ||
                            ord.paymentStatus === 'Failed (Simulated)'
                              ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                              : 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                          }`}
                        >
                          {ord.paymentStatus}
                        </span>
                        {ord.refundDetails && (
                          <p className="text-[11px] text-[var(--color-accent)] mt-1">
                            Refunded {currency}
                            {ord.refundDetails.amount.toLocaleString('en-IN')} ·{' '}
                            {ord.refundDetails.reason}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-[var(--color-accent)] whitespace-nowrap">
                        {currency}
                        {ord.total.toLocaleString('en-IN')}
                      </td>
                      {canEdit && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {canRefund ? (
                            <button
                              type="button"
                              onClick={() => openRefundModal(ord)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Refund (Demo)</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-[var(--color-deep-muted)]">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Simulated Refund Modal */}
      {refundOrder && (
        <div
          className="fixed inset-0 z-50 bg-[var(--color-deep)]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Issue simulated refund"
          onClick={() => setRefundOrder(null)}
        >
          <form
            onSubmit={(e) => void handleSubmitRefund(e)}
            className="max-w-md w-full bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                Simulated Refund
              </h2>
              <button
                type="button"
                onClick={() => setRefundOrder(null)}
                aria-label="Close refund dialog"
                className="p-1.5 rounded-full hover:bg-[var(--color-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--color-deep-muted)]">
              Order <strong>{refundOrder.orderNumber}</strong> · Paid via{' '}
              {refundOrder.paymentMethod} ({currency}
              {refundOrder.total.toLocaleString('en-IN')}). Demo only — no real gateway transfer
              occurs.
            </p>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                Refund Amount ({currency}) *
              </label>
              <input
                type="number"
                min={1}
                max={refundOrder.total}
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Refund Reason *</label>
              <textarea
                rows={2}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="e.g. Customer return approved after QC"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm"
              />
            </div>

            {refundError && (
              <p className="text-xs font-semibold text-[var(--color-accent)]">{refundError}</p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundOrder(null)}
                className="px-4 py-2 rounded-full border border-[var(--color-border)] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-[var(--color-accent)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
              >
                Confirm Refund (Demo)
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
