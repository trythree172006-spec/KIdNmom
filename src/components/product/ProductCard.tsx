import React, { useState } from 'react';
import { Heart, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import { getTotalProductStock } from '@/services/catalogService';
import type { Product, ProductSize } from '@/types/store';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const navigate = useNavigate();
  const { addToCart, isWishlisted, toggleWishlist, settings } = useStore();

  const [selectedSize, setSelectedSize] = useState<ProductSize | null>(null);
  const [sizeHint, setSizeHint] = useState(false);
  const [busy, setBusy] = useState(false);

  const currency = settings?.currencySymbol ?? '₹';
  const wishlisted = isWishlisted(product.id);
  const totalStock =
    typeof product.totalStock === 'number'
      ? product.totalStock
      : getTotalProductStock(product);
  const soldOut = totalStock <= 0;
  const lowStockThreshold = settings?.lowStockMessageThreshold ?? 10;
  const showLowStock = !soldOut && totalStock <= lowStockThreshold;
  const hasDiscount = product.originalPrice > product.sellingPrice;
  const hasMultipleColours = product.colours.length > 1;
  const displayTitle = product.productCode
    ? `${product.name} ${product.productCode}`
    : product.name;

  const primaryImages = product.colours[0]?.images ?? [];
  const mainImage = primaryImages[0] ?? '';
  const hoverImage = primaryImages[1] ?? mainImage;

  const handleWishlistClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void toggleWishlist(product.id);
  };

  const handleSelectSize = (sz: ProductSize, available: boolean) => {
    if (!available) return;
    setSelectedSize((prev) => (prev === sz ? null : sz));
    setSizeHint(false);
  };

  const handleQuickAction = async (mode: 'cart' | 'buy') => {
    if (soldOut || busy) return;
    if (hasMultipleColours) {
      navigate(`/products/${product.slug}`);
      return;
    }
    if (!selectedSize) {
      setSizeHint(true);
      return;
    }
    const primaryColour = product.colours[0];
    const variant = primaryColour
      ? product.variants.find(
          (v) => v.colour === primaryColour.name && v.size === selectedSize && v.stock > 0
        )
      : product.variants.find((v) => v.size === selectedSize && v.stock > 0);

    if (!variant) {
      navigate(`/products/${product.slug}`);
      return;
    }

    setBusy(true);
    try {
      await addToCart(
        {
          id: `${product.id}-${variant.sku}`,
          productId: product.id,
          variantSku: variant.sku,
          name: product.name,
          slug: product.slug,
          image: primaryColour?.images[0] ?? mainImage,
          size: selectedSize,
          colour: variant.colour,
          unitPrice: product.sellingPrice,
          originalPrice: product.originalPrice,
          quantity: 1,
        },
        mode === 'buy' ? { openDrawer: false } : undefined
      );
      if (mode === 'buy') {
        navigate('/checkout');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="group flex flex-col bg-[var(--color-card)] rounded-2xl p-2 sm:p-2.5 border border-[var(--color-border)] hover:shadow-md transition-shadow duration-300 h-full">
      {/* 1. Portrait Photo */}
      <Link
        to={`/products/${product.slug}`}
        className="relative block aspect-[3/4] w-full overflow-hidden rounded-xl bg-[var(--color-bg)]"
      >
        <img
          src={mainImage}
          alt={product.name}
          loading="lazy"
          className="w-full h-full object-cover transition-transform duration-500 [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-[1.03]"
        />
        {hoverImage !== mainImage && (
          <img
            src={hoverImage}
            alt={`${product.name} alternate view`}
            loading="lazy"
            className="hover-swap-image absolute inset-0 w-full h-full object-cover"
          />
        )}

        {soldOut ? (
          <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-[10px] font-semibold tracking-wide uppercase">
            Sold out
          </span>
        ) : (hasDiscount && product.discountPercent > 0) || product.isNewArrival ? (
          <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1 max-w-[75%]">
            {hasDiscount && product.discountPercent > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--color-gold)] text-[var(--color-deep)] text-[10px] font-bold tracking-wide uppercase shadow-xs">
                {product.discountPercent}% OFF
              </span>
            )}
            {product.isNewArrival && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--color-gold)] text-[var(--color-deep)] text-[10px] font-bold tracking-wide uppercase shadow-xs">
                New
              </span>
            )}
          </div>
        ) : null}

        {/* Wishlist Heart: always visible on touch devices; hover-reveal on pointer devices */}
        <button
          type="button"
          onClick={handleWishlistClick}
          data-wishlisted={wishlisted ? 'true' : 'false'}
          aria-label={
            wishlisted
              ? `Remove ${product.name} from wishlist`
              : `Add ${product.name} to wishlist`
          }
          className={`wishlist-btn absolute top-2.5 right-2.5 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[var(--color-card)]/95 shadow-sm flex items-center justify-center cursor-pointer ${
            wishlisted
              ? 'text-[var(--color-accent)]'
              : 'text-[var(--color-deep)] hover:text-[var(--color-accent)]'
          }`}
        >
          <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
        </button>
      </Link>

      {/* Content Stack */}
      <div className="pt-2.5 pb-1 px-0.5 flex-1 flex flex-col gap-1.5">
        {/* 2. Size Chips (all product sizes) */}
        {product.sizes.length > 0 && (
          <div
            role="group"
            aria-label="Select size"
            className="flex flex-wrap gap-1"
          >
            {product.sizes.map((sz) => {
              const sizeInStock = product.variants.some(
                (v) => v.size === sz && v.stock > 0
              );
              const isSelected = selectedSize === sz && sizeInStock;
              const label = product.sizeLabels?.[sz] || SIZE_DISPLAY_LABELS[sz] || sz;

              return (
                <button
                  key={sz}
                  type="button"
                  disabled={!sizeInStock}
                  aria-pressed={sizeInStock ? isSelected : undefined}
                  onClick={() => handleSelectSize(sz, sizeInStock)}
                  title={!sizeInStock ? `${label} out of stock` : `Select size ${label}`}
                  className={`relative inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] sm:text-[11px] font-semibold transition ${
                    !sizeInStock
                      ? 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-deep-muted)] line-through opacity-75 cursor-not-allowed'
                      : isSelected
                        ? 'border-[var(--color-deep)] bg-[var(--color-deep)] text-[var(--color-card)] cursor-pointer'
                        : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-deep)] hover:border-[var(--color-deep)] cursor-pointer'
                  }`}
                >
                  <span>{label}</span>
                  {!sizeInStock && (
                    <X
                      aria-hidden="true"
                      className="w-2.5 h-2.5 text-[var(--color-accent)] shrink-0"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* 3. Name + Product Code */}
        <Link
          to={`/products/${product.slug}`}
          className="text-xs sm:text-sm font-medium text-[var(--color-deep)] leading-snug line-clamp-2 hover:underline underline-offset-2"
        >
          {displayTitle}
        </Link>

        {/* 4. Regular Price (struck through, hidden if no discount) then Sale Price */}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          {hasDiscount && (
            <span className="text-[11px] sm:text-xs line-through text-[var(--color-deep-muted)]">
              {currency}
              {product.originalPrice.toLocaleString('en-IN')}
            </span>
          )}
          <span className="text-sm sm:text-[15px] font-bold text-[var(--color-accent)]">
            {currency}
            {product.sellingPrice.toLocaleString('en-IN')}
          </span>
        </div>

        {/* 5. Low-stock or Sold-out line (NO free shipping line on cards) */}
        {soldOut ? (
          <p className="text-[11px] font-semibold text-[var(--color-accent)]">Sold out</p>
        ) : showLowStock ? (
          <p className="text-[11px] font-semibold text-[var(--color-accent)]">
            🔥 Just {totalStock} left.
          </p>
        ) : null}

        {sizeHint && !soldOut && !hasMultipleColours && (
          <p
            role="alert"
            className="text-[11px] font-semibold text-[var(--color-accent)]"
          >
            Select a size
          </p>
        )}

        {/* 6. Two Buttons Side by Side */}
        <div className="grid grid-cols-2 gap-1.5 sm:gap-2 mt-auto pt-1.5">
          <button
            type="button"
            disabled={soldOut || busy}
            onClick={() => void handleQuickAction('buy')}
            className="py-2 px-1.5 rounded-lg border border-[var(--color-deep)] bg-transparent text-[var(--color-deep)] text-[11px] sm:text-xs font-semibold transition hover:bg-[var(--color-bg)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            Buy Now
          </button>
          <button
            type="button"
            disabled={soldOut || busy}
            onClick={() => void handleQuickAction('cart')}
            className="py-2 px-1.5 rounded-lg bg-[var(--color-deep)] text-[var(--color-card)] text-[11px] sm:text-xs font-semibold transition hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            Add to cart
          </button>
        </div>
      </div>
    </article>
  );
};
