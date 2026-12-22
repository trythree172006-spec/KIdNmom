import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, SlidersHorizontal, X } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { ProductCard } from '@/components/product/ProductCard';
import { FilterSidebar, type ShopFilterDraft } from '@/components/shop/FilterSidebar';
import { NotFoundPage } from '@/pages/NotFoundPage';
import {
  getProducts,
  getSectionBySlug,
  isProductInStock,
  STORE_UPDATED_EVENT,
} from '@/services';
import type { Product, ProductSize, Section } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

type SortOption = 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'popularity';

const EMPTY_DRAFT: ShopFilterDraft = {
  inStock: false,
  outOfStock: false,
  minPrice: '',
  maxPrice: '',
  colours: [],
  sizes: [],
  categorySlug: '',
  subcategory: '',
};

export const SectionPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [section, setSection] = useState<Section | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [draft, setDraft] = useState<ShopFilterDraft>(EMPTY_DRAFT);
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const loadSection = useCallback(async () => {
    if (!slug) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    try {
      const [secData, prodData] = await Promise.all([
        getSectionBySlug(slug),
        getProducts({ sectionSlug: slug }).catch(() => [] as Product[]),
      ]);
      if (!secData) {
        setSection(null);
        setProducts([]);
        setNotFound(true);
      } else {
        setSection(secData);
        setProducts(prodData);
      }
    } catch {
      setSection(null);
      setProducts([]);
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    setDraft(EMPTY_DRAFT);
    setSortBy('featured');
    void loadSection();
    const onUpdate = () => void loadSection();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadSection]);

  useEffect(() => {
    if (!mobileFilterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileFilterOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileFilterOpen]);

  usePageMeta(
    section ? section.name : notFound ? 'Section Not Found' : undefined,
    section
      ? section.description || `Explore ${section.name} collections and products.`
      : undefined
  );

  const collections = useMemo(
    () => (section?.collections ?? []).filter((c) => c.enabled !== false),
    [section]
  );

  const availableColours = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      for (const col of p.colours) {
        if (!map.has(col.name)) map.set(col.name, col.hex);
      }
    }
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [products]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (draft.inStock) count += 1;
    if (draft.outOfStock) count += 1;
    if (draft.minPrice.trim()) count += 1;
    if (draft.maxPrice.trim()) count += 1;
    count += draft.colours.length;
    count += draft.sizes.length;
    if (draft.categorySlug) count += 1;
    if (draft.subcategory) count += 1;
    return count;
  }, [draft]);

  const filteredProducts = useMemo(() => {
    const min = draft.minPrice.trim() ? Number(draft.minPrice) : null;
    const max = draft.maxPrice.trim() ? Number(draft.maxPrice) : null;

    let list = products.filter((p) => {
      const inStock = isProductInStock(p);
      if (draft.inStock && !draft.outOfStock && !inStock) return false;
      if (draft.outOfStock && !draft.inStock && inStock) return false;
      if (min !== null && !Number.isNaN(min) && p.sellingPrice < min) return false;
      if (max !== null && !Number.isNaN(max) && p.sellingPrice > max) return false;
      if (
        draft.categorySlug &&
        p.categorySlug !== draft.categorySlug &&
        p.categoryId !== draft.categorySlug
      ) {
        return false;
      }
      if (
        draft.subcategory &&
        p.subcategory.toLowerCase() !== draft.subcategory.toLowerCase()
      ) {
        return false;
      }
      if (draft.colours.length > 0) {
        const names = p.colours.map((c) => c.name.toLowerCase());
        if (!draft.colours.some((c) => names.includes(c.toLowerCase()))) return false;
      }
      if (draft.sizes.length > 0) {
        const hasMatchingSize = draft.sizes.some((sz: ProductSize) =>
          p.variants.some((v) => v.size === sz && v.stock > 0)
        );
        if (!hasMatchingSize) return false;
      }
      return true;
    });

    list = [...list];
    switch (sortBy) {
      case 'price-asc':
        list.sort((a, b) => a.sellingPrice - b.sellingPrice);
        break;
      case 'price-desc':
        list.sort((a, b) => b.sellingPrice - a.sellingPrice);
        break;
      case 'newest':
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        break;
      case 'popularity':
        list.sort((a, b) => b.popularityScore - a.popularityScore);
        break;
      case 'featured':
      default:
        list.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
        break;
    }
    return list;
  }, [products, draft, sortBy]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-16 space-y-6">
        <div className="h-4 w-40 rounded bg-[var(--color-card)] animate-pulse" />
        <div className="h-44 sm:h-56 rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="aspect-[3/4] rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (notFound || !section) {
    return <NotFoundPage />;
  }

  const bannerImg = section.banner || section.image || '/placeholders/banners/hero-1.svg';

  return (
    <div className="pb-16">
      {/* Breadcrumb */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-3">
        <Breadcrumb
          items={[
            { label: 'Home', to: '/' },
            { label: section.name },
          ]}
        />
      </div>

      {/* Section Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-8 sm:mb-10">
        <div className="relative overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-soft)] min-h-[175px] sm:min-h-[235px] flex items-center">
          <img
            src={bannerImg}
            alt={section.name}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--color-soft)]/94 via-[var(--color-soft)]/80 to-transparent" />
          <div className="relative z-10 p-6 sm:p-10 max-w-2xl">
            <h1 className="font-display italic text-3xl sm:text-5xl font-semibold text-[var(--color-deep)]">
              {section.name}
            </h1>
            {section.description && (
              <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-2.5 leading-relaxed">
                {section.description}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Collection Tiles inside this Section */}
      {collections.length > 0 && (
        <section
          aria-label={`${section.name} collections`}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-10 sm:mb-12"
        >
          <div className="flex items-end justify-between mb-4">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)]">
              Collections
            </h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {collections.map((col) => (
              <Link
                key={col.id}
                to={`/collections/${col.slug}`}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] transition hover:border-[var(--color-primary)] hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--color-bg)]">
                  <img
                    src={
                      col.tileImage ||
                      col.bannerImage ||
                      section.image ||
                      '/placeholders/tiles/tile-maternity.svg'
                    }
                    alt={col.name}
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                </div>
                <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-1.5">
                  <div>
                    <h3 className="font-display text-base sm:text-lg font-semibold text-[var(--color-deep)] leading-snug">
                      {col.name}
                    </h3>
                    {col.tagline && (
                      <p className="text-[11px] sm:text-xs text-[var(--color-deep-muted)] mt-0.5 line-clamp-1">
                        {col.tagline}
                      </p>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[var(--color-deep)] group-hover:text-[var(--color-primary)] transition">
                    <span>Explore</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* All Products in this Section */}
      <section
        aria-label={`All products in ${section.name}`}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b border-[var(--color-border)]">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)]">
              All {section.name}
            </h2>
            <p className="text-xs text-[var(--color-deep-muted)] mt-0.5">
              {filteredProducts.length} {filteredProducts.length === 1 ? 'product' : 'products'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--color-border)] bg-[var(--color-card)] text-xs font-semibold text-[var(--color-deep)] cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort products"
              className="px-3 py-2 rounded-full border border-[var(--color-border)] bg-[var(--color-card)] text-xs font-semibold text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
            >
              <option value="featured">Sort: Featured</option>
              <option value="newest">Sort: Newest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="popularity">Sort: Popularity</option>
            </select>
          </div>
        </div>

        <div className="flex items-start gap-8">
          {/* Desktop Filter Sidebar */}
          {products.length > 0 && (
            <aside className="hidden lg:block w-60 shrink-0 sticky top-24">
              <FilterSidebar
                draft={draft}
                categories={collections}
                availableColours={availableColours}
                totalCount={filteredProducts.length}
                activeFilterCount={activeFilterCount}
                onChange={setDraft}
                onClearAll={() => setDraft(EMPTY_DRAFT)}
              />
            </aside>
          )}

          {/* Product Grid */}
          <div className="flex-1 min-w-0">
            {products.length === 0 ? (
              <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] px-6 py-14 text-center space-y-4">
                <h3 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                  No products in {section.name} yet
                </h3>
                <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] max-w-md mx-auto">
                  Products added to any collection in this section will appear here automatically.
                </p>
                <Link
                  to="/shop"
                  className="inline-block px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
                >
                  Shop All
                </Link>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] px-6 py-14 text-center space-y-3">
                <h3 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                  No products found
                </h3>
                <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
                  Try removing one or more filters to view more items in {section.name}.
                </p>
                <button
                  type="button"
                  onClick={() => setDraft(EMPTY_DRAFT)}
                  className="px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] cursor-pointer"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
                {filteredProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Mobile Slide-Up Filter Drawer */}
      {mobileFilterOpen && (
        <div
          className="fixed inset-0 z-50 bg-[var(--color-deep)]/50 backdrop-blur-[2px] flex items-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filter products"
          onClick={() => setMobileFilterOpen(false)}
        >
          <div
            className="w-full max-h-[85vh] bg-[var(--color-card)] rounded-t-3xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                Filters
              </h2>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                aria-label="Close filters"
                className="p-1.5 rounded-full hover:bg-[var(--color-bg)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              <FilterSidebar
                draft={draft}
                categories={collections}
                availableColours={availableColours}
                totalCount={filteredProducts.length}
                activeFilterCount={activeFilterCount}
                onChange={setDraft}
                onClearAll={() => setDraft(EMPTY_DRAFT)}
              />
            </div>
            <div className="p-4 border-t border-[var(--color-border)] bg-[var(--color-bg)]">
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="w-full py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold cursor-pointer"
              >
                Show {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'Product' : 'Products'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
