import React, { useEffect } from 'react';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, Truck, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';

export const CartDrawer: React.FC = () => {
  const navigate = useNavigate();
  const {
    cart,
    quote,
    cartCount,
    cartSubtotal,
    settings,
    isCartOpen,
    setIsCartOpen,
    updateCartQuantity,
    removeFromCart,
    showToast,
  } = useStore();

  useEffect(() => {
    if (!isCartOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCartOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCartOpen, setIsCartOpen]);

  if (!isCartOpen) return null;

  const currency = settings?.currencySymbol ?? '₹';
  const freeShippingUnlocked = quote?.freeShippingUnlocked ?? false;
  const amountForFreeShipping = quote?.amountForFreeShipping ?? 0;
  const freeShippingProgressPct = quote?.freeShippingProgressPct ?? 0;
  const discount = quote?.discount ?? 0;
  const discountedSubtotal = quote?.discountedSubtotal ?? cartSubtotal;
  const discountLabel =
    quote?.discountSource === 'coupon' && quote.coupon
      ? `Coupon (${quote.coupon.code})`
      : quote?.offer
        ? `Offer (${quote.offer.code})`
        : null;
  const hasStockIssue = quote?.hasStockIssue ?? false;

  const handleClose = () => setIsCartOpen(false);

  const handleCheckout = () => {
    if (hasStockIssue) {
      showToast('Please update or remove out-of-stock items first.', 'error');
      return;
    }
    setIsCartOpen(false);
    navigate('/checkout');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--color-deep)]/45 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag drawer"
      onClick={handleClose}
    >
      <aside
        className="w-full max-w-md h-full bg-[var(--color-card)] text-[var(--color-deep)] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[var(--color-primary)]" />
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              Shopping Bag
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-[var(--color-bg)] text-xs font-semibold text-[var(--color-deep)]">
              {cartCount}
            </span>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close shopping bag"
            className="p-1.5 rounded-full hover:bg-[var(--color-bg)] text-[var(--color-deep)] transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free Shipping Meter */}
        {cart.length > 0 && (
          <div className="px-5 py-3 bg-[var(--color-bg)] border-b border-[var(--color-border)] space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--color-deep)]">
              <Truck className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
              {freeShippingUnlocked ? (
                <span>
                  You&apos;ve unlocked <strong>Free Shipping</strong>!
                </span>
              ) : (
                <span>
                  Add{' '}
                  <strong className="text-[var(--color-accent)]">
                    {currency}
                    {amountForFreeShipping.toLocaleString('en-IN')}
                  </strong>{' '}
                  more for free shipping
                </span>
              )}
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--color-card)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
                style={{ width: `${freeShippingProgressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Drawer Items */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <div className="w-14 h-14 rounded-full bg-[var(--color-bg)] flex items-center justify-center text-[var(--color-primary)] mb-4">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <h3 className="font-display text-2xl font-semibold text-[var(--color-deep)] mb-1.5">
                Your bag is empty
              </h3>
              <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mb-6 max-w-xs">
                Discover breathable organic cotton clothing for mothers, babies, and kids.
              </p>
              <Link
                to="/shop"
                onClick={handleClose}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
              >
                <span>Continue Shopping</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            cart.map((item) => {
              const maxStock = item.availableStock;
              const isOut = item.issue === 'UNAVAILABLE' || item.issue === 'OUT_OF_STOCK';
              const exceedsStock = item.issue === 'EXCEEDS_STOCK';

              return (
                <div
                  key={item.id}
                  className="flex gap-3.5 pb-4 border-b last:border-b-0 border-[var(--color-border)]"
                >
                  <Link
                    to={`/products/${item.slug}`}
                    onClick={handleClose}
                    className="w-20 aspect-[3/4] rounded-xl overflow-hidden bg-[var(--color-bg)] border border-[var(--color-border)] shrink-0"
                  >
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </Link>

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to={`/products/${item.slug}`}
                          onClick={handleClose}
                          className="text-sm font-semibold text-[var(--color-deep)] hover:underline line-clamp-2"
                        >
                          {item.name}
                        </Link>
                        <p className="text-xs text-[var(--color-deep-muted)] mt-0.5">
                          {item.colour} · {SIZE_DISPLAY_LABELS[item.size] ?? item.size}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void removeFromCart(item.id)}
                        aria-label={`Remove ${item.name} from bag`}
                        className="p-1 rounded-full text-[var(--color-deep-muted)] hover:text-[var(--color-accent)] hover:bg-[var(--color-bg)] transition cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {(isOut || exceedsStock) && (
                      <p className="text-[11px] font-semibold text-[var(--color-accent)]">
                        {isOut
                          ? 'Currently out of stock — please remove item'
                          : `Only ${maxStock} left in stock — reduce quantity`}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      {/* Quantity Stepper */}
                      <div className="inline-flex items-center rounded-full border border-[var(--color-border)] bg-[var(--color-bg)]">
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${item.name}`}
                          disabled={item.quantity <= 1}
                          onClick={() => void updateCartQuantity(item.id, item.quantity - 1)}
                          className="p-1.5 text-[var(--color-deep)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-7 text-center text-xs font-semibold text-[var(--color-deep)]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity of ${item.name}`}
                          disabled={isOut || item.quantity >= maxStock}
                          onClick={() => {
                            if (item.quantity >= maxStock) {
                              showToast(`Only ${maxStock} available in this variant`, 'info');
                              return;
                            }
                            void updateCartQuantity(item.id, item.quantity + 1);
                          }}
                          className="p-1.5 text-[var(--color-deep)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-bold text-[var(--color-accent)]">
                          {currency}
                          {item.lineTotal.toLocaleString('en-IN')}
                        </p>
                        {item.quantity > 1 && (
                          <p className="text-[11px] text-[var(--color-deep-muted)]">
                            {currency}
                            {item.unitPrice.toLocaleString('en-IN')} each
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Drawer Footer */}
        {cart.length > 0 && (
          <div className="px-5 py-4 border-t border-[var(--color-border)] bg-[var(--color-card)] space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-[var(--color-deep-muted)]">Subtotal</span>
              <span className="font-semibold text-[var(--color-deep)]">
                {currency}
                {cartSubtotal.toLocaleString('en-IN')}
              </span>
            </div>
            {discount > 0 && discountLabel && (
              <div className="flex items-center justify-between text-xs text-[var(--color-deep)]">
                <span>{discountLabel}</span>
                <span className="font-bold text-[var(--color-accent)]">
                  − {currency}
                  {discount.toLocaleString('en-IN')}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-[var(--color-deep)]">Estimated Total</span>
              <span className="text-lg font-bold text-[var(--color-accent)]">
                {currency}
                {discountedSubtotal.toLocaleString('en-IN')}
              </span>
            </div>
            <p className="text-[11px] text-[var(--color-deep-muted)]">
              Coupons &amp; shipping calculated on the Cart and Checkout pages.
            </p>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Link
                to="/cart"
                onClick={handleClose}
                className="py-2.5 px-4 rounded-full border border-[var(--color-deep)] text-[var(--color-deep)] text-xs sm:text-sm font-semibold text-center hover:bg-[var(--color-bg)] transition"
              >
                View Cart
              </Link>
              <button
                type="button"
                onClick={handleCheckout}
                className="py-2.5 px-4 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
              >
                Checkout
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
