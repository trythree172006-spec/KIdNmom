import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import { getCoupons, STORE_UPDATED_EVENT } from '@/services';
import type { Coupon } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

export const CartPage: React.FC = () => {
  usePageMeta(
    'Shopping Bag',
    'Review your shopping bag, apply promo codes, and check free shipping eligibility.'
  );
  const navigate = useNavigate();
  const {
    cart,
    quote,
    cartCount,
    cartSubtotal,
    settings,
    appliedCouponCode,
    applyCoupon,
    removeCoupon,
    updateCartQuantity,
    removeFromCart,
    showToast,
  } = useStore();

  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [couponInput, setCouponInput] = useState(appliedCouponCode ?? '');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  useEffect(() => {
    setCouponInput(appliedCouponCode ?? '');
  }, [appliedCouponCode]);

  useEffect(() => {
    const load = () => {
      void getCoupons(false).then(setCoupons).catch(() => undefined);
    };
    load();
    window.addEventListener(STORE_UPDATED_EVENT, load);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, load);
  }, []);

  const currency = settings?.currencySymbol ?? '₹';
  const offer = quote?.offer ?? null;
  const couponMessage = quote?.coupon?.message ?? null;
  const couponDiscount = quote?.coupon?.discountAmount ?? 0;
  const subtotal = quote?.subtotal ?? cartSubtotal;
  const discount = quote?.discount ?? 0;
  const shippingCharge = quote?.shippingCharge ?? 0;
  const total = quote?.total ?? subtotal;
  const freeShippingThreshold = quote?.freeShippingThreshold ?? settings?.freeShippingThreshold ?? 1499;
  const amountForFreeShipping = quote?.amountForFreeShipping ?? 0;
  const freeShippingUnlocked = quote?.freeShippingUnlocked ?? false;
  const freeShippingProgressPct = quote?.freeShippingProgressPct ?? 0;
  const hasStockIssue = quote?.hasStockIssue ?? false;

  const handleApplyCoupon = async (codeToTry?: string) => {
    const code = (codeToTry ?? couponInput).trim().toUpperCase();
    if (!code) {
      setCouponError('Enter a coupon code.');
      return;
    }
    setValidatingCoupon(true);
    setCouponError(null);
    try {
      const msg = await applyCoupon(code);
      setCouponInput(code);
      showToast(msg, 'success');
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Unable to apply coupon.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = async () => {
    try {
      await removeCoupon();
      setCouponInput('');
      setCouponError(null);
      showToast('Coupon removed', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove coupon.', 'error');
    }
  };

  const handleProceedToCheckout = () => {
    if (hasStockIssue) {
      showToast('Please update or remove out-of-stock items before checkout.', 'error');
      return;
    }
    navigate('/checkout');
  };

  return (
    <div className="pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <Breadcrumb items={[{ label: 'Home', to: '/' }, { label: 'Shopping Bag' }]} />
      </div>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
              Your Shopping Bag
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
              {cartCount === 0
                ? 'No items currently in your bag'
                : `${cartCount} ${cartCount === 1 ? 'item' : 'items'} ready for simulated checkout`}
            </p>
          </div>

          {cart.length > 0 && (
            <Link
              to="/shop"
              className="text-xs sm:text-sm font-semibold text-[var(--color-deep)] hover:text-[var(--color-primary)] underline underline-offset-4"
            >
              Continue shopping
            </Link>
          )}
        </div>

        {cart.length === 0 ? (
          <div className="max-w-xl mx-auto bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-8 sm:p-12 text-center shadow-xs my-6">
            <div className="w-16 h-16 mx-auto rounded-full bg-[var(--color-bg)] flex items-center justify-center text-[var(--color-primary)] mb-4">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)] mb-2">
              Your shopping bag is empty
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] leading-relaxed mb-6">
              Explore organic cotton maternity wear, newborn essentials, and coordinated Mom &amp; Me sets.
            </p>
            <Link
              to="/shop"
              className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
            >
              <span>Continue Shopping</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Cart Lines */}
            <div className="lg:col-span-8 space-y-4">
              {/* Bundle offer banner (shown automatically only when present in data) */}
              {offer && (
                <div className="rounded-2xl bg-[var(--color-primary-soft)] border border-[var(--color-primary)] px-4 py-3 flex items-center gap-3 text-xs sm:text-sm text-[var(--color-deep)]">
                  <Sparkles className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
                  <div>
                    <span className="font-semibold">Automatic Offer: </span>
                    <span>{offer.title}</span>
                    {offer.discountAmount > 0 && couponDiscount === 0 && (
                      <span className="ml-2 font-bold text-[var(--color-accent)]">
                        (− {currency}
                        {offer.discountAmount.toLocaleString('en-IN')} applied)
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Free Shipping Banner */}
              <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--color-deep)]">
                  <Truck className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
                  {freeShippingUnlocked ? (
                    <span>
                      Congratulations! You&apos;ve unlocked <strong>Free Shipping</strong> on this order.
                    </span>
                  ) : (
                    <span>
                      Add{' '}
                      <strong className="text-[var(--color-accent)]">
                        {currency}
                        {amountForFreeShipping.toLocaleString('en-IN')}
                      </strong>{' '}
                      more for free shipping (orders above {currency}
                      {freeShippingThreshold.toLocaleString('en-IN')}).
                    </span>
                  )}
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--color-bg)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
                    style={{ width: `${freeShippingProgressPct}%` }}
                  />
                </div>
              </div>

              {/* Cart Items List */}
              <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] divide-y divide-[var(--color-border)]">
                {cart.map((item) => {
                  const maxStock = item.availableStock;
                  const isOut = item.issue === 'UNAVAILABLE' || item.issue === 'OUT_OF_STOCK';
                  const exceedsStock = item.issue === 'EXCEEDS_STOCK';
                  const lineTotal = item.lineTotal;
                  const lineOriginalTotal = item.originalPrice * item.quantity;

                  return (
                    <div key={item.id} className="p-4 sm:p-5 flex gap-4">
                      <Link
                        to={`/products/${item.slug}`}
                        className="w-20 sm:w-24 aspect-[3/4] rounded-xl overflow-hidden bg-[var(--color-bg)] border border-[var(--color-border)] shrink-0"
                      >
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      </Link>

                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link
                              to={`/products/${item.slug}`}
                              className="text-sm sm:text-base font-semibold text-[var(--color-deep)] hover:underline"
                            >
                              {item.name}
                            </Link>
                            <p className="text-xs text-[var(--color-deep-muted)] mt-0.5">
                              Colour: <span className="text-[var(--color-deep)]">{item.colour}</span> ·
                              Size:{' '}
                              <span className="text-[var(--color-deep)]">
                                {SIZE_DISPLAY_LABELS[item.size] ?? item.size}
                              </span>
                            </p>
                            <p className="text-xs text-[var(--color-deep-muted)] mt-1">
                              Unit price:{' '}
                              <span className="font-semibold text-[var(--color-deep)]">
                                {currency}
                                {item.unitPrice.toLocaleString('en-IN')}
                              </span>
                              {item.originalPrice > item.unitPrice && (
                                <span className="ml-1.5 line-through">
                                  {currency}
                                  {item.originalPrice.toLocaleString('en-IN')}
                                </span>
                              )}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => void removeFromCart(item.id)}
                            aria-label={`Remove ${item.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs text-[var(--color-deep-muted)] hover:text-[var(--color-accent)] hover:bg-[var(--color-bg)] transition cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Remove</span>
                          </button>
                        </div>

                        {(isOut || exceedsStock) && (
                          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent)]">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isOut
                                ? 'This variant is now out of stock. Please remove it to proceed.'
                                : `Only ${maxStock} left in stock. Please reduce quantity.`}
                            </span>
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <div className="inline-flex items-center rounded-full border border-[var(--color-border)] bg-[var(--color-bg)]">
                              <button
                                type="button"
                                aria-label={`Decrease quantity for ${item.name}`}
                                disabled={item.quantity <= 1}
                                onClick={() => void updateCartQuantity(item.id, item.quantity - 1)}
                                className="p-2 text-[var(--color-deep)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-8 text-center text-xs sm:text-sm font-semibold text-[var(--color-deep)]">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase quantity for ${item.name}`}
                                disabled={isOut || item.quantity >= maxStock}
                                onClick={() => {
                                  if (item.quantity >= maxStock) {
                                    showToast(`Only ${maxStock} available in this variant`, 'info');
                                    return;
                                  }
                                  void updateCartQuantity(item.id, item.quantity + 1);
                                }}
                                className="p-2 text-[var(--color-deep)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {!isOut && maxStock <= 5 && (
                              <span className="text-[11px] font-medium text-[var(--color-accent)]">
                                Only {maxStock} in stock
                              </span>
                            )}
                          </div>

                          <div className="text-right">
                            <p className="text-base sm:text-lg font-bold text-[var(--color-accent)]">
                              {currency}
                              {lineTotal.toLocaleString('en-IN')}
                            </p>
                            {lineOriginalTotal > lineTotal && (
                              <p className="text-xs line-through text-[var(--color-deep-muted)]">
                                {currency}
                                {lineOriginalTotal.toLocaleString('en-IN')}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Coupons & Order Summary */}
            <aside className="lg:col-span-4 space-y-4">
              {/* Coupon Box */}
              <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-3.5">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-[var(--color-primary)]" />
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--color-deep)]">
                    Apply Coupon
                  </h2>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleApplyCoupon();
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value.toUpperCase());
                      setCouponError(null);
                    }}
                    placeholder="Enter code (e.g. MOM10)"
                    aria-label="Coupon code"
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)] uppercase focus:outline-none focus:border-[var(--color-primary)]"
                  />
                  <button
                    type="submit"
                    disabled={validatingCoupon}
                    className="px-4 py-2 rounded-xl bg-[var(--color-deep)] text-[var(--color-card)] text-xs sm:text-sm font-semibold hover:opacity-90 transition cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    {validatingCoupon ? 'Checking…' : 'Apply'}
                  </button>
                </form>

                {couponMessage && appliedCouponCode && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--color-primary-soft)] text-xs text-[var(--color-deep)]">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" />
                      {couponMessage}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveCoupon()}
                      aria-label="Remove applied coupon"
                      className="p-0.5 rounded-full hover:bg-[var(--color-card)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {couponError && (
                  <p role="alert" className="text-xs font-semibold text-[var(--color-accent)]">
                    {couponError}
                  </p>
                )}

                {/* Sample Coupons from Data */}
                {coupons.filter((c) => c.type !== 'tiered' && c.type !== 'bogo').length > 0 && (
                  <div className="pt-1 space-y-1.5">
                    <p className="text-[11px] font-medium text-[var(--color-deep-muted)]">
                      Available coupons:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {coupons
                        .filter((c) => c.type !== 'tiered' && c.type !== 'bogo')
                        .map((cpn) => (
                          <button
                            key={cpn.id}
                            type="button"
                            onClick={() => void handleApplyCoupon(cpn.code)}
                            title={cpn.description}
                            className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition cursor-pointer ${
                              appliedCouponCode === cpn.code
                                ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                                : 'border-dashed border-[var(--color-primary)] bg-[var(--color-bg)] text-[var(--color-deep)] hover:bg-[var(--color-primary-soft)]'
                            }`}
                          >
                            {cpn.code}
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Price Summary */}
              <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 space-y-4">
                <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                  Order Summary
                </h2>

                <div className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between text-[var(--color-deep-muted)]">
                    <span>Subtotal ({cartCount} {cartCount === 1 ? 'item' : 'items'})</span>
                    <span className="font-medium text-[var(--color-deep)]">
                      {currency}
                      {subtotal.toLocaleString('en-IN')}
                    </span>
                  </div>

                  {discount > 0 && (
                    <div className="flex items-center justify-between text-[var(--color-deep)]">
                      <span>
                        {appliedCouponCode
                          ? `Discount (${appliedCouponCode})`
                          : `Offer Discount (${offer?.code ?? 'Auto'})`}
                      </span>
                      <span className="font-semibold text-[var(--color-accent)]">
                        − {currency}
                        {discount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[var(--color-deep-muted)]">
                    <span>Shipping</span>
                    <span className="font-medium text-[var(--color-deep)]">
                      {shippingCharge === 0 ? (
                        <span className="font-semibold text-[var(--color-primary)]">Free</span>
                      ) : (
                        `${currency}${shippingCharge.toLocaleString('en-IN')}`
                      )}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-[var(--color-border)] flex items-baseline justify-between">
                    <span className="text-sm font-semibold text-[var(--color-deep)]">
                      Total Payable
                    </span>
                    <span className="text-xl font-bold text-[var(--color-accent)]">
                      {currency}
                      {total.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {hasStockIssue && (
                  <p className="text-xs font-semibold text-[var(--color-accent)]">
                    Resolve stock warnings in your bag before checking out.
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleProceedToCheckout}
                  disabled={hasStockIssue}
                  className="w-full py-3.5 px-6 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold flex items-center justify-center gap-2 hover:bg-[var(--color-primary-hover)] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-[11px] text-center text-[var(--color-deep-muted)]">
                  Demo Storefront · {settings?.estimatedDeliveryText ?? '3–6 business days'}
                </p>
              </div>
            </aside>
          </div>
        )}
      </section>
    </div>
  );
};
