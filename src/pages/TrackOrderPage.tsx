import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import { STORE_UPDATED_EVENT, trackOrder } from '@/services';
import type { Order, OrderStatus } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

const STANDARD_STEPS: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

const TERMINAL_EXCEPTION_STATUSES: OrderStatus[] = ['Cancelled', 'Returned', 'Refunded'];

export const TrackOrderPage: React.FC = () => {
  usePageMeta(
    'Track Order',
    'Track your Kids N Mom demo order status, simulated courier AWB, and delivery timeline.'
  );

  const { settings } = useStore();
  const [searchParams] = useSearchParams();
  const currency = settings?.currencySymbol ?? '₹';

  const initialOrder = searchParams.get('order') ?? '';
  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [contact, setContact] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const paramOrder = searchParams.get('order');
    if (paramOrder) setOrderNumber(paramOrder);
  }, [searchParams]);

  const performLookup = useCallback(async (ordNum: string, contactVal: string) => {
    const cleanOrd = ordNum.trim();
    const cleanContact = contactVal.trim();
    if (!cleanOrd || !cleanContact) {
      setError('Please enter both your Order Number and Mobile Number or Email.');
      setOrder(null);
      return;
    }

    setSearching(true);
    setError(null);
    try {
      const result = await trackOrder(cleanOrd, cleanContact);
      if (!result) {
        setOrder(null);
        setError(
          'We could not find an order matching those details. Please check your Order Number and Mobile/Email and try again.'
        );
        return;
      }
      setOrder(result);
    } catch (err) {
      setOrder(null);
      setError(
        err instanceof Error ? err.message : 'Unable to look up order status right now.'
      );
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (!order) return;
    const onStore = () => {
      void trackOrder(order.orderNumber, order.customer.mobile || order.customer.email)
        .then((refreshed) => {
          if (refreshed) setOrder(refreshed);
        })
        .catch(() => undefined);
    };
    window.addEventListener(STORE_UPDATED_EVENT, onStore);
    return () => {
      window.removeEventListener(STORE_UPDATED_EVENT, onStore);
    };
  }, [order]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performLookup(orderNumber, contact);
  };

  const handleQuickDemoLookup = (ordNum: string, contactVal: string) => {
    setOrderNumber(ordNum);
    setContact(contactVal);
    void performLookup(ordNum, contactVal);
  };

  const getStepState = (currentOrder: Order, step: OrderStatus): 'done' | 'current' | 'upcoming' => {
    if (TERMINAL_EXCEPTION_STATUSES.includes(currentOrder.status)) {
      const doneInLog = currentOrder.tracking.timeline.some((t) => t.status === step);
      return doneInLog ? 'done' : 'upcoming';
    }
    const currentIdx = STANDARD_STEPS.indexOf(currentOrder.status);
    const stepIdx = STANDARD_STEPS.indexOf(step);
    if (stepIdx < currentIdx) return 'done';
    if (stepIdx === currentIdx) return 'current';
    return 'upcoming';
  };

  return (
    <div className="pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <Breadcrumb items={[{ label: 'Home', to: '/' }, { label: 'Track Order' }]} />
      </div>

      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="text-center space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-deep)] text-xs font-semibold">
            <Truck className="w-3.5 h-3.5 text-[var(--color-primary)]" />
            Demo: simulated tracking
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Track Your Order
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] max-w-lg mx-auto">
            Enter your order number along with the mobile number or email used at checkout to
            inspect live demo shipment status.
          </p>
        </div>

        {/* Lookup Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-4 shadow-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="track-order-num"
                className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
              >
                Order Number *
              </label>
              <input
                id="track-order-num"
                type="text"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="e.g. KNM-2026-1002"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="track-contact"
                className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
              >
                Mobile Number or Email *
              </label>
              <input
                id="track-contact"
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="e.g. 9876543210 or demo.customer@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-[var(--color-accent-soft)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--color-accent)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-deep-muted)]">
              <span>Sample orders:</span>
              <button
                type="button"
                onClick={() => handleQuickDemoLookup('KNM-2026-1002', '9876543210')}
                className="px-2.5 py-1 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-deep)] font-semibold hover:border-[var(--color-primary)] cursor-pointer"
              >
                KNM-2026-1002 (Shipped)
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemoLookup('KNM-2026-1001', '9876543210')}
                className="px-2.5 py-1 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-deep)] font-semibold hover:border-[var(--color-primary)] cursor-pointer"
              >
                KNM-2026-1001 (Delivered)
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemoLookup('KNM-2026-1005', '9833344455')}
                className="px-2.5 py-1 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-deep)] font-semibold hover:border-[var(--color-primary)] cursor-pointer"
              >
                KNM-2026-1005 (Cancelled)
              </button>
            </div>

            <button
              type="submit"
              disabled={searching}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer disabled:opacity-60 shrink-0"
            >
              <Search className="w-4 h-4" />
              <span>{searching ? 'Checking…' : 'Track Order'}</span>
            </button>
          </div>
        </form>

        {/* Order Result */}
        {order && (
          <div className="space-y-5">
            {/* Summary Banner */}
            <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--color-border)]">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-deep-muted)]">
                    Demo: simulated tracking · Order {order.orderNumber}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)] mt-0.5">
                    Status: {order.status}
                  </h2>
                  {order.returnRequest && (
                    <p className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)]">
                      {order.returnRequest.type}: {order.returnRequest.status}
                    </p>
                  )}
                </div>

                <div className="text-left sm:text-right text-xs space-y-1">
                  <p className="text-[var(--color-deep-muted)]">
                    Courier:{' '}
                    <strong className="text-[var(--color-deep)]">
                      {order.tracking.courierName}
                    </strong>
                  </p>
                  <p className="text-[var(--color-deep-muted)]">
                    AWB:{' '}
                    <strong className="text-[var(--color-deep)]">
                      {order.tracking.awbNumber}
                    </strong>
                  </p>
                  <p className="text-[var(--color-deep-muted)]">
                    Estimated Delivery:{' '}
                    <strong className="text-[var(--color-deep)]">
                      {order.tracking.estimatedDelivery}
                    </strong>
                  </p>
                </div>
              </div>

              {/* Exception Status Notice (Cancelled / Returned / Refunded) */}
              {TERMINAL_EXCEPTION_STATUSES.includes(order.status) && (
                <div className="rounded-xl bg-[var(--color-accent-soft)] px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-[var(--color-accent)]">
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Order {order.status}</p>
                    {order.cancellationReason && <p>Reason: {order.cancellationReason}</p>}
                  </div>
                </div>
              )}

              {/* Visual 7-Stage Pipeline */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-deep-muted)] mb-3">
                  Fulfilment Stages
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {STANDARD_STEPS.map((step) => {
                    const state = getStepState(order, step);
                    return (
                      <div
                        key={step}
                        className={`rounded-xl border p-2.5 text-center transition ${
                          state === 'current'
                            ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                            : state === 'done'
                            ? 'border-[var(--color-primary)]/50 bg-[var(--color-bg)]'
                            : 'border-[var(--color-border)] bg-[var(--color-card)] opacity-60'
                        }`}
                      >
                        <div className="flex justify-center mb-1">
                          {state === 'done' || state === 'current' ? (
                            <CheckCircle2 className="w-4 h-4 text-[var(--color-primary)]" />
                          ) : (
                            <Clock className="w-4 h-4 text-[var(--color-deep-muted)]" />
                          )}
                        </div>
                        <p className="text-[11px] font-semibold text-[var(--color-deep)] leading-tight">
                          {step}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Event Log Timeline */}
              <div className="pt-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-deep-muted)] mb-3">
                  Tracking Updates
                </p>
                <ol className="space-y-3 border-l-2 border-[var(--color-border)] ml-2 pl-4">
                  {order.tracking.timeline.map((evt, idx) => (
                    <li key={`${evt.status}-${idx}`} className="relative">
                      <span className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-[var(--color-primary)] border-2 border-[var(--color-card)]" />
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-xs sm:text-sm font-semibold text-[var(--color-deep)]">
                          {evt.title}
                        </p>
                        <span className="text-[11px] text-[var(--color-deep-muted)]">
                          {new Date(evt.timestamp).toLocaleString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-deep-muted)] mt-0.5">
                        {evt.description}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Delivery Address & Items */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-deep)]">
                  <MapPin className="w-4 h-4 text-[var(--color-primary)]" />
                  <span>Delivery Address</span>
                </div>
                <p className="text-sm font-semibold text-[var(--color-deep)]">
                  {order.shippingAddress.fullName}
                </p>
                <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] leading-relaxed">
                  {order.shippingAddress.formatted}
                </p>
                <p className="text-xs text-[var(--color-deep-muted)]">
                  Mobile: {order.customer.mobile}
                </p>
              </div>

              <div className="md:col-span-7 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-deep)]">
                    <Package className="w-4 h-4 text-[var(--color-primary)]" />
                    <span>Items ({order.items.length})</span>
                  </div>
                  <span className="text-sm font-bold text-[var(--color-accent)]">
                    Total: {currency}
                    {order.total.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="divide-y divide-[var(--color-border)]">
                  {order.items.map((item) => (
                    <div key={item.variantSku} className="py-2.5 first:pt-0 flex items-center gap-3">
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-12 aspect-[3/4] rounded-lg object-cover bg-[var(--color-bg)] shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-[var(--color-deep)] truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[var(--color-deep-muted)]">
                          {item.colour} · {SIZE_DISPLAY_LABELS[item.size] ?? item.size} · Qty{' '}
                          {item.quantity}
                        </p>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-[var(--color-deep)]">
                        {currency}
                        {item.lineTotal.toLocaleString('en-IN')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
