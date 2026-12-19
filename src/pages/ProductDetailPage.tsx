import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  ChevronDown,
  Heart,
  Minus,
  Plus,
  Ruler,
  ShoppingBag,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { ImageZoomGallery } from '@/components/product/ImageZoomGallery';
import { NotifyMeModal } from '@/components/product/NotifyMeModal';
import { ProductCarousel } from '@/components/product/ProductCarousel';
import { ReviewSection } from '@/components/product/ReviewSection';
import { SizeGuideModal } from '@/components/product/SizeGuideModal';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import {
  addRecentlyViewed,
  getCategories,
  getCoupons,
  getPolicyPage,
  getProductBySlug,
  getProducts,
  getRecentlyViewed,
  getRelatedProducts,
  STORE_UPDATED_EVENT,
} from '@/services';
import type { Category, Coupon, PolicyPage, Product, ProductSize } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';
import { NotFoundPage } from './NotFoundPage';

type AccordionKey = 'description' | 'fabric' | 'specs' | 'delivery';

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const {
    settings,
    addToCart,
    isWishlisted,
    toggleWishlist,
    showToast,
  } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [recentlyViewedProducts, setRecentlyViewedProducts] = useState<Product[]>([]);
  const [shippingPolicy, setShippingPolicy] = useState<PolicyPage | null>(null);
  const [returnPolicy, setReturnPolicy] = useState<PolicyPage | null>(null);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [selectedColour, setSelectedColour] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<ProductSize | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [openAccordions, setOpenAccordions] = useState<AccordionKey[]>(['description']);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [notifyModalOpen, setNotifyModalOpen] = useState(false);

  usePageMeta(
    product?.name ?? (notFound ? 'Product Not Found' : 'Product Details'),
    product?.shortTagline
  );

  const loadProductPage = useCallback(async () => {
    if (!slug) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    const found = await getProductBySlug(slug);
    if (!found || !found.enabled) {
      setProduct(null);
      setNotFound(true);
      setLoading(false);
      return;
    }

    setNotFound(false);
    setProduct(found);

    // Default colour on first load or if current colour no longer exists
    setSelectedColour((prev) =>
      prev && found.colours.some((c) => c.name === prev)
        ? prev
        : found.colours[0]?.name ?? ''
    );
    setSelectedSize(null);
    setQuantity(1);
    setSelectionError(null);

    await addRecentlyViewed(found.id);

    const [cats, related, recentIds, allProds, shipPol, retPol, allCoupons] = await Promise.all([
      getCategories(true),
      getRelatedProducts(found.id, 8),
      getRecentlyViewed(),
      getProducts(),
      getPolicyPage('shipping'),
      getPolicyPage('return-refund'),
      getCoupons(false),
    ]);

    setCategory(cats.find((c) => c.id === found.categoryId) ?? null);
    // Strict same-category first, fallback to related
    const sameCatRelated = related.filter((p) => p.categoryId === found.categoryId);
    setRelatedProducts(sameCatRelated.length > 0 ? sameCatRelated : related);

    const recentProds = recentIds
      .filter((id) => id !== found.id)
      .map((id) => allProds.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
    setRecentlyViewedProducts(recentProds);

    setShippingPolicy(shipPol);
    setReturnPolicy(retPol);
    setCoupons(allCoupons);
    setLoading(false);
  }, [slug]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    void loadProductPage();
  }, [loadProductPage]);

  useEffect(() => {
    const onStoreUpdate = () => {
      if (!slug) return;
      void Promise.all([getProductBySlug(slug), getCategories(true), getCoupons(false)]).then(
        ([updated, cats, allCoupons]) => {
          setCoupons(allCoupons);
          if (updated && updated.enabled) {
            setProduct(updated);
            setCategory(cats.find((c) => c.id === updated.categoryId) ?? null);
          } else {
            setProduct(null);
            setNotFound(true);
          }
        }
      );
    };
    window.addEventListener(STORE_UPDATED_EVENT, onStoreUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onStoreUpdate);
  }, [slug]);

  const activeColourObj = useMemo(() => {
    if (!product) return null;
    return product.colours.find((c) => c.name === selectedColour) ?? product.colours[0] ?? null;
  }, [product, selectedColour]);

  const colourVariants = useMemo(() => {
    if (!product || !activeColourObj) return [];
    return product.variants.filter((v) => v.colour === activeColourObj.name);
  }, [product, activeColourObj]);

  const colourTotalStock = useMemo(
    () => colourVariants.reduce((sum, v) => sum + Math.max(0, v.stock), 0),
    [colourVariants]
  );

  const selectedVariant = useMemo(() => {
    if (!product || !activeColourObj || !selectedSize) return null;
    return (
      product.variants.find(
        (v) => v.colour === activeColourObj.name && v.size === selectedSize
      ) ?? null
    );
  }, [product, activeColourObj, selectedSize]);

  const outOfStockSizes = useMemo(() => {
    if (!product) return [];
    return product.sizes.filter((sz) => {
      const v = colourVariants.find((item) => item.size === sz);
      return !v || v.stock <= 0;
    });
  }, [product, colourVariants]);

  const handleColourChange = (colourName: string) => {
    setSelectedColour(colourName);
    setSelectionError(null);
    if (product && selectedSize) {
      const match = product.variants.find(
        (v) => v.colour === colourName && v.size === selectedSize
      );
      if (!match || match.stock <= 0) {
        setSelectedSize(null);
        setQuantity(1);
      } else if (quantity > match.stock) {
        setQuantity(match.stock);
      }
    }
  };

  const handleSizeSelect = (sz: ProductSize) => {
    setSelectedSize(sz);
    setSelectionError(null);
    const v = colourVariants.find((item) => item.size === sz);
    if (v && quantity > v.stock) {
      setQuantity(Math.max(1, v.stock));
    }
  };

  const toggleAccordion = (key: AccordionKey) => {
    setOpenAccordions((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const validateAndBuildCartItem = () => {
    if (!product) return null;
    if (!activeColourObj) {
      setSelectionError('Please select a colour.');
      return null;
    }
    if (!selectedSize) {
      setSelectionError('Please select a size before continuing.');
      return null;
    }
    if (!selectedVariant || selectedVariant.stock <= 0) {
      setSelectionError('Selected size is currently out of stock.');
      return null;
    }

    return {
      id: `${product.id}-${selectedVariant.sku}`,
      productId: product.id,
      variantSku: selectedVariant.sku,
      name: product.name,
      slug: product.slug,
      image: activeColourObj.images[0] ?? '',
      size: selectedSize,
      colour: activeColourObj.name,
      unitPrice: product.sellingPrice,
      originalPrice: product.originalPrice,
      quantity: Math.min(quantity, selectedVariant.stock),
    };
  };

  const handleAddToCart = async () => {
    const item = validateAndBuildCartItem();
    if (!item) return;
    await addToCart(item);
  };

  const handleBuyNow = async () => {
    const item = validateAndBuildCartItem();
    if (!item) return;
    await addToCart(item, { openDrawer: false });
    navigate('/checkout');
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-pulse">
          <div className="aspect-[3/4] rounded-2xl bg-[var(--color-card)]" />
          <div className="space-y-4">
            <div className="h-8 bg-[var(--color-card)] rounded w-3/4" />
            <div className="h-6 bg-[var(--color-card)] rounded w-1/3" />
            <div className="h-24 bg-[var(--color-card)] rounded w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <NotFoundPage message="We couldn't find the product you requested. Browse our collections below." />
    );
  }

  const currency = settings?.currencySymbol ?? '₹';
  const wishlisted = isWishlisted(product.id);
  const approvedReviews = product.reviews.filter((r) => r.status === 'approved');
  const maxSelectableQty = selectedVariant ? selectedVariant.stock : 1;
  const isSelectedOutOfStock =
    colourTotalStock === 0 || (selectedVariant !== null && selectedVariant.stock <= 0);

  const stockStatusText = (() => {
    if (colourTotalStock === 0) return { label: 'Out of stock', tone: 'accent' as const };
    if (!selectedVariant) return { label: 'Select a size to check availability', tone: 'muted' as const };
    if (selectedVariant.stock <= 0) return { label: 'Out of stock', tone: 'accent' as const };
    if (selectedVariant.stock <= 5) {
      return { label: `Only ${selectedVariant.stock} left`, tone: 'accent' as const };
    }
    return { label: 'In stock', tone: 'deep' as const };
  })();

  const activeProductOffers = useMemo(() => {
    if (!product) return [];
    const now = Date.now();
    return coupons.filter((c) => {
      if (!c.enabled || c.showOnProductPage === false) return false;
      const start = new Date(c.startDate).getTime();
      const expiry = new Date(c.expiryDate).getTime();
      if (now < start || now > expiry) return false;
      const hasProd = Boolean(c.applicableProductIds && c.applicableProductIds.length > 0);
      const hasCat = Boolean(c.applicableCategoryIds && c.applicableCategoryIds.length > 0);
      if (!hasProd && !hasCat) return true;
      return (
        (hasProd && c.applicableProductIds!.includes(product.id)) ||
        (hasCat && c.applicableCategoryIds!.includes(product.categoryId))
      );
    });
  }, [coupons, product]);

  const notifyDefaultSize: ProductSize =
    outOfStockSizes[0] ?? product.sizes[0] ?? 'M';

  return (
    <div className="pb-24 lg:pb-14">
      {/* Breadcrumb */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <Breadcrumb
          items={[
            { label: 'Home', to: '/' },
            category
              ? { label: category.name, to: `/collections/${category.slug}` }
              : { label: 'Shop', to: '/shop' },
            { label: product.name },
          ]}
        />
      </div>

      {/* Main Two-Column Product Detail Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left: Gallery */}
          <div className="lg:col-span-7">
            <ImageZoomGallery
              images={activeColourObj?.images ?? []}
              productName={product.name}
              colourName={activeColourObj?.name ?? ''}
            />
          </div>

          {/* Right: Info, Variants & Actions */}
          <div className="lg:col-span-5 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-7 space-y-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-deep-muted)]">
                <span>SKU: {selectedVariant?.sku ?? product.sku}</span>
                <a
                  href="#reviews"
                  className="inline-flex items-center gap-1 text-[var(--color-deep)] hover:underline"
                >
                  <Star className="w-3.5 h-3.5 text-[var(--color-primary)] fill-current" />
                  <span className="font-semibold">{product.ratingAvg.toFixed(1)}</span>
                  <span>
                    ({approvedReviews.length}{' '}
                    {approvedReviews.length === 1 ? 'review' : 'reviews'})
                  </span>
                </a>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)] leading-tight">
                {product.name}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
                {product.shortTagline}
              </p>
            </div>

            {/* Pricing */}
            <div className="flex flex-wrap items-baseline gap-2.5 pb-4 border-b border-[var(--color-border)]">
              <span className="text-2xl sm:text-3xl font-bold text-[var(--color-accent)]">
                {currency}
                {product.sellingPrice.toLocaleString('en-IN')}
              </span>
              {product.originalPrice > product.sellingPrice && (
                <span className="text-sm sm:text-base line-through text-[var(--color-deep-muted)]">
                  {currency}
                  {product.originalPrice.toLocaleString('en-IN')}
                </span>
              )}
              {product.discountPercent > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-xs font-bold">
                  {product.discountPercent}% OFF
                </span>
              )}
              <span className="w-full text-[11px] text-[var(--color-deep-muted)]">
                Inclusive of all taxes (Demo Pricing)
              </span>
            </div>

            {activeProductOffers.length > 0 && (
              <div className="rounded-xl bg-[var(--color-primary-soft)] border border-[var(--color-primary)] p-3 space-y-1.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-deep)]">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                  <span>Available Offers</span>
                </p>
                <ul className="space-y-1 text-xs text-[var(--color-deep)]">
                  {activeProductOffers.map((offer) => (
                    <li key={offer.id}>
                      <strong>
                        {offer.type === 'tiered' || offer.type === 'bogo'
                          ? offer.title
                          : `Code ${offer.code}`}
                      </strong>
                      {offer.type !== 'tiered' && offer.type !== 'bogo'
                        ? ` — ${offer.description}`
                        : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Colour Swatches */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-[var(--color-deep)]">
                  Colour:{' '}
                  <span className="font-normal normal-case text-[var(--color-deep-muted)]">
                    {activeColourObj?.name}
                  </span>
                </span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {product.colours.map((col) => {
                  const selected = col.name === activeColourObj?.name;
                  return (
                    <button
                      key={col.name}
                      type="button"
                      onClick={() => handleColourChange(col.name)}
                      aria-pressed={selected}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs transition cursor-pointer ${
                        selected
                          ? 'border-[var(--color-deep)] bg-[var(--color-primary-soft)] font-semibold text-[var(--color-deep)]'
                          : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-deep)] hover:border-[var(--color-primary)]'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-[var(--color-deep)]/25"
                        style={{ backgroundColor: col.hex }}
                      />
                      <span>{col.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size Selector + Size Guide */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-deep)]">
                  Select Size
                </span>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-deep)] hover:text-[var(--color-primary)] underline underline-offset-2 cursor-pointer"
                >
                  <Ruler className="w-3.5 h-3.5" />
                  <span>Size guide</span>
                </button>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 gap-2">
                {product.sizes.map((sz) => {
                  const variant = colourVariants.find((v) => v.size === sz);
                  const inStock = Boolean(variant && variant.stock > 0);
                  const selected = selectedSize === sz;

                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={!inStock}
                      onClick={() => handleSizeSelect(sz)}
                      aria-pressed={selected}
                      className={`py-2 px-2 rounded-xl border text-xs transition ${
                        !inStock
                          ? 'bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-deep-muted)] line-through opacity-55 cursor-not-allowed'
                          : selected
                          ? 'bg-[var(--color-primary)] text-[var(--color-card)] border-[var(--color-primary)] font-bold cursor-pointer'
                          : 'bg-[var(--color-card)] text-[var(--color-deep)] border-[var(--color-border)] hover:border-[var(--color-primary)] font-medium cursor-pointer'
                      }`}
                    >
                      {product.sizeLabels?.[sz] || SIZE_DISPLAY_LABELS[sz]}
                    </button>
                  );
                })}
              </div>

              {/* Variant Stock Status + Partial OOS Notify link */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p
                  className={`text-xs font-semibold ${
                    stockStatusText.tone === 'accent'
                      ? 'text-[var(--color-accent)]'
                      : stockStatusText.tone === 'deep'
                      ? 'text-[var(--color-deep)]'
                      : 'text-[var(--color-deep-muted)]'
                  }`}
                >
                  {stockStatusText.label}
                </p>

                {outOfStockSizes.length > 0 && colourTotalStock > 0 && (
                  <button
                    type="button"
                    onClick={() => setNotifyModalOpen(true)}
                    className="text-[11px] font-medium text-[var(--color-deep-muted)] hover:text-[var(--color-deep)] underline underline-offset-2 cursor-pointer"
                  >
                    Size out of stock? Notify me
                  </button>
                )}
              </div>
            </div>

            {selectionError && (
              <p
                role="alert"
                className="px-3.5 py-2 rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-xs font-semibold"
              >
                {selectionError}
              </p>
            )}

            {/* Quantity & CTA Buttons OR Notify Me */}
            {isSelectedOutOfStock ? (
              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={() => setNotifyModalOpen(true)}
                  className="w-full py-3.5 px-5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold flex items-center justify-center gap-2 hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  <span>Notify me when back in stock</span>
                </button>

                <button
                  type="button"
                  onClick={() => void toggleWishlist(product.id)}
                  className="w-full py-3 px-5 rounded-full border border-[var(--color-deep)] text-[var(--color-deep)] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[var(--color-bg)] transition cursor-pointer"
                >
                  <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current text-[var(--color-accent)]' : ''}`} />
                  <span>{wishlisted ? 'Saved in Wishlist' : 'Add to Wishlist'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                {/* Quantity + Wishlist row */}
                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center rounded-full border border-[var(--color-border)] bg-[var(--color-bg)]">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      disabled={quantity <= 1}
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="p-2.5 text-[var(--color-deep)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-9 text-center text-sm font-semibold text-[var(--color-deep)]">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={selectedVariant ? quantity >= maxSelectableQty : false}
                      onClick={() => {
                        if (selectedVariant && quantity >= selectedVariant.stock) {
                          showToast(`Only ${selectedVariant.stock} available in this variant`, 'info');
                          return;
                        }
                        setQuantity((q) => q + 1);
                      }}
                      className="p-2.5 text-[var(--color-deep)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void toggleWishlist(product.id)}
                    aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                    className={`flex-1 py-2.5 px-4 rounded-full border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                      wishlisted
                        ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                        : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-deep)] hover:border-[var(--color-primary)]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
                    <span>{wishlisted ? 'Wishlisted' : 'Wishlist'}</span>
                  </button>
                </div>

                {/* Add to Cart + Buy Now */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleAddToCart()}
                    className="py-3.5 px-5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold flex items-center justify-center gap-2 hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>Add to Cart</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleBuyNow()}
                    className="py-3.5 px-5 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 transition cursor-pointer"
                  >
                    <Zap className="w-4 h-4" />
                    <span>Buy Now</span>
                  </button>
                </div>
              </div>
            )}

            {/* Accordions */}
            <div className="pt-3 border-t border-[var(--color-border)] divide-y divide-[var(--color-border)]">
              {/* Description */}
              <div className="py-3">
                <button
                  type="button"
                  aria-expanded={openAccordions.includes('description')}
                  onClick={() => toggleAccordion('description')}
                  className="w-full flex items-center justify-between text-left text-xs sm:text-sm font-semibold text-[var(--color-deep)] cursor-pointer"
                >
                  <span>Description</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      openAccordions.includes('description') ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordions.includes('description') && (
                  <p className="mt-2.5 text-xs sm:text-sm text-[var(--color-deep-muted)] leading-relaxed">
                    {product.description}
                  </p>
                )}
              </div>

              {/* Fabric & Fit */}
              <div className="py-3">
                <button
                  type="button"
                  aria-expanded={openAccordions.includes('fabric')}
                  onClick={() => toggleAccordion('fabric')}
                  className="w-full flex items-center justify-between text-left text-xs sm:text-sm font-semibold text-[var(--color-deep)] cursor-pointer"
                >
                  <span>Fabric &amp; Fit</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      openAccordions.includes('fabric') ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordions.includes('fabric') && (
                  <ul className="mt-2.5 space-y-1.5 text-xs sm:text-sm text-[var(--color-deep-muted)]">
                    <li>
                      <strong className="text-[var(--color-deep)]">Material:</strong>{' '}
                      {product.fabric}
                    </li>
                    <li>
                      <strong className="text-[var(--color-deep)]">Fit Type:</strong>{' '}
                      {product.fitType}
                    </li>
                    <li>
                      <strong className="text-[var(--color-deep)]">Wash Care:</strong>{' '}
                      {product.careInstructions}
                    </li>
                  </ul>
                )}
              </div>

              {/* Specifications */}
              <div className="py-3">
                <button
                  type="button"
                  aria-expanded={openAccordions.includes('specs')}
                  onClick={() => toggleAccordion('specs')}
                  className="w-full flex items-center justify-between text-left text-xs sm:text-sm font-semibold text-[var(--color-deep)] cursor-pointer"
                >
                  <span>Specifications</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      openAccordions.includes('specs') ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordions.includes('specs') && (
                  <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    {product.specifications.map((spec) => (
                      <div key={spec.label}>
                        <dt className="text-[var(--color-deep-muted)]">{spec.label}</dt>
                        <dd className="font-medium text-[var(--color-deep)]">{spec.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              {/* Delivery & Returns */}
              <div className="py-3">
                <button
                  type="button"
                  aria-expanded={openAccordions.includes('delivery')}
                  onClick={() => toggleAccordion('delivery')}
                  className="w-full flex items-center justify-between text-left text-xs sm:text-sm font-semibold text-[var(--color-deep)] cursor-pointer"
                >
                  <span>Delivery &amp; Returns</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      openAccordions.includes('delivery') ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordions.includes('delivery') && (
                  <div className="mt-2.5 space-y-2 text-xs text-[var(--color-deep-muted)] leading-relaxed">
                    <p>
                      <strong className="text-[var(--color-deep)]">Shipping:</strong> Free
                      delivery on orders above {currency}
                      {(settings?.freeShippingThreshold ?? 1499).toLocaleString('en-IN')} (otherwise{' '}
                      {currency}
                      {settings?.shippingCharge ?? 99}). Estimated arrival:{' '}
                      {settings?.estimatedDeliveryText}.
                    </p>
                    {shippingPolicy?.sections[0] && <p>{shippingPolicy.sections[0].body}</p>}
                    <p>
                      <strong className="text-[var(--color-deep)]">
                        {settings?.returnWindowDays ?? 7}-Day Returns &amp; Exchanges:
                      </strong>{' '}
                      {returnPolicy?.sections[0]?.body ??
                        'Eligible for easy size exchange or return within 7 days of delivery.'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Reviews Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <ReviewSection product={product} onProductUpdated={setProduct} />
      </div>

      {/* Related Products Carousel */}
      {relatedProducts.length > 0 && (
        <ProductCarousel
          title="You May Also Like"
          subtitle={category ? `More from ${category.name}` : 'Similar styles'}
          viewAllLink={category ? `/collections/${category.slug}` : '/shop'}
          products={relatedProducts}
        />
      )}

      {/* Recently Viewed Carousel */}
      {recentlyViewedProducts.length > 0 && (
        <ProductCarousel
          title="Recently Viewed"
          subtitle="Pieces you explored during this session"
          viewAllLink="/shop"
          products={recentlyViewedProducts}
        />
      )}

      {/* Mobile Sticky Bottom Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-[var(--color-card)] border-t border-[var(--color-border)] px-4 py-2.5 shadow-[0_-4px_14px_rgba(0,0,0,0.08)] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold text-[var(--color-accent)]">
              {currency}
              {product.sellingPrice.toLocaleString('en-IN')}
            </span>
            {product.originalPrice > product.sellingPrice && (
              <span className="text-xs line-through text-[var(--color-deep-muted)]">
                {currency}
                {product.originalPrice.toLocaleString('en-IN')}
              </span>
            )}
          </div>
          <p className="text-[11px] text-[var(--color-deep-muted)] truncate">
            {activeColourObj?.name}
            {selectedSize ? ` · Size ${selectedSize}` : ' · Select a size'}
          </p>
        </div>

        {isSelectedOutOfStock ? (
          <button
            type="button"
            onClick={() => setNotifyModalOpen(true)}
            className="px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold shrink-0 cursor-pointer"
          >
            Notify Me
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleAddToCart()}
            className="px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold shrink-0 cursor-pointer"
          >
            Add to Cart
          </button>
        )}
      </div>

      {/* Modals */}
      <SizeGuideModal
        open={sizeGuideOpen}
        productName={product.name}
        rows={product.sizeChart}
        sizeChartImage={product.sizeChartImage}
        onClose={() => setSizeGuideOpen(false)}
      />

      <NotifyMeModal
        open={notifyModalOpen}
        productId={product.id}
        productName={product.name}
        defaultSize={notifyDefaultSize}
        availableSizes={outOfStockSizes.length > 0 ? outOfStockSizes : product.sizes}
        colourName={activeColourObj?.name ?? ''}
        onClose={() => setNotifyModalOpen(false)}
      />
    </div>
  );
};
