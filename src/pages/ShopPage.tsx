import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { ProductCard } from '@/components/product/ProductCard';
import { FilterSidebar, type ShopFilterDraft } from '@/components/shop/FilterSidebar';
import { MobileFilterDrawer } from '@/components/shop/MobileFilterDrawer';
import {
  ShopToolbar,
  type DesktopCols,
  type MobileCols,
} from '@/components/shop/ShopToolbar';
import {
  getBanners,
  getCategories,
  getProducts,
  STORE_UPDATED_EVENT,
} from '@/services';
import type {
  Category,
  HeroBanner,
  Product,
  ProductFilterParams,
  ProductSize,
} from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

const SPECIAL_COLLECTIONS: Record<
  string,
  {
    title: string;
    tagline: string;
    tag?: ProductFilterParams['tag'];
    bannerIndex: number;
  }
> = {
  'new-arrivals': {
    title: 'New Arrivals',
    tagline: 'Freshly stitched organic cotton & muslin silhouettes',
    tag: 'new',
    bannerIndex: 0,
  },
  'best-sellers': {
    title: 'Best Sellers',
    tagline: 'Most-loved essentials chosen by mothers & families',
    tag: 'bestseller',
    bannerIndex: 1,
  },
  'sale-and-offers': {
    title: 'Sale & Offers',
    tagline: 'Limited-time savings across maternity, baby & kids wear',
    tag: 'sale',
    bannerIndex: 2,
  },
  all: {
    title: 'All Collections',
    tagline: 'Thoughtfully crafted clothing for mothers, babies & kids',
    bannerIndex: 0,
  },
};

const MOBILE_GRID_CLASS: Record<MobileCols, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
};

const DESKTOP_GRID_CLASS: Record<DesktopCols, string> = {
  2: 'lg:grid-cols-2',
  3: 'lg:grid-cols-3',
  4: 'lg:grid-cols-4',
  5: 'lg:grid-cols-5',
};

