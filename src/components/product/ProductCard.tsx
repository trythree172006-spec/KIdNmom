import React from 'react';
import { Heart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import { isProductInStock } from '@/services/catalogService';
import type { Product } from '@/types/store';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { isWishlisted, toggleWishlist, settings } = useStore();
  const currency = settings?.currencySymbol ?? '₹';
  const wishlisted = isWishlisted(product.id);
  const inStock = isProductInStock(product);

  const primaryImages = product.colours[0]?.images ?? [];
  const mainImage = primaryImages[0] ?? '';
  const hoverImage = primaryImages[1] ?? mainImage;

  const availableSizes = product.sizes.filter((size) =>
    product.variants.some((v) => v.size === size && v.stock > 0)
  );
  const stackedSizes = availableSizes.slice(0, 4);

  const handleWishlistClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void toggleWishlist(product.id);
  };

  return (
    <article className="group flex flex-col bg-[var(--color-card)] rounded-2xl p-2 sm:p-2.5 border border-[var(--color-border)] hover:shadow-md transition-shadow duration-300">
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

        {/* Top-left subtle status tag if Out of Stock or New */}
        {!inStock ? (
          <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-[10px] font-semibold tracking-wide uppercase">
            Out of Stock
          </span>
        ) : product.isNewArrival ? (
          <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[var(--color-card)]/95 text-[var(--color-deep)] text-[10px] font-semibold tracking-wide uppercase border border-[var(--color-border)]">
            New
          </span>
        ) : null}

        {/* Wishlist Heart Icon: always visible on touch devices; hover-reveal on pointer devices */}
        <button
          type="button"
          onClick={handleWishlistClick}
          data-wishlisted={wishlisted ? 'true' : 'false'}
          aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
          className={`wishlist-btn absolute top-2.5 right-2.5 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[var(--color-card)]/95 shadow-sm flex items-center justify-center cursor-pointer ${
            wishlisted
              ? 'text-[var(--color-accent)]'
              : 'text-[var(--color-deep)] hover:text-[var(--color-accent)]'
          }`}
        >
          <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
        </button>

        {/* Stacked Size Tags on Lower-Left */}
        {inStock && stackedSizes.length > 0 && (
          <div
            aria-label="Available sizes"
            className="absolute bottom-2 left-2 flex flex-col gap-1 pointer-events-none"
          >
            {stackedSizes.map((sz) => (
              <span
                key={sz}
                className="inline-block w-fit px-1.5 py-0.5 rounded bg-[var(--color-card)]/95 text-[var(--color-deep)] text-[9px] sm:text-[10px] font-semibold tracking-tight shadow-xs border border-[var(--color-border)]"
              >
                {product.sizeLabels?.[sz] || SIZE_DISPLAY_LABELS[sz]}
              </span>
            ))}
            {availableSizes.length > 4 && (
              <span className="inline-block w-fit px-1.5 py-0.5 rounded bg-[var(--color-card)]/95 text-[var(--color-deep)] text-[9px] font-semibold border border-[var(--color-border)]">
                +{availableSizes.length - 4}
              </span>
            )}
          </div>
        )}
      </Link>

      {/* Product Info */}
      <div className="pt-2.5 pb-1 px-1 flex-1 flex flex-col justify-between gap-1.5">
        <Link
          to={`/products/${product.slug}`}
          className="text-xs sm:text-sm font-medium text-[var(--color-deep)] leading-snug line-clamp-2 hover:underline underline-offset-2"
        >
          {product.name}
        </Link>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm sm:text-[15px] font-bold text-[var(--color-accent)]">
            {currency}
            {product.sellingPrice.toLocaleString('en-IN')}
          </span>

          {product.originalPrice > product.sellingPrice && (
            <span className="text-[11px] sm:text-xs line-through text-[var(--color-deep-muted)]">
              {currency}
              {product.originalPrice.toLocaleString('en-IN')}
            </span>
          )}

          {product.discountPercent > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-[10px] sm:text-[11px] font-bold">
              {product.discountPercent}% OFF
            </span>
          )}
        </div>
      </div>
    </article>
  );
};
