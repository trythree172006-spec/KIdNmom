import React, { useCallback, useEffect, useState } from 'react';
import { CreditCard, Download, Info, Search } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import {
  exportPaymentsCsvFromApi,
  getAdminPayments,
  STORE_UPDATED_EVENT,
  type AdminPaymentRecord,
  type AdminPaymentsSummary,
} from '@/services';
import { usePageMeta } from '@/utils/usePageMeta';

type PaymentStatusFilter = 'all' | 'successful' | 'pending' | 'failed' | 'refunded' | 'cancelled';
type PaymentMethodFilter = 'all' | 'COD' | 'UPI' | 'Card' | 'Net Banking';

const EMPTY_SUMMARY: AdminPaymentsSummary = {
  totalRecords: 0,
  totalReceived: 0,
  pendingCount: 0,
  pendingAmount: 0,
  successfulCount: 0,
  successfulAmount: 0,
  failedCount: 0,
  failedAmount: 0,
  refundedCount: 0,
  refundsAmount: 0,
  cancelledCount: 0,
  cancelledAmount: 0,
  netCollectedRevenue: 0,
  breakdown: {},
};

export const AdminPaymentsPage: React.FC = () => {
  usePageMeta(
    'Admin — Payments',
    'Verified payment ledger, method breakdowns, pending collections, refunds, and CSV export.'
  );
  const { settings, showToast } = useStore();
  const currency = settings?.currencySymbol ?? '₹';

  const [payments, setPayments] = useState<AdminPaymentRecord[]>([]);
  const [summary, setSummary] = useState<AdminPaymentsSummary>(EMPTY_SUMMARY);
  const [razorpayConnected, setRazorpayConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<PaymentStatusFilter>('all');
  const [methodFilter, setMethodFilter] = useState<PaymentMethodFilter>('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await getAdminPayments({
        status: statusFilter,
        method: methodFilter,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        search: search.trim() || undefined,
      });
      setPayments(res.payments);
      setSummary(res.summary);
      setRazorpayConnected(res.razorpayConnected);
    } catch (err) {
      setPayments([]);
      setSummary(EMPTY_SUMMARY);
      setLoadError(err instanceof Error ? err.message : 'Unable to load payment records.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, methodFilter, dateFrom, dateTo, search]);

  useEffect(() => {
    void loadData();
    const onUpdate = () => void loadData();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadData]);

  const handleExportCsv = async () => {
    try {
      await exportPaymentsCsvFromApi({
        status: statusFilter,
        method: methodFilter,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        search: search.trim() || undefined,
      });
      showToast('Exported payments CSV report', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV export failed.', 'error');
    }
  };

  const hasFilters = Boolean(
    search.trim() || statusFilter !== 'all' || methodFilter !== 'all' || dateFrom || dateTo
  );

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setMethodFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  const formatMoney = (amount: number) =>
    `${currency}${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

  const breakdownMethods = ['COD', 'UPI', 'Card'].concat(
    (summary.breakdown['Net Banking']?.totalCount ?? 0) > 0 ? ['Net Banking'] : []
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Payments
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Live database payment records. Only verified gateway captures and delivered COD
            collections count as received revenue.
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

      {/* Razorpay Connection Notice */}
      {!razorpayConnected && (
        <div className="rounded-2xl bg-[var(--color-primary-soft)] border border-[var(--color-primary)] px-4 py-3 flex items-start gap-2.5 text-xs text-[var(--color-deep)]">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[var(--color-deep)]" />
          <p>
            <strong>Razorpay is not connected yet.</strong> Online payments (UPI, Card, Net Banking)
            remain <strong>Pending</strong> until verified via Razorpay signature/webhook. Pending
            COD orders are excluded from Total Received until delivered and collected.
          </p>
        </div>
      )}

      {/* Error Banner */}
      {loadError && (
        <div
          role="alert"
          className="rounded-2xl border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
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

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-primary)] p-4">
          <p className="text-[11px] font-semibold text-[var(--color-deep-muted)]">
            Net Collected Revenue
          </p>
          <p className="text-xl sm:text-2xl font-bold text-[var(--color-accent)] mt-1">
            {formatMoney(summary.netCollectedRevenue)}
          </p>
          <p className="text-[11px] text-[var(--color-deep-muted)] mt-0.5">
            Received minus refunds
          </p>
        </div>

        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
          <p className="text-[11px] font-semibold text-[var(--color-deep-muted)]">Total Received</p>
          <p className="text-xl sm:text-2xl font-bold text-[var(--color-deep)] mt-1">
            {formatMoney(summary.totalReceived)}
          </p>
          <p className="text-[11px] text-[var(--color-deep-muted)] mt-0.5">
            Verified &amp; collected only
          </p>
        </div>

        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
          <p className="text-[11px] font-semibold text-[var(--color-deep-muted)]">Pending</p>
          <p className="text-xl sm:text-2xl font-bold text-[var(--color-deep)] mt-1">
            {formatMoney(summary.pendingAmount)}
          </p>
          <p className="text-[11px] text-[var(--color-deep-muted)] mt-0.5">
            {summary.pendingCount} {summary.pendingCount === 1 ? 'payment' : 'payments'}
          </p>
        </div>

        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
          <p className="text-[11px] font-semibold text-[var(--color-deep-muted)]">Successful</p>
          <p className="text-xl sm:text-2xl font-bold text-[var(--color-deep)] mt-1">
            {formatMoney(summary.successfulAmount)}
          </p>
          <p className="text-[11px] text-[var(--color-deep-muted)] mt-0.5">
            {summary.successfulCount} verified
          </p>
        </div>

        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
          <p className="text-[11px] font-semibold text-[var(--color-deep-muted)]">Failed</p>
          <p className="text-xl sm:text-2xl font-bold text-[var(--color-accent)] mt-1">
            {formatMoney(summary.failedAmount)}
          </p>
          <p className="text-[11px] text-[var(--color-deep-muted)] mt-0.5">
            {summary.failedCount} {summary.failedCount === 1 ? 'attempt' : 'attempts'}
          </p>
        </div>

        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4">
          <p className="text-[11px] font-semibold text-[var(--color-deep-muted)]">Refunds</p>
          <p className="text-xl sm:text-2xl font-bold text-[var(--color-accent)] mt-1">
            {formatMoney(summary.refundsAmount)}
          </p>
          <p className="text-[11px] text-[var(--color-deep-muted)] mt-0.5">
            {summary.refundedCount} refunded
          </p>
        </div>
      </div>

      {/* Method Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {breakdownMethods.map((m) => {
          const item = summary.breakdown[m] ?? {
            method: m,
            totalCount: 0,
            totalAmount: 0,
            collectedCount: 0,
            collectedAmount: 0,
            pendingCount: 0,
            pendingAmount: 0,
          };
          return (
            <div
              key={m}
              className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[var(--color-deep)]">{m}</span>
                <span className="text-[11px] font-semibold text-[var(--color-deep-muted)]">
                  {item.totalCount} {item.totalCount === 1 ? 'record' : 'records'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-[var(--color-border)]">
                <div>
                  <p className="text-[11px] text-[var(--color-deep-muted)]">Received</p>
                  <p className="font-bold text-[var(--color-deep)]">
                    {formatMoney(item.collectedAmount)}
                  </p>
                  <p className="text-[10px] text-[var(--color-deep-muted)]">
                    {item.collectedCount} verified
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--color-deep-muted)]">Pending</p>
                  <p className="font-bold text-[var(--color-accent)]">
                    {formatMoney(item.pendingAmount)}
                  </p>
                  <p className="text-[10px] text-[var(--color-deep-muted)]">
                    {item.pendingCount} awaiting
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[var(--color-deep-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search transaction ID, order ID, customer, mobile…"
              aria-label="Search payments"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PaymentStatusFilter)}
            aria-label="Filter by payment status"
            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)]"
          >
            <option value="all">All Statuses</option>
            <option value="successful">Successful (Verified)</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as PaymentMethodFilter)}
            aria-label="Filter by payment method"
            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)]"
          >
            <option value="all">All Methods</option>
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
              aria-label="Filter payments from date"
              className="w-full px-2 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[11px] text-[var(--color-deep)]"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Filter payments to date"
              className="w-full px-2 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[11px] text-[var(--color-deep)]"
            />
          </div>
        </div>

        {hasFilters && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-[var(--color-accent)] hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>

      {/* Payments Table */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-[var(--color-deep-muted)]">Loading payments…</p>
        ) : loadError && payments.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="font-display text-2xl font-semibold text-[var(--color-accent)]">
              Unable to load payments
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
        ) : payments.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CreditCard className="w-8 h-8 mx-auto text-[var(--color-deep-muted)]" />
            <p className="text-sm font-semibold text-[var(--color-deep)]">
              No payment records found
            </p>
            <p className="text-xs text-[var(--color-deep-muted)]">
              {hasFilters
                ? 'Try clearing or adjusting your search, status, method, or date filters.'
                : 'Payment records will appear here once customers place orders.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Transaction ID</th>
                  <th className="py-3 px-3 font-semibold">Order ID</th>
                  <th className="py-3 px-3 font-semibold">Date</th>
                  <th className="py-3 px-3 font-semibold">Method</th>
                  <th className="py-3 px-3 text-right font-semibold">Amount</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {payments.map((pay) => {
                  const badgeClass =
                    pay.displayStatus === 'Successful'
                      ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                      : pay.displayStatus === 'Failed' || pay.displayStatus === 'Refunded'
                      ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                      : 'bg-[var(--color-bg)] text-[var(--color-deep-muted)] border border-[var(--color-border)]';

                  return (
                    <tr key={pay.id} className="hover:bg-[var(--color-bg)]/45">
                      <td className="py-3 px-4 whitespace-nowrap">
                        {pay.transactionId ? (
                          <p className="font-mono text-xs font-semibold text-[var(--color-deep)]">
                            {pay.transactionId}
                          </p>
                        ) : (
                          <p className="text-xs text-[var(--color-deep-muted)]">
                            {pay.method === 'COD' ? 'COD (Cash)' : 'Pending verification'}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-semibold text-[var(--color-deep)]">{pay.orderNumber}</p>
                        <p className="text-[11px] text-[var(--color-deep-muted)]">
                          {pay.customerName} · {pay.customerMobile}
                        </p>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-xs text-[var(--color-deep-muted)]">
                        <p>
                          {new Date(pay.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                        <p className="text-[11px]">
                          {new Date(pay.createdAt).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="text-xs font-semibold text-[var(--color-deep)]">
                          {pay.method}
                        </p>
                        <p className="text-[11px] text-[var(--color-deep-muted)] capitalize">
                          {pay.gateway}
                        </p>
                      </td>

                      <td className="py-3 px-3 text-right font-bold text-[var(--color-accent)] whitespace-nowrap">
                        {formatMoney(pay.amount)}
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badgeClass}`}
                        >
                          {pay.displayStatus}
                        </span>
                        <p className="text-[11px] text-[var(--color-deep-muted)] mt-0.5">
                          {pay.statusNote}
                        </p>
                        {pay.refundAmount > 0 && (
                          <p className="text-[11px] text-[var(--color-accent)] mt-0.5">
                            Refund: {formatMoney(pay.refundAmount)}
                            {pay.refundReason ? ` · ${pay.refundReason}` : ''}
                          </p>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