const VALID_SIZES: ProductSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export const ShopPage: React.FC = () => {
  const { slug } = useParams<{ slug?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const isSearchRoute = location.pathname.startsWith('/search');
  const isCollectionRoute = location.pathname.startsWith('/collections');

  const [categories, setCategories] = useState<Category[]>([]);
  const [allCatalogProducts, setAllCatalogProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [banners, setBanners] = useState<HeroBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Parse URL params into state
  const searchQuery = searchParams.get('query') ?? searchParams.get('search') ?? '';
  const urlTag = searchParams.get('tag') as ProductFilterParams['tag'] | null;
  const inStockParam = searchParams.get('inStock') === '1';
  const outOfStockParam = searchParams.get('outOfStock') === '1';
  const minPriceParam = searchParams.get('minPrice') ?? '';
  const maxPriceParam = searchParams.get('maxPrice') ?? '';
  const coloursParam = useMemo(() => {
    const raw = searchParams.get('colour');
    return raw ? raw.split(',').filter(Boolean) : [];
  }, [searchParams]);
  const sizesParam = useMemo(() => {
    const raw = searchParams.get('size');
    if (!raw) return [];
    return raw
      .split(',')
      .filter((s): s is ProductSize => VALID_SIZES.includes(s as ProductSize));
  }, [searchParams]);
  const catParam = searchParams.get('cat') ?? '';
  const subParam = searchParams.get('sub') ?? '';

  const sortBy = (searchParams.get('sort') ?? 'featured') as NonNullable<
    ProductFilterParams['sortBy']
  >;
  const rawCols = Number(searchParams.get('cols') ?? 4);
  const desktopCols: DesktopCols = ([2, 3, 4, 5].includes(rawCols) ? rawCols : 4) as DesktopCols;
  const rawMobileCols = Number(searchParams.get('mcols') ?? 2);
  const mobileCols: MobileCols = (rawMobileCols === 1 ? 1 : 2) as MobileCols;
  const rawPerPage = Number(searchParams.get('perPage') ?? 12);
  const perPage = [8, 12, 16, 24].includes(rawPerPage) ? rawPerPage : 12;
  const currentPage = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  const [localSearchInput, setLocalSearchInput] = useState(searchQuery);
  useEffect(() => {
    setLocalSearchInput(searchQuery);
  }, [searchQuery]);

  const specialCollection = slug ? SPECIAL_COLLECTIONS[slug] : undefined;
  const effectiveCategorySlug =
    isCollectionRoute && slug && !specialCollection ? slug : catParam;
  const effectiveTag = specialCollection?.tag ?? urlTag ?? undefined;

  const filterDraft: ShopFilterDraft = useMemo(
    () => ({
      inStock: inStockParam,
      outOfStock: outOfStockParam,
      minPrice: minPriceParam,
      maxPrice: maxPriceParam,
      colours: coloursParam,
      sizes: sizesParam,
      categorySlug: effectiveCategorySlug,
      subcategory: subParam,
    }),
    [
      inStockParam,
      outOfStockParam,
      minPriceParam,
      maxPriceParam,
      coloursParam,
      sizesParam,
      effectiveCategorySlug,
      subParam,
    ]
  );

  const loadShopData = useCallback(async () => {
    setLoading(true);
    const minP = minPriceParam !== '' && !Number.isNaN(Number(minPriceParam))
      ? Number(minPriceParam)
      : undefined;
    const maxP = maxPriceParam !== '' && !Number.isNaN(Number(maxPriceParam))
      ? Number(maxPriceParam)
      : undefined;

    const [loadedCats, allProds, matchedProds, loadedBanners] = await Promise.all([
      getCategories(false),
      getProducts(),
      getProducts({
        categorySlug: effectiveCategorySlug || undefined,
        subcategory: subParam || undefined,
        search: searchQuery || undefined,
        inStockOnly: inStockParam,
        outOfStockOnly: outOfStockParam,
        minPrice: minP,
        maxPrice: maxP,
        sizes: sizesParam,
        colours: coloursParam,
        tag: effectiveTag,
        sortBy,
      }),
      getBanners(false),
    ]);

    setCategories(loadedCats);
    setAllCatalogProducts(allProds);
    setFilteredProducts(matchedProds);
    setBanners(loadedBanners);
    setLoading(false);
  }, [
    effectiveCategorySlug,
    subParam,
    searchQuery,
    inStockParam,
    outOfStockParam,
    minPriceParam,
    maxPriceParam,
    sizesParam,
    coloursParam,
    effectiveTag,
    sortBy,
  ]);

  useEffect(() => {
    void loadShopData();
    const onUpdate = () => void loadShopData();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadShopData]);

  // Unique colour swatches across the catalog
  const availableColours = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of allCatalogProducts) {
      for (const c of p.colours) {
        if (!map.has(c.name)) {
          map.set(c.name, c.hex);
        }
      }
    }
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [allCatalogProducts]);

  const activeCategory = categories.find((c) => c.slug === effectiveCategorySlug);

  // Page heading, tagline, banner image, and breadcrumb
  const pageMeta = useMemo(() => {
    if (isSearchRoute || searchQuery) {
      return {
        title: searchQuery ? `Search: “${searchQuery}”` : 'Search Collection',
        tagline: 'Browse matching maternity, baby, kids & twinning styles',
        bannerImage: banners[0]?.image ?? '/placeholders/banners/hero-1.svg',
        breadcrumbLabel: 'Search',
      };
    }
    if (activeCategory) {
      return {
        title: activeCategory.name,
        tagline: activeCategory.tagline,
        bannerImage: activeCategory.bannerImage,
        breadcrumbLabel: activeCategory.name,
      };
    }
    if (specialCollection) {
      return {
        title: specialCollection.title,
        tagline: specialCollection.tagline,
        bannerImage:
          banners[specialCollection.bannerIndex]?.image ??
          banners[0]?.image ??
          '/placeholders/banners/hero-1.svg',
        breadcrumbLabel: specialCollection.title,
      };
    }
    if (effectiveTag === 'new') {
      return {
        title: 'New Arrivals',
        tagline: SPECIAL_COLLECTIONS['new-arrivals'].tagline,
        bannerImage: banners[0]?.image ?? '/placeholders/banners/hero-1.svg',
        breadcrumbLabel: 'New Arrivals',
      };
    }
    if (effectiveTag === 'bestseller') {
      return {
        title: 'Best Sellers',
        tagline: SPECIAL_COLLECTIONS['best-sellers'].tagline,
        bannerImage: banners[1]?.image ?? banners[0]?.image ?? '/placeholders/banners/hero-1.svg',
        breadcrumbLabel: 'Best Sellers',
      };
    }
    if (effectiveTag === 'sale') {
      return {
        title: 'Sale & Offers',
        tagline: SPECIAL_COLLECTIONS['sale-and-offers'].tagline,
        bannerImage: banners[2]?.image ?? banners[0]?.image ?? '/placeholders/banners/hero-1.svg',
        breadcrumbLabel: 'Sale & Offers',
      };
    }
    return {
      title: 'Shop All',
      tagline: 'Thoughtfully crafted clothing for mothers, babies & kids',
      bannerImage: banners[0]?.image ?? '/placeholders/banners/hero-1.svg',
      breadcrumbLabel: 'Shop All',
    };
  }, [isSearchRoute, searchQuery, activeCategory, specialCollection, effectiveTag, banners]);

  usePageMeta(
    pageMeta.title,
    activeCategory ? activeCategory.description || activeCategory.tagline : pageMeta.tagline
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (inStockParam) count++;
    if (outOfStockParam) count++;
    if (minPriceParam || maxPriceParam) count++;
    count += coloursParam.length;
    count += sizesParam.length;
    if (!isCollectionRoute && catParam) count++;
    if (subParam) count++;
    if (searchQuery) count++;
    return count;
  }, [
    inStockParam,
    outOfStockParam,
    minPriceParam,
    maxPriceParam,
    coloursParam.length,
    sizesParam.length,
    isCollectionRoute,
    catParam,
    subParam,
    searchQuery,
  ]);

  const updateParams = (mutator: (next: URLSearchParams) => void, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    mutator(next);
    if (resetPage) {
      next.delete('page');
    }
    setSearchParams(next);
  };

  const applyDraftToUrl = (draft: ShopFilterDraft) => {
    updateParams((next) => {
      if (draft.inStock) next.set('inStock', '1');
      else next.delete('inStock');

      if (draft.outOfStock) next.set('outOfStock', '1');
      else next.delete('outOfStock');

      if (draft.minPrice.trim()) next.set('minPrice', draft.minPrice.trim());
      else next.delete('minPrice');

      if (draft.maxPrice.trim()) next.set('maxPrice', draft.maxPrice.trim());
      else next.delete('maxPrice');

      if (draft.colours.length > 0) next.set('colour', draft.colours.join(','));
      else next.delete('colour');

      if (draft.sizes.length > 0) next.set('size', draft.sizes.join(','));
      else next.delete('size');

      if (!isCollectionRoute) {
        if (draft.categorySlug) next.set('cat', draft.categorySlug);
        else next.delete('cat');
      }

      if (draft.subcategory) next.set('sub', draft.subcategory);
      else next.delete('sub');
    });
  };

  const handleSelectCategory = (nextSlug: string) => {
    if (isCollectionRoute) {
      if (nextSlug === 'all') {
        navigate('/shop');
      } else {
        navigate(`/collections/${nextSlug}`);
      }
      return;
    }
    applyDraftToUrl({
      ...filterDraft,
      categorySlug: nextSlug === 'all' ? '' : nextSlug,
      subcategory: '',
    });
  };

  const handleClearAll = () => {
    if (isSearchRoute) {
      navigate('/shop');
      return;
    }
    const next = new URLSearchParams();
    if (desktopCols !== 4) next.set('cols', String(desktopCols));
    if (mobileCols !== 2) next.set('mcols', String(mobileCols));
    if (perPage !== 12) next.set('perPage', String(perPage));
    if (sortBy !== 'featured') next.set('sort', sortBy);
    setSearchParams(next);
  };

  const handleInlineSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = localSearchInput.trim();
    updateParams((next) => {
      next.delete('search');
      if (q) next.set('query', q);
      else next.delete('query');
    });
  };

  // Pagination slice
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / perPage));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * perPage;
  const paginatedProducts = filteredProducts.slice(startIdx, startIdx + perPage);

  const handlePageChange = (page: number) => {
    updateParams((next) => {
      if (page <= 1) next.delete('page');
      else next.set('page', String(page));
    }, false);
    window.scrollTo({ top: 180, behavior: 'smooth' });
  };

  return (
    <div className="pb-14">
      {/* Breadcrumb */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-3">
        <Breadcrumb
          items={
            isSearchRoute
              ? [{ label: 'Home', to: '/' }, { label: 'Search' }]
              : activeCategory?.sectionSlug && activeCategory.sectionName
                ? [
                    { label: 'Home', to: '/' },
                    {
                      label: activeCategory.sectionName,
                      to: `/section/${activeCategory.sectionSlug}`,
                    },
                    { label: activeCategory.name },
                  ]
                : [
                    { label: 'Home', to: '/' },
                    { label: 'Collections', to: '/shop' },
                    { label: pageMeta.breadcrumbLabel },
                  ]
          }
        />
      </div>

      {/* Collection Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-6 sm:mb-8">
        <div className="relative overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-soft)] min-h-[170px] sm:min-h-[220px] flex items-center">
          <img
            src={pageMeta.bannerImage}
            alt={pageMeta.title}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--color-soft)]/94 via-[var(--color-soft)]/78 to-transparent" />
          <div className="relative z-10 p-6 sm:p-10 max-w-2xl">
            <h1 className="font-display italic text-3xl sm:text-5xl font-semibold text-[var(--color-deep)]">
              {pageMeta.title}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-2">
              {pageMeta.tagline}
            </p>

            {isSearchRoute && (
              <form
                onSubmit={handleInlineSearchSubmit}
                className="mt-4 flex items-center gap-2 max-w-md"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[var(--color-deep-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={localSearchInput}
                    onChange={(e) => setLocalSearchInput(e.target.value)}
                    placeholder="Search products, fabrics, SKU…"
                    className="w-full pl-9 pr-3 py-2 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
                >
                  Search
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Main Content: Sidebar + Toolbar + Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* Desktop Left Filter Sidebar */}
          <aside className="hidden lg:block w-64 shrink-0 bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-5 sticky top-[156px]">
            <FilterSidebar
              draft={filterDraft}
              categories={categories}
              availableColours={availableColours}
              totalCount={filteredProducts.length}
              activeFilterCount={activeFilterCount}
              onChange={applyDraftToUrl}
              onSelectCategory={handleSelectCategory}
              onClearAll={handleClearAll}
            />
          </aside>

          {/* Right Product Area */}
          <div className="flex-1 w-full min-w-0 space-y-5">
            <ShopToolbar
              totalCount={filteredProducts.length}
              activeFilterCount={activeFilterCount}
              desktopCols={desktopCols}
              mobileCols={mobileCols}
              perPage={perPage}
              sortBy={sortBy}
              onOpenMobileFilters={() => setMobileFiltersOpen(true)}
              onChangeDesktopCols={(cols) =>
                updateParams((next) => {
                  if (cols === 4) next.delete('cols');
                  else next.set('cols', String(cols));
                }, false)
              }
              onChangeMobileCols={(mcols) =>
                updateParams((next) => {
                  if (mcols === 2) next.delete('mcols');
                  else next.set('mcols', String(mcols));
                }, false)
              }
              onChangePerPage={(count) =>
                updateParams((next) => {
                  if (count === 12) next.delete('perPage');
                  else next.set('perPage', String(count));
                })
              }
              onChangeSort={(sort) =>
                updateParams((next) => {
                  if (sort === 'featured') next.delete('sort');
                  else next.set('sort', sort);
                })
              }
            />

            {/* Active Filter Chips */}
            {activeFilterCount > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() =>
                      updateParams((next) => {
                        next.delete('query');
                        next.delete('search');
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs text-[var(--color-deep)] hover:border-[var(--color-primary)] cursor-pointer"
                  >
                    <span>Search: {searchQuery}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {inStockParam && (
                  <button
                    type="button"
                    onClick={() => updateParams((n) => n.delete('inStock'))}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs cursor-pointer"
                  >
                    <span>In stock</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {outOfStockParam && (
                  <button
                    type="button"
                    onClick={() => updateParams((n) => n.delete('outOfStock'))}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs cursor-pointer"
                  >
                    <span>Out of stock</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {(minPriceParam || maxPriceParam) && (
                  <button
                    type="button"
                    onClick={() =>
                      updateParams((n) => {
                        n.delete('minPrice');
                        n.delete('maxPrice');
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs cursor-pointer"
                  >
                    <span>
                      Price: ₹{minPriceParam || '0'} – ₹{maxPriceParam || 'Any'}
                    </span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {coloursParam.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() =>
                      applyDraftToUrl({
                        ...filterDraft,
                        colours: coloursParam.filter((c) => c !== col),
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs cursor-pointer"
                  >
                    <span>Colour: {col}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
                {sizesParam.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() =>
                      applyDraftToUrl({
                        ...filterDraft,
                        sizes: sizesParam.filter((s) => s !== sz),
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs cursor-pointer"
                  >
                    <span>Size: {sz}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
                {subParam && (
                  <button
                    type="button"
                    onClick={() => updateParams((n) => n.delete('sub'))}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-xs cursor-pointer"
                  >
                    <span>Style: {subParam}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-xs font-semibold text-[var(--color-accent)] hover:underline ml-1 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* Loading / Empty / Product Grid */}
            {loading ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] p-2.5 animate-pulse"
                  >
                    <div className="aspect-[3/4] rounded-xl bg-[var(--color-bg)]" />
                    <div className="h-4 bg-[var(--color-bg)] rounded mt-3 w-3/4" />
                    <div className="h-4 bg-[var(--color-bg)] rounded mt-2 w-1/2" />
                  </div>
                ))}
              </div>
            ) : paginatedProducts.length === 0 ? (
              <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-10 sm:p-14 text-center">
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)] mb-2">
                  No products found
                </h2>
                <p className="text-sm text-[var(--color-deep-muted)] max-w-md mx-auto mb-6">
                  Try removing one or more filters or clearing your search query to view more
                  styles.
                </p>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <>
                <div
                  className={`grid ${MOBILE_GRID_CLASS[mobileCols]} md:grid-cols-3 ${DESKTOP_GRID_CLASS[desktopCols]} gap-3 sm:gap-5`}
                >
                  {paginatedProducts.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>

                {/* Pagination */}
                <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[var(--color-border)]">
                  <p className="text-xs text-[var(--color-deep-muted)]">
                    Showing {startIdx + 1}–
                    {Math.min(startIdx + perPage, filteredProducts.length)} of{' '}
                    {filteredProducts.length} products
                  </p>

                  {totalPages > 1 && (
                    <nav aria-label="Pagination" className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => handlePageChange(safePage - 1)}
                        aria-label="Previous page"
                        className="w-9 h-9 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-deep)] disabled:opacity-40 hover:border-[var(--color-primary)] transition cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>

                      {Array.from({ length: totalPages }).map((_, idx) => {
                        const pageNum = idx + 1;
                        const active = pageNum === safePage;
                        return (
                          <button
                            key={pageNum}
                            type="button"
                            onClick={() => handlePageChange(pageNum)}
                            aria-current={active ? 'page' : undefined}
                            className={`w-9 h-9 rounded-full text-xs font-bold transition cursor-pointer ${
                              active
                                ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                                : 'bg-[var(--color-card)] text-[var(--color-deep)] border border-[var(--color-border)] hover:border-[var(--color-primary)]'
                            }`}
                          >
                            {pageNum}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => handlePageChange(safePage + 1)}
                        aria-label="Next page"
                        className="w-9 h-9 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-deep)] disabled:opacity-40 hover:border-[var(--color-primary)] transition cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </nav>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Slide-Up Filter Drawer */}
      <MobileFilterDrawer
        open={mobileFiltersOpen}
        initialDraft={filterDraft}
        categories={categories}
        availableColours={availableColours}
        totalCount={filteredProducts.length}
        activeFilterCount={activeFilterCount}
        onClose={() => setMobileFiltersOpen(false)}
        onApply={applyDraftToUrl}
        onClearAll={handleClearAll}
      />
    </div>
  );
};
