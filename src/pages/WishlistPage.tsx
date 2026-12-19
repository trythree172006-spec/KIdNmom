import React, { useEffect, useState } from 'react';
import { ArrowRight, Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { useStore } from '@/context/StoreContext';
import { getProducts, isProductInStock, STORE_UPDATED_EVENT } from '@/services';
import type { Product } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

export const WishlistPage: React.FC = () => {
  usePageMeta('Saved Wishlist', 'Your saved maternity, baby, and kids favourites.');
  const { wishlist, toggleWishlist, settings } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () => {
      void getProducts().then((all) => {
        setProducts(all);
        setLoading(false);
      });
    };
    load();
    window.addEventListener(STORE_UPDATED_EVENT, load);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, load);
  }, []);

  const savedProducts = wishlist
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  const currency = settings?.currencySymbol ?? '₹';

  return (
    <div className="pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <Breadcrumb items={[{ label: 'Home', to: '/' }, { label: 'Wishlist' }]} />
      </div>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
              Saved Wishlist
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
              {savedProducts.length === 0
                ? 'Your saved favourites will appear here'
                : `${savedProducts.length} saved ${savedProducts.length === 1 ? 'piece' : 'pieces'}`}
            </p>
          </div>

          {savedProducts.length > 0 && (
            <Link
              to="/shop"
              className="text-xs sm:text-sm font-semibold text-[var(--color-deep)] hover:text-[var(--color-primary)] underline underline-offset-4"
            >
              Continue shopping
            </Link>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 animate-pulse">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="aspect-[3/4] rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)]"
              />
            ))}
          </div>
        ) : savedProducts.length === 0 ? (
          <div className="max-w-xl mx-auto bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-8 sm:p-12 text-center shadow-xs my-6">
            <div className="w-16 h-16 mx-auto rounded-full bg-[var(--color-bg)] flex items-center justify-center text-[var(--color-primary)] mb-4">
              <Heart className="w-8 h-8" />
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)] mb-2">
              Your wishlist is empty
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] leading-relaxed mb-6">
              Tap the heart icon on any maternity, baby, or kids outfit to save it for later.
            </p>
            <Link
              to="/shop"
              className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
            >
              <span>Explore Collections</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {savedProducts.map((product) => {
              const primaryImage = product.colours[0]?.images[0] ?? '';
              const inStock = isProductInStock(product);

              return (
                <article
                  key={product.id}
                  className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-2.5 sm:p-3 flex flex-col justify-between gap-3 hover:shadow-md transition-shadow"
                >
                  <div>
                    <Link
                      to={`/products/${product.slug}`}
                      className="relative block aspect-[3/4] w-full rounded-xl overflow-hidden bg-[var(--color-bg)]"
                    >
                      <img
                        src={primaryImage}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                      {!inStock && (
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-[10px] font-semibold uppercase tracking-wide">
                          Out of Stock
                        </span>
                      )}
                    </Link>

                    <div className="pt-2.5 px-0.5 space-y-1">
                      <Link
                        to={`/products/${product.slug}`}
                        className="text-xs sm:text-sm font-semibold text-[var(--color-deep)] leading-snug line-clamp-2 hover:underline"
                      >
                        {product.name}
                      </Link>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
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
                          <span className="px-1.5 py-0.5 rounded bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-[10px] font-bold">
                            {product.discountPercent}% OFF
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    <Link
                      to={`/products/${product.slug}`}
                      className="w-full py-2 px-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[var(--color-primary-hover)] transition text-center"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                      <span>Move to cart</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => void toggleWishlist(product.id)}
                      className="w-full py-2 px-3 rounded-full border border-[var(--color-border)] text-[var(--color-deep-muted)] hover:text-[var(--color-accent)] hover:border-[var(--color-accent)] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Remove</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
