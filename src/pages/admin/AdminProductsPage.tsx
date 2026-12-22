import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Eye,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { ProductFormPanel } from '@/components/admin/ProductFormPanel';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import {
  bulkSetProductsEnabled,
  canEditModule,
  deleteProduct,
  duplicateProduct,
  exportProductsCsvFromApi,
  getCategories,
  getProducts,
  getSections,
  getTotalProductStock,
  logAdminActivity,
  STORE_UPDATED_EVENT,
  updateProduct,
} from '@/services';
import type { Category, Product, Section } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

type StatusFilter = 'all' | 'active' | 'draft' | 'out-of-stock' | 'low-stock';
type SortOption = 'newest' | 'name-asc' | 'price-asc' | 'price-desc' | 'stock-asc' | 'stock-desc';
type ComputedProductStatus = 'Active' | 'Draft' | 'Out of Stock';

const PAGE_SIZE_OPTIONS = [10, 15, 25, 50] as const;

function getComputedProductStatus(product: Product): ComputedProductStatus {
  if (!product.enabled) return 'Draft';
  if (getTotalProductStock(product) <= 0) return 'Out of Stock';
  return 'Active';
}

export const AdminProductsPage: React.FC = () => {
  usePageMeta('Admin — All Products', 'Manage store products, pricing, colours, sizes, and photos.');
  const { adminUser } = useAdminAuth();
  const { settings, showToast } = useStore();
  const currency = settings?.currencySymbol ?? '₹';
  const canEdit = canEditModule(adminUser, 'products');

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(15);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingMode, setEditingMode] = useState<{ open: boolean; product: Product | null }>(() => ({
    open: searchParams.get('new') === '1' && canEdit,
    product: null,
  }));
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1' && canEdit) {
      setEditingMode({ open: true, product: null });
    } else if (searchParams.get('new') !== '1' && editingMode.open && !editingMode.product) {
      setEditingMode({ open: false, product: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, canEdit]);

  // Reset pagination to page 1 when filters, search, sort, or page size change
  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter, statusFilter, sortBy, pageSize]);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const errors: string[] = [];
    try {
      const [prodsRes, catsRes, secsRes] = await Promise.allSettled([
        getProducts({ includeDisabled: true }),
        getCategories(true),
        getSections(true),
      ]);

      if (prodsRes.status === 'fulfilled') {
        setProducts(prodsRes.value);
      } else {
        setProducts([]);
        errors.push(
          `Products: ${prodsRes.reason instanceof Error ? prodsRes.reason.message : 'Failed to load products.'}`
        );
      }
      if (catsRes.status === 'fulfilled') {
        setCategories(catsRes.value);
      } else {
        setCategories([]);
        errors.push(
          `Collections: ${catsRes.reason instanceof Error ? catsRes.reason.message : 'Failed to load collections.'}`
        );
      }
      if (secsRes.status === 'fulfilled') {
        setSections(secsRes.value);
      } else {
        setSections([]);
        errors.push(
          `Sections: ${secsRes.reason instanceof Error ? secsRes.reason.message : 'Failed to load sections.'}`
        );
      }

      if (errors.length > 0) {
        setLoadError(errors.join(' | '));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    const onUpdate = () => void loadCatalog();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadCatalog]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const sectionNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sections) map.set(s.id, s.name);
    return map;
  }, [sections]);

  const getCollectionName = useCallback(
    (product: Product): string => categoryMap.get(product.categoryId)?.name ?? '—',
    [categoryMap]
  );

  const getSectionName = useCallback(
    (product: Product): string => {
      const cat = categoryMap.get(product.categoryId);
      return (
        product.sectionName ??
        (product.sectionId ? sectionNameMap.get(product.sectionId) : undefined) ??
        (cat?.sectionId ? sectionNameMap.get(cat.sectionId) : undefined) ??
        cat?.sectionName ??
        '—'
      );
    },
    [categoryMap, sectionNameMap]
  );

  const filteredProducts = useMemo(() => {
    let list = [...products];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((p) => {
        const colName = getCollectionName(p).toLowerCase();
        const secName = getSectionName(p).toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.productCode ?? '').toLowerCase().includes(q) ||
          p.fabric.toLowerCase().includes(q) ||
          p.subcategory.toLowerCase().includes(q) ||
          colName.includes(q) ||
          secName.includes(q)
        );
      });
    }

    if (categoryFilter !== 'all') {
      list = list.filter((p) => p.categoryId === categoryFilter);
    }

    if (statusFilter === 'active') {
      list = list.filter((p) => getComputedProductStatus(p) === 'Active');
    } else if (statusFilter === 'draft') {
      list = list.filter((p) => getComputedProductStatus(p) === 'Draft');
    } else if (statusFilter === 'out-of-stock') {
      list = list.filter((p) => getComputedProductStatus(p) === 'Out of Stock');
    } else if (statusFilter === 'low-stock') {
      list = list.filter((p) => p.variants.some((v) => v.stock <= 5));
    }

    list.sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          return a.name.localeCompare(b.name);
        case 'price-asc':
          return a.sellingPrice - b.sellingPrice;
        case 'price-desc':
          return b.sellingPrice - a.sellingPrice;
        case 'stock-asc':
          return getTotalProductStock(a) - getTotalProductStock(b);
        case 'stock-desc':
          return getTotalProductStock(b) - getTotalProductStock(a);
        case 'newest':
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

    return list;
  }, [products, search, categoryFilter, statusFilter, sortBy, getCollectionName, getSectionName]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedProducts = useMemo(
    () => filteredProducts.slice(startIndex, startIndex + pageSize),
    [filteredProducts, startIndex, pageSize]
  );

  const pageNumbers = useMemo(() => {
    const pages: (number | 'ellipsis')[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i += 1) pages.push(i);
      return pages;
    }
    pages.push(1);
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    if (start > 2) pages.push('ellipsis');
    for (let i = start; i <= end; i += 1) pages.push(i);
    if (end < totalPages - 1) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  }, [currentPage, totalPages]);

  const hasActiveFilters = Boolean(
    search.trim() || categoryFilter !== 'all' || statusFilter !== 'all'
  );

  const clearFilters = () => {
    setSearch('');
    setCategoryFilter('all');
    setStatusFilter('all');
    setSortBy('newest');
    setPage(1);
  };

  const allVisibleSelected =
    paginatedProducts.length > 0 &&
    paginatedProducts.every((p) => selectedIds.includes(p.id));

  const toggleSelectAll = () => {
    const pageIds = paginatedProducts.map((p) => p.id);
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkToggle = async (enabled: boolean) => {
    if (!canEdit || selectedIds.length === 0) return;
    try {
      await bulkSetProductsEnabled(selectedIds, enabled);
      await logAdminActivity({
        module: 'products',
        action: enabled ? 'Bulk Enabled Products' : 'Bulk Disabled Products',
        itemChanged: `${selectedIds.length} selected products`,
      });
      showToast(
        `${enabled ? 'Enabled' : 'Disabled'} ${selectedIds.length} selected products`,
        'success'
      );
      setSelectedIds([]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk update failed.', 'error');
    }
  };

  const handleQuickToggleEnabled = async (product: Product) => {
    if (!canEdit || togglingId) return;
    const nextEnabled = !product.enabled;
    setTogglingId(product.id);
    try {
      await updateProduct(product.id, { enabled: nextEnabled });
      await logAdminActivity({
        module: 'products',
        action: nextEnabled ? 'Enabled Product' : 'Disabled Product',
        itemChanged: `${product.name} (${product.sku})`,
      });
      showToast(
        `${product.name} is now ${nextEnabled ? 'visible' : 'hidden (Draft)'}`,
        'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update visibility.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDuplicate = async (product: Product) => {
    if (!canEdit) return;
    try {
      const copy = await duplicateProduct(product.id);
      await logAdminActivity({
        module: 'products',
        action: 'Duplicated Product',
        itemChanged: `${product.name} → ${copy.name}`,
      });
      showToast(`Duplicated "${product.name}"`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to duplicate product.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!canEdit || !deleteTarget) return;
    try {
      await deleteProduct(deleteTarget.id);
      await logAdminActivity({
        module: 'products',
        action: 'Deleted Product',
        itemChanged: `${deleteTarget.name} (${deleteTarget.sku})`,
      });
      showToast(`Deleted "${deleteTarget.name}"`, 'info');
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete product.', 'error');
    }
  };

  const handleExportProductsCsv = async () => {
    try {
      await exportProductsCsvFromApi();
      showToast('Exported products CSV from server', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV export failed.', 'error');
    }
  };

  if (editingMode.open) {
    return (
      <ProductFormPanel
        initialProduct={editingMode.product}
        sections={sections}
        categories={categories}
        existingProducts={products}
        canEdit={canEdit}
        onSaved={() => {
          setEditingMode({ open: false, product: null });
          if (searchParams.get('new') === '1') setSearchParams({}, { replace: true });
          void loadCatalog();
        }}
        onCancel={() => {
          setEditingMode({ open: false, product: null });
          if (searchParams.get('new') === '1') setSearchParams({}, { replace: true });
        }}
      />
    );
  }

  const showingFrom = filteredProducts.length === 0 ? 0 : startIndex + 1;
  const showingTo = Math.min(startIndex + pageSize, filteredProducts.length);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            All Products
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            {products.length} total products · Edits reflect on the storefront immediately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportProductsCsv()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-[var(--color-deep)] text-xs sm:text-sm font-semibold text-[var(--color-deep)] hover:bg-[var(--color-bg)] transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          {!canEdit && (
            <span className="px-3 py-1.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)]">
              View-Only Access
            </span>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => setEditingMode({ open: true, product: null })}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </button>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {loadError && (
        <div
          role="alert"
          className="rounded-2xl border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-xs sm:text-sm font-semibold text-[var(--color-accent)]">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void loadCatalog()}
            className="self-start sm:self-auto px-4 py-1.5 rounded-full bg-[var(--color-card)] border border-[var(--color-accent)] text-xs font-semibold text-[var(--color-accent)] hover:opacity-90 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filter & Bulk Action Toolbar */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--color-deep-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, SKU, code, collection…"
              aria-label="Search products"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by collection"
            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
          >
            <option value="all">All Collections</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Filter by status"
            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="out-of-stock">Out of Stock</option>
            <option value="low-stock">Low Stock (≤ 5)</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort products"
            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
          >
            <option value="newest">Sort: Newest</option>
            <option value="name-asc">Sort: Name A–Z</option>
            <option value="price-asc">Sort: Price Low–High</option>
            <option value="price-desc">Sort: Price High–Low</option>
            <option value="stock-asc">Sort: Lowest Stock</option>
            <option value="stock-desc">Sort: Highest Stock</option>
          </select>
        </div>

        {canEdit && selectedIds.length > 0 && (
          <div className="pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--color-deep)]">
              {selectedIds.length} {selectedIds.length === 1 ? 'product' : 'products'} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleBulkToggle(true)}
                className="px-3.5 py-1.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] font-bold cursor-pointer"
              >
                Bulk Enable
              </button>
              <button
                type="button"
                onClick={() => void handleBulkToggle(false)}
                className="px-3.5 py-1.5 rounded-full border border-[var(--color-deep)] text-[var(--color-deep)] font-semibold cursor-pointer"
              >
                Bulk Disable
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2 py-1 text-[var(--color-deep-muted)] hover:underline cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Products Table */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-[var(--color-deep-muted)]">Loading products…</p>
        ) : loadError && products.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="font-display text-2xl font-semibold text-[var(--color-accent)]">
              Unable to load products
            </p>
            <p className="text-xs text-[var(--color-deep-muted)] max-w-md mx-auto">
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              No products yet
            </p>
            <p className="text-xs text-[var(--color-deep-muted)]">
              Add your first product to display it on the storefront.
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={() => setEditingMode({ open: true, product: null })}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
            )}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              No matching products
            </p>
            <p className="text-xs text-[var(--color-deep-muted)]">
              Adjust your search or filter selections.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-4 py-2 rounded-full border border-[var(--color-deep)] text-xs font-semibold text-[var(--color-deep)] hover:bg-[var(--color-bg)] cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1060px] text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                    {canEdit && (
                      <th className="py-3 pl-4 pr-2 w-10">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAll}
                          aria-label="Select all products on this page"
                          className="w-4 h-4 accent-[var(--color-primary)]"
                        />
                      </th>
                    )}
                    <th className="py-3 px-3 font-semibold w-16">Image</th>
                    <th className="py-3 px-3 font-semibold">Name</th>
                    <th className="py-3 px-3 font-semibold">SKU</th>
                    <th className="py-3 px-3 font-semibold">Collection</th>
                    <th className="py-3 px-3 font-semibold">Section</th>
                    <th className="py-3 px-3 font-semibold text-right">Selling Price</th>
                    <th className="py-3 px-3 font-semibold text-right">MRP</th>
                    <th className="py-3 px-3 font-semibold">Total Stock</th>
                    <th className="py-3 px-3 font-semibold">Status</th>
                    <th className="py-3 px-3 font-semibold">Visibility</th>
                    <th className="py-3 px-4 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {paginatedProducts.map((product) => {
                    const totalStock = getTotalProductStock(product);
                    const minVariant =
                      product.variants.length > 0
                        ? Math.min(...product.variants.map((v) => Math.max(0, v.stock)))
                        : 0;
                    const thumb = product.colours[0]?.images[0] ?? '';
                    const status = getComputedProductStatus(product);
                    const collectionName = getCollectionName(product);
                    const sectionName = getSectionName(product);
                    const isToggling = togglingId === product.id;

                    const statusClasses =
                      status === 'Active'
                        ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                        : status === 'Out of Stock'
                        ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                        : 'bg-[var(--color-bg)] text-[var(--color-deep-muted)] border border-[var(--color-border)]';

                    return (
                      <tr key={product.id} className="hover:bg-[var(--color-bg)]/50">
                        {canEdit && (
                          <td className="py-3 pl-4 pr-2">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(product.id)}
                              onChange={() => toggleSelectOne(product.id)}
                              aria-label={`Select ${product.name}`}
                              className="w-4 h-4 accent-[var(--color-primary)]"
                            />
                          </td>
                        )}

                        {/* Image */}
                        <td className="py-3 px-3">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={product.name}
                              className="w-11 aspect-[3/4] rounded-lg object-cover bg-[var(--color-bg)] border border-[var(--color-border)] shrink-0"
                            />
                          ) : (
                            <div
                              aria-hidden="true"
                              className="w-11 aspect-[3/4] rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] flex items-center justify-center text-[10px] text-[var(--color-deep-muted)]"
                            >
                              No img
                            </div>
                          )}
                        </td>

                        {/* Name */}
                        <td className="py-3 px-3">
                          <div className="min-w-0 max-w-[220px]">
                            <p className="font-semibold text-[var(--color-deep)] truncate">
                              {product.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              {product.productCode && (
                                <span className="px-1.5 py-0.5 rounded bg-[var(--color-bg)] text-[10px] font-medium text-[var(--color-deep-muted)]">
                                  Code: {product.productCode}
                                </span>
                              )}
                              {product.subcategory && (
                                <span className="text-[11px] text-[var(--color-deep-muted)] truncate">
                                  {product.subcategory}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* SKU */}
                        <td className="py-3 px-3 text-xs font-medium text-[var(--color-deep)] whitespace-nowrap">
                          {product.sku}
                        </td>

                        {/* Collection */}
                        <td className="py-3 px-3 text-xs text-[var(--color-deep)] whitespace-nowrap">
                          {collectionName}
                        </td>

                        {/* Section */}
                        <td className="py-3 px-3 text-xs text-[var(--color-deep-muted)] whitespace-nowrap">
                          {sectionName}
                        </td>

                        {/* Selling Price */}
                        <td className="py-3 px-3 text-right font-bold text-[var(--color-accent)] whitespace-nowrap">
                          {currency}
                          {product.sellingPrice.toLocaleString('en-IN')}
                        </td>

                        {/* MRP */}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <p
                            className={`text-xs ${
                              product.originalPrice > product.sellingPrice
                                ? 'line-through text-[var(--color-deep-muted)]'
                                : 'text-[var(--color-deep)]'
                            }`}
                          >
                            {currency}
                            {product.originalPrice.toLocaleString('en-IN')}
                          </p>
                          {product.originalPrice > product.sellingPrice && (
                            <p className="text-[10px] font-semibold text-[var(--color-accent)]">
                              {product.discountPercent}% off
                            </p>
                          )}
                        </td>

                        {/* Total Stock */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              totalStock <= 0
                                ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                                : minVariant <= 5
                                ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                                : 'bg-[var(--color-bg)] text-[var(--color-deep)]'
                            }`}
                          >
                            {totalStock} units
                          </span>
                        </td>

                        {/* Status (computed) */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-semibold ${statusClasses}`}
                          >
                            {status}
                          </span>
                        </td>

                        {/* Visibility Toggle */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={product.enabled}
                            aria-label={`Toggle visibility for ${product.name}`}
                            disabled={!canEdit || isToggling}
                            onClick={() => void handleQuickToggleEnabled(product)}
                            className={`inline-flex items-center gap-2 text-[11px] font-semibold ${
                              canEdit && !isToggling
                                ? 'cursor-pointer'
                                : 'cursor-not-allowed opacity-70'
                            }`}
                          >
                            <span
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                                product.enabled
                                  ? 'bg-[var(--color-primary)] border-[var(--color-primary)]'
                                  : 'bg-[var(--color-bg)] border-[var(--color-border)]'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 rounded-full bg-[var(--color-card)] shadow transition-transform ${
                                  product.enabled ? 'translate-x-4' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                            <span className="text-[var(--color-deep)]">
                              {product.enabled ? 'Visible' : 'Hidden'}
                            </span>
                          </button>
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingMode({ open: true, product })}
                              title={canEdit ? 'Edit product' : 'View product'}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] hover:border-[var(--color-primary)] cursor-pointer"
                            >
                              {canEdit ? (
                                <>
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View</span>
                                </>
                              )}
                            </button>

                            {canEdit && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleDuplicate(product)}
                                  title="Duplicate product"
                                  aria-label={`Duplicate ${product.name}`}
                                  className="p-1.5 rounded-full border border-[var(--color-border)] text-[var(--color-deep)] hover:border-[var(--color-primary)] cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(product)}
                                  title="Delete product"
                                  aria-label={`Delete ${product.name}`}
                                  className="p-1.5 rounded-full border border-[var(--color-border)] text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-[var(--color-border)] bg-[var(--color-bg)]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-[var(--color-deep-muted)]">
                <span>
                  Showing <strong className="text-[var(--color-deep)]">{showingFrom}–{showingTo}</strong> of{' '}
                  <strong className="text-[var(--color-deep)]">{filteredProducts.length}</strong>
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>Per page</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    aria-label="Products per page"
                    className="px-2 py-1 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                  >
                    {PAGE_SIZE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-deep)] font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:border-[var(--color-primary)] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                {pageNumbers.map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="px-1.5 text-[var(--color-deep-muted)]"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPage(item)}
                      aria-current={item === currentPage ? 'page' : undefined}
                      className={`min-w-[30px] h-[30px] px-2 rounded-full text-xs font-semibold cursor-pointer ${
                        item === currentPage
                          ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                          : 'border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-deep)] hover:border-[var(--color-primary)]'
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-deep)] font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:border-[var(--color-primary)] cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Product"
        message={`Are you sure you want to delete "${deleteTarget?.name ?? ''}" (${deleteTarget?.sku ?? ''})? It will be removed from the storefront immediately.`}
        confirmLabel="Delete Product"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
