import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
  getTotalProductStock,
  logAdminActivity,
  STORE_UPDATED_EVENT,
  updateProduct,
} from '@/services';
import type { Category, Product } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

type StatusFilter = 'all' | 'enabled' | 'disabled' | 'out-of-stock' | 'low-stock';
type SortOption = 'newest' | 'name-asc' | 'price-asc' | 'price-desc' | 'stock-asc';

export const AdminProductsPage: React.FC = () => {
  usePageMeta('Admin — Products', 'Manage store products, pricing, colours, sizes, and photos.');
  const { adminUser } = useAdminAuth();
  const { settings, showToast } = useStore();
  const currency = settings?.currencySymbol ?? '₹';
  const canEdit = canEditModule(adminUser, 'products');

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingMode, setEditingMode] = useState<{ open: boolean; product: Product | null }>({
    open: false,
    product: null,
  });
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const loadCatalog = useCallback(async () => {
    const [prods, cats] = await Promise.all([
      getProducts({ includeDisabled: true }),
      getCategories(true),
    ]);
    setProducts(prods);
    setCategories(cats);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadCatalog();
    const onUpdate = () => void loadCatalog();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadCatalog]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.name);
    return map;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    let list = [...products];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.fabric.toLowerCase().includes(q) ||
          p.subcategory.toLowerCase().includes(q)
      );
    }

    if (categoryFilter !== 'all') {
      list = list.filter((p) => p.categoryId === categoryFilter);
    }

    if (statusFilter === 'enabled') {
      list = list.filter((p) => p.enabled);
    } else if (statusFilter === 'disabled') {
      list = list.filter((p) => !p.enabled);
    } else if (statusFilter === 'out-of-stock') {
      list = list.filter((p) => getTotalProductStock(p) <= 0);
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
        case 'newest':
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

    return list;
  }, [products, search, categoryFilter, statusFilter, sortBy]);

  const allVisibleSelected =
    filteredProducts.length > 0 &&
    filteredProducts.every((p) => selectedIds.includes(p.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredProducts.map((p) => p.id));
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
    if (!canEdit) return;
    const nextEnabled = !product.enabled;
    try {
      await updateProduct(product.id, { enabled: nextEnabled });
      await logAdminActivity({
        module: 'products',
        action: nextEnabled ? 'Enabled Product' : 'Disabled Product',
        itemChanged: `${product.name} (${product.sku})`,
      });
      showToast(
        `${product.name} is now ${nextEnabled ? 'enabled' : 'disabled'}`,
        'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update status.', 'error');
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
        categories={categories}
        existingProducts={products}
        canEdit={canEdit}
        onSaved={() => {
          setEditingMode({ open: false, product: null });
          void loadCatalog();
        }}
        onCancel={() => setEditingMode({ open: false, product: null })}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Products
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

      {/* Filter & Bulk Action Toolbar */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--color-deep-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, SKU, fabric…"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm focus:outline-none focus:border-[var(--color-primary)]"
          >
            <option value="all">All Categories</option>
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
            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm focus:outline-none focus:border-[var(--color-primary)]"
          >
            <option value="all">All Statuses</option>
            <option value="enabled">Enabled Only</option>
            <option value="disabled">Disabled Only</option>
            <option value="out-of-stock">Out of Stock (0)</option>
            <option value="low-stock">Has Low-Stock Variants (≤ 5)</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort products"
            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm focus:outline-none focus:border-[var(--color-primary)]"
          >
            <option value="newest">Sort: Newest</option>
            <option value="name-asc">Sort: Name A–Z</option>
            <option value="price-asc">Sort: Price Low–High</option>
            <option value="price-desc">Sort: Price High–Low</option>
            <option value="stock-asc">Sort: Lowest Stock</option>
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
        ) : filteredProducts.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              No matching products
            </p>
            <p className="text-xs text-[var(--color-deep-muted)]">
              Adjust your search or filter selections.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                  {canEdit && (
                    <th className="py-3 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all visible products"
                        className="w-4 h-4 accent-[var(--color-primary)]"
                      />
                    </th>
                  )}
                  <th className="py-3 px-3 font-semibold">Product</th>
                  <th className="py-3 px-3 font-semibold">SKU</th>
                  <th className="py-3 px-3 font-semibold">Price</th>
                  <th className="py-3 px-3 font-semibold">Stock</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredProducts.map((product) => {
                  const totalStock = getTotalProductStock(product);
                  const minVariant = Math.min(
                    ...product.variants.map((v) => Math.max(0, v.stock))
                  );
                  const thumb = product.colours[0]?.images[0] ?? '';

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

                      <td className="py-3 px-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={thumb}
                            alt={product.name}
                            className="w-11 aspect-[3/4] rounded-lg object-cover bg-[var(--color-bg)] border border-[var(--color-border)] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--color-deep)] truncate max-w-[220px]">
                              {product.name}
                            </p>
                            <p className="text-[11px] text-[var(--color-deep-muted)]">
                              {categoryNameMap.get(product.categoryId) ?? 'Category'} ·{' '}
                              {product.subcategory}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-xs font-medium text-[var(--color-deep)] whitespace-nowrap">
                        {product.sku}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-bold text-[var(--color-accent)]">
                          {currency}
                          {product.sellingPrice.toLocaleString('en-IN')}
                        </p>
                        {product.originalPrice > product.sellingPrice && (
                          <p className="text-[11px] text-[var(--color-deep-muted)]">
                            <span className="line-through">
                              {currency}
                              {product.originalPrice.toLocaleString('en-IN')}
                            </span>{' '}
                            · {product.discountPercent}% OFF
                          </p>
                        )}
                      </td>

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
                          {totalStock <= 0 ? 'Out of Stock (0)' : `${totalStock} units`}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => void handleQuickToggleEnabled(product)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                            canEdit ? 'cursor-pointer' : 'cursor-default'
                          } ${
                            product.enabled
                              ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                              : 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                          }`}
                        >
                          {product.enabled ? 'Enabled' : 'Disabled'}
                        </button>
                      </td>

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
