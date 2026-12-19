import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  MapPin,
  Package,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import { getOrderByNumber } from '@/services';
import type { Order } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

interface FailureState {
  paymentMethod?: string;
  amount?: number;
  customerName?: string;
}

export const OrderConfirmationPage: React.FC<{ forceFailed?: boolean }> = ({
  forceFailed = false,
}) => {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const location = useLocation();
  const { settings } = useStore();
  const currency = settings?.currencySymbol ?? '₹';

  const isFailed = forceFailed || orderNumber === 'payment-failed';
  const failureState = (location.state as FailureState | null) ?? null;

  usePageMeta(
    isFailed ? 'Payment Failed' : orderNumber ? `Order ${orderNumber}` : 'Order Confirmation',
    isFailed
      ? 'Simulated payment failure screen. Your shopping bag remains saved.'
      : 'Thank you for your simulated demo order at Kids N Mom.'
  );

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(!isFailed);

  useEffect(() => {
    if (isFailed || !orderNumber) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void getOrderByNumber(decodeURIComponent(orderNumber)).then((found) => {
      setOrder(found);
      setLoading(false);
    });
  }, [isFailed, orderNumber]);

  if (isFailed) {
    return (
      <div className="pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
          <Breadcrumb
            items={[
              { label: 'Home', to: '/' },
              { label: 'Checkout', to: '/checkout' },
              { label: 'Payment Failed' },
            ]}
          />
        </div>

        <section className="max-w-xl mx-auto px-4 sm:px-6 py-8">
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-7 sm:p-10 text-center space-y-5 shadow-xs">
            <div className="w-16 h-16 mx-auto rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] flex items-center justify-center">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <span className="inline-block px-3 py-1 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-[11px] font-bold uppercase tracking-wider">
                Simulated Payment Declined
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
                Payment was not completed
              </h1>
              <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] leading-relaxed">
                Demo: no real payment was taken. No order was placed and your shopping bag items
                are still saved.
              </p>
            </div>

            {failureState && (
              <div className="rounded-xl bg-[var(--color-bg)] p-4 text-xs sm:text-sm space-y-1.5 text-left">
                {failureState.paymentMethod && (
                  <div className="flex justify-between">
                    <span className="text-[var(--color-deep-muted)]">Payment Method</span>
                    <span className="font-semibold text-[var(--color-deep)]">
                      {failureState.paymentMethod}
                    </span>
                  </div>
                )}
                {typeof failureState.amount === 'number' && (
                  <div className="flex justify-between">
                    <span className="text-[var(--color-deep-muted)]">Attempted Amount</span>
                    <span className="font-bold text-[var(--color-accent)]">
                      {currency}
                      {failureState.amount.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                to="/checkout"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Try again</span>
              </Link>
              <Link
                to="/cart"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full border border-[var(--color-deep)] text-[var(--color-deep)] text-sm font-semibold hover:bg-[var(--color-bg)] transition"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Back to Bag</span>
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 animate-pulse space-y-4">
        <div className="h-28 rounded-2xl bg-[var(--color-card)]" />
        <div className="h-64 rounded-2xl bg-[var(--color-card)]" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-8 text-center space-y-4">
          <h1 className="font-display text-3xl font-semibold text-[var(--color-deep)]">
            Order not found
          </h1>
          <p className="text-sm text-[var(--color-deep-muted)]">
            We couldn&apos;t find order <strong>{orderNumber}</strong> in local demo storage.
          </p>
          <Link
            to="/shop"
            className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <Breadcrumb
          items={[
            { label: 'Home', to: '/' },
            { label: 'Checkout', to: '/checkout' },
            { label: `Order ${order.orderNumber}` },
          ]}
        />
      </div>

      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Thank-you Header Card */}
        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6 sm:p-8 text-center space-y-4 shadow-xs">
          <div className="w-16 h-16 mx-auto rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-1.5">
            <span className="inline-block px-3 py-1 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-deep)] text-[11px] font-bold uppercase tracking-wider">
              {order.paymentStatus === 'Pending'
                ? 'Order Created · Payment Pending Verification'
                : order.paymentStatus === 'COD - Payable on Delivery'
                  ? 'COD Order Placed · Pending Store Confirmation'
                  : `Order ${order.status}`}
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
              Thank you for your order, {order.customer.name.split(' ')[0]}!
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
              Order Number:{' '}
              <strong className="text-[var(--color-deep)]">{order.orderNumber}</strong> · Placed
              on {new Date(order.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              to={`/track-order?order=${encodeURIComponent(order.orderNumber)}`}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
            >
              <Package className="w-4 h-4" />
              <span>Track order</span>
            </Link>
            <Link
              to="/shop"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full border border-[var(--color-deep)] text-[var(--color-deep)] text-sm font-semibold hover:bg-[var(--color-bg)] transition"
            >
              <span>Continue Shopping</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Address & Payment Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-2.5">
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
              Mobile: {order.customer.mobile} · Email: {order.customer.email}
            </p>
          </div>

          <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-deep)]">
              <CreditCard className="w-4 h-4 text-[var(--color-primary)]" />
              <span>Payment &amp; Dispatch (Simulated)</span>
            </div>
            <div className="space-y-1.5 text-xs sm:text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--color-deep-muted)]">Payment Method</span>
                <span className="font-semibold text-[var(--color-deep)]">
                  {order.paymentMethod}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-deep-muted)]">Payment Status</span>
                <span className="font-semibold text-[var(--color-deep)]">
                  {order.paymentStatus}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-deep-muted)]">Order Status</span>
                <span className="font-semibold text-[var(--color-primary)]">{order.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-deep-muted)]">Estimated Delivery</span>
                <span className="font-medium text-[var(--color-deep)]">
                  {order.tracking.estimatedDelivery}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Ordered Items + Totals */}
        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 space-y-5">
          <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
            Items Ordered
          </h2>

          <div className="divide-y divide-[var(--color-border)]">
            {order.items.map((item) => (
              <div key={item.variantSku} className="py-3.5 first:pt-0 flex items-center gap-3.5">
                <img
                  src={item.image}
                  alt={item.name}
                  className="w-16 aspect-[3/4] rounded-xl object-cover bg-[var(--color-bg)] border border-[var(--color-border)] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[var(--color-deep)]">{item.name}</p>
                  <p className="text-xs text-[var(--color-deep-muted)] mt-0.5">
                    {item.colour} · {SIZE_DISPLAY_LABELS[item.size] ?? item.size} · Qty{' '}
                    {item.quantity} × {currency}
                    {item.unitPrice.toLocaleString('en-IN')}
                  </p>
                </div>
                <p className="text-sm sm:text-base font-bold text-[var(--color-deep)] shrink-0">
                  {currency}
                  {item.lineTotal.toLocaleString('en-IN')}
                </p>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-[var(--color-border)] space-y-2 text-sm max-w-sm ml-auto">
            <div className="flex justify-between text-[var(--color-deep-muted)]">
              <span>Subtotal</span>
              <span className="font-medium text-[var(--color-deep)]">
                {currency}
                {order.subtotal.toLocaleString('en-IN')}
              </span>
            </div>

            {order.discount > 0 && (
              <div className="flex justify-between text-[var(--color-deep)]">
                <span>
                  Discount {order.couponCode ? `(${order.couponCode})` : ''}
                </span>
                <span className="font-semibold text-[var(--color-accent)]">
                  − {currency}
                  {order.discount.toLocaleString('en-IN')}
                </span>
              </div>
            )}

            <div className="flex justify-between text-[var(--color-deep-muted)]">
              <span>Shipping</span>
              <span className="font-medium text-[var(--color-deep)]">
                {order.shippingCharge === 0
                  ? 'Free'
                  : `${currency}${order.shippingCharge.toLocaleString('en-IN')}`}
              </span>
            </div>

            <div className="pt-2.5 border-t border-[var(--color-border)] flex justify-between items-baseline">
              <span className="font-semibold text-[var(--color-deep)]">Total Paid (Demo)</span>
              <span className="text-xl font-bold text-[var(--color-accent)]">
                {currency}
                {order.total.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
