import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Minus, Plus, Save, Search } from 'lucide-react';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import { SIZE_DISPLAY_LABELS } from '@/data/products';
import {
  canEditModule,
  exportInventoryCsvFromApi,
  getCategories,
  getInventoryProducts,
  logAdminActivity,
  STORE_UPDATED_EVENT,
  updateVariantStock,
} from '@/services';
import type { Category, Product, ProductSize } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

type StockFilter = 'all' | 'low' | 'oos' | 'healthy';

interface VariantRow {
  productId: string;
  productName: string;
  productSku: string;
  categoryId: string;
  categoryName: string;
  image: string;
  variantSku: string;
  colour: string;
  colourHex: string;
  size: ProductSize;
  sizeLabel: string;
  stock: number;
}

export const AdminInventoryPage: React.FC = () => {
  usePageMeta('Admin — Inventory', 'Variant-level stock management, low-stock alerts, and CSV export.');
  const { adminUser } = useAdminAuth();
  const { showToast } = useStore();
  const canEdit = canEditModule(adminUser, 'inventory');

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [draftStocks, setDraftStocks] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [prodsRes, catsRes] = await Promise.allSettled([
        getInventoryProducts(),
        getCategories(true),
      ]);
      const errors: string[] = [];
      if (prodsRes.status === 'fulfilled') {
        setProducts(prodsRes.value);
      } else {
        setProducts([]);
        errors.push(
          `Inventory: ${prodsRes.reason instanceof Error ? prodsRes.reason.message : 'Failed to load inventory.'}`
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
      if (errors.length > 0) {
        setLoadError(errors.join(' | '));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const onUpdate = () => void loadData();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadData]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.name);
    return map;
  }, [categories]);

  const allRows: VariantRow[] = useMemo(() => {
    const rows: VariantRow[] = [];
    for (const p of products) {
      const catName = categoryMap.get(p.categoryId) ?? 'Category';
      for (const v of p.variants) {
        if (!p.sizes.includes(v.size)) continue;
        const colObj = p.colours.find((c) => c.name === v.colour);
        rows.push({
          productId: p.id,
          productName: p.name,
          productSku: p.sku,
          categoryId: p.categoryId,
          categoryName: catName,
          image: colObj?.images[0] ?? p.colours[0]?.images[0] ?? '',
          variantSku: v.sku,
          colour: v.colour,
          colourHex: colObj?.hex ?? '',
          size: v.size,
          sizeLabel: p.sizeLabels?.[v.size] || SIZE_DISPLAY_LABELS[v.size],
          stock: Math.max(0, v.stock),
        });
      }
    }
    return rows;
  }, [products, categoryMap]);

  const filteredRows = useMemo(() => {
    let list = [...allRows];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.productName.toLowerCase().includes(q) ||
          r.productSku.toLowerCase().includes(q) ||
          r.variantSku.toLowerCase().includes(q) ||
          r.colour.toLowerCase().includes(q)
      );
    }
    if (categoryFilter !== 'all') {
      list = list.filter((r) => r.categoryId === categoryFilter);
    }
    if (stockFilter === 'low') {
      list = list.filter((r) => r.stock <= 5);
    } else if (stockFilter === 'oos') {
      list = list.filter((r) => r.stock <= 0);
    } else if (stockFilter === 'healthy') {
      list = list.filter((r) => r.stock > 5);
    }
    return list;
  }, [allRows, search, categoryFilter, stockFilter]);

  const summary = useMemo(() => {
    const totalVariants = allRows.length;
    const totalUnits = allRows.reduce((s, r) => s + r.stock, 0);
    const lowCount = allRows.filter((r) => r.stock > 0 && r.stock <= 5).length;
    const oosCount = allRows.filter((r) => r.stock <= 0).length;
    return { totalVariants, totalUnits, lowCount, oosCount };
  }, [allRows]);

  const getRowStockValue = (row: VariantRow) =>
    draftStocks[row.variantSku] !== undefined ? draftStocks[row.variantSku] : row.stock;

  const handleSaveStock = async (row: VariantRow, nextStock: number) => {
    if (!canEdit) return;
    const safeStock = Math.max(0, Math.floor(nextStock));
    try {
      await updateVariantStock(row.productId, row.variantSku, safeStock);
      await logAdminActivity({
        module: 'inventory',
        action: 'Updated Variant Stock',
        itemChanged: `${row.productName} (${row.colour} / ${row.size}) → ${safeStock}`,
      });
      setDraftStocks((prev) => {
        const next = { ...prev };
        delete next[row.variantSku];
        return next;
      });
      showToast(
        `Updated ${row.variantSku} stock to ${safeStock}`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update stock.', 'error');
    }
  };

  const handleExportCsv = async () => {
    try {
      await exportInventoryCsvFromApi({
        search: search.trim() || undefined,
        categoryId: categoryFilter !== 'all' ? categoryFilter : undefined,
        stockFilter: stockFilter !== 'all' ? stockFilter : undefined,
      });
      await logAdminActivity({
        module: 'inventory',
        action: 'Exported Inventory Report CSV',
        itemChanged: `${filteredRows.length} variants exported`,
      });
      showToast(`Exported ${filteredRows.length} variants to CSV`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV export failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Inventory
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Inline variant stock management across every size × colour combination.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!canEdit && (
            <span className="px-3 py-1.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)]">
              View-Only Access
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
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
            onClick={() => void loadData()}
            className="self-start sm:self-auto px-4 py-1.5 rounded-full bg-[var(--color-card)] border border-[var(--color-accent)] text-xs font-semibold text-[var(--color-accent)] hover:opacity-90 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Total Variants', value: summary.totalVariants, accent: false },
          { label: 'Total Units in Stock', value: summary.totalUnits, accent: false },
          { label: 'Low Stock (1–5)', value: summary.lowCount, accent: true },
          { label: 'Out of Stock (0)', value: summary.oosCount, accent: true },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4"
          >
            <p className="text-xs font-semibold text-[var(--color-deep-muted)]">{card.label}</p>
            <p
              className={`text-2xl font-bold mt-1 ${
                card.accent ? 'text-[var(--color-accent)]' : 'text-[var(--color-deep)]'
              }`}
            >
              {card.value.toLocaleString('en-IN')}
            </p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--color-deep-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product, SKU, colour…"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm focus:outline-none focus:border-[var(--color-primary)]"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter inventory by category"
          className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        <select
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value as StockFilter)}
          aria-label="Filter by stock level"
          className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
        >
          <option value="all">All Stock Levels</option>
          <option value="low">Low Stock (≤ 5, incl. 0)</option>
          <option value="oos">Out of Stock (0)</option>
          <option value="healthy">In Stock (&gt; 5)</option>
        </select>
      </div>

      {/* Inventory Table */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-[var(--color-deep-muted)]">Loading inventory…</p>
        ) : filteredRows.length === 0 ? (
          <p className="p-8 text-center text-sm text-[var(--color-deep-muted)]">
            No variants match your current filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Product</th>
                  <th className="py-3 px-3 font-semibold">Variant SKU</th>
                  <th className="py-3 px-3 font-semibold">Colour</th>
                  <th className="py-3 px-3 font-semibold">Size</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 text-right font-semibold">Stock Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredRows.map((row) => {
                  const val = getRowStockValue(row);
                  const isDirty = draftStocks[row.variantSku] !== undefined && val !== row.stock;

                  return (
                    <tr key={row.variantSku} className="hover:bg-[var(--color-bg)]/45">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={row.image}
                            alt={row.productName}
                            className="w-9 aspect-[3/4] rounded-md object-cover border border-[var(--color-border)] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--color-deep)] truncate max-w-[200px]">
                              {row.productName}
                            </p>
                            <p className="text-[11px] text-[var(--color-deep-muted)]">
                              {row.categoryName}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-xs font-medium text-[var(--color-deep)] whitespace-nowrap">
                        {row.variantSku}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                          {row.colourHex && (
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-[var(--color-deep)]/25"
                              style={{ backgroundColor: row.colourHex }}
                            />
                          )}
                          <span>{row.colour}</span>
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-xs font-semibold whitespace-nowrap">
                        {row.sizeLabel}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            row.stock <= 0
                              ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                              : row.stock <= 5
                              ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                              : 'bg-[var(--color-bg)] text-[var(--color-deep)]'
                          }`}
                        >
                          {row.stock <= 0
                            ? 'Out of Stock'
                            : row.stock <= 5
                            ? 'Low Stock'
                            : 'In Stock'}
                        </span>
                      </td>

                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {canEdit ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={val <= 0}
                              onClick={() => void handleSaveStock(row, val - 1)}
                              aria-label={`Decrease stock for ${row.variantSku}`}
                              className="p-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] disabled:opacity-40 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>

                            <input
                              type="number"
                              min={0}
                              value={val}
                              onChange={(e) => {
                                const parsed = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                setDraftStocks((prev) => ({ ...prev, [row.variantSku]: parsed }));
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  void handleSaveStock(row, val);
                                }
                              }}
                              aria-label={`Stock for ${row.variantSku}`}
                              className="w-14 px-2 py-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] text-center text-xs font-bold"
                            />

                            <button
                              type="button"
                              onClick={() => void handleSaveStock(row, val + 1)}
                              aria-label={`Increase stock for ${row.variantSku}`}
                              className="p-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>

                            {isDirty && (
                              <button
                                type="button"
                                onClick={() => void handleSaveStock(row, val)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-[11px] font-bold cursor-pointer"
                              >
                                <Save className="w-3 h-3" />
                                <span>Save</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="font-bold text-[var(--color-deep)]">{row.stock}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
