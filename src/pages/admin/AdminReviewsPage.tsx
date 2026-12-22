import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Search, Star, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';
import {
  canEditModule,
  deleteProductReview,
  getProducts,
  logAdminActivity,
  STORE_UPDATED_EVENT,
  updateProductReviewStatus,
} from '@/services';
import type { Product, ProductReview } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

interface FlatReviewRow {
  product: Product;
  review: ProductReview;
}

export const AdminReviewsPage: React.FC = () => {
  usePageMeta('Admin — Reviews', 'Moderate customer reviews and recalculate storefront product ratings.');
  const { adminUser } = useAdminAuth();
  const { showToast } = useStore();
  const canEdit = canEditModule(adminUser, 'reviews');

  const [products, setProducts] = useState<Product[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<FlatReviewRow | null>(null);

  const loadData = useCallback(async () => {
    try {
      const prods = await getProducts({ includeDisabled: true });
      setProducts(prods);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load reviews.', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
    const onUpdate = () => void loadData();
    window.addEventListener(STORE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, onUpdate);
  }, [loadData]);

  const allReviews: FlatReviewRow[] = useMemo(() => {
    const rows: FlatReviewRow[] = [];
    for (const p of products) {
      for (const r of p.reviews ?? []) {
        rows.push({ product: p, review: r });
      }
    }
    rows.sort(
      (a, b) => new Date(b.review.date).getTime() - new Date(a.review.date).getTime()
    );
    return rows;
  }, [products]);

  const counts = useMemo(
    () => ({
      all: allReviews.length,
      pending: allReviews.filter((x) => x.review.status === 'pending').length,
      approved: allReviews.filter((x) => x.review.status === 'approved').length,
      rejected: allReviews.filter((x) => x.review.status === 'rejected').length,
    }),
    [allReviews]
  );

  const filtered = useMemo(() => {
    let list = allReviews;
    if (statusFilter !== 'all') {
      list = list.filter((x) => x.review.status === statusFilter);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (x) =>
          x.product.name.toLowerCase().includes(q) ||
          x.review.author.toLowerCase().includes(q) ||
          x.review.title.toLowerCase().includes(q) ||
          x.review.comment.toLowerCase().includes(q)
      );
    }
    return list;
  }, [allReviews, statusFilter, search]);

  const handleStatusChange = async (
    row: FlatReviewRow,
    status: 'approved' | 'rejected'
  ) => {
    if (!canEdit) return;
    await updateProductReviewStatus(row.product.id, row.review.id, status);
    await logAdminActivity({
      module: 'reviews',
      action: status === 'approved' ? 'Approved Review' : 'Rejected Review',
      itemChanged: `${row.product.name} — "${row.review.title}" by ${row.review.author}`,
    });
    showToast(
      `Review ${status}. Product average rating updated.`,
      status === 'approved' ? 'success' : 'info'
    );
  };

  const handleConfirmDelete = async () => {
    if (!canEdit || !deleteTarget) return;
    await deleteProductReview(deleteTarget.product.id, deleteTarget.review.id);
    await logAdminActivity({
      module: 'reviews',
      action: 'Deleted Review',
      itemChanged: `${deleteTarget.product.name} — "${deleteTarget.review.title}"`,
    });
    showToast('Review deleted and rating recalculated', 'info');
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Reviews Moderation
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-1">
            Only approved reviews display on storefront product pages and count toward average
            ratings.
          </p>
        </div>

        {!canEdit && (
          <span className="px-3 py-1.5 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)] self-start sm:self-auto">
            View-Only Access
          </span>
        )}
      </div>

      {/* Filters */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'pending', label: `Pending (${counts.pending})` },
              { id: 'approved', label: `Approved (${counts.approved})` },
              { id: 'rejected', label: `Rejected (${counts.rejected})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusFilter(t.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                statusFilter === t.id
                  ? 'bg-[var(--color-primary)] text-[var(--color-card)] font-bold'
                  : 'bg-[var(--color-bg)] text-[var(--color-deep)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-[var(--color-deep-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product, author, text…"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs sm:text-sm"
          />
        </div>
      </div>

      {/* Reviews List */}
      <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-[var(--color-deep-muted)]">
            No reviews match the selected filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--color-bg)] border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-deep-muted)]">
                  <th className="py-3 px-4 font-semibold">Product</th>
                  <th className="py-3 px-3 font-semibold">Rating</th>
                  <th className="py-3 px-3 font-semibold">Review</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  {canEdit && <th className="py-3 px-4 text-right font-semibold">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filtered.map((row) => (
                  <tr key={row.review.id} className="hover:bg-[var(--color-bg)]/45">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={row.product.colours[0]?.images[0] ?? ''}
                          alt={row.product.name}
                          className="w-9 aspect-[3/4] rounded-md object-cover border border-[var(--color-border)] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--color-deep)] truncate max-w-[180px]">
                            {row.product.name}
                          </p>
                          <p className="text-[11px] text-[var(--color-deep-muted)]">
                            Avg: {row.product.ratingAvg.toFixed(1)} ★
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-0.5 text-[var(--color-gold)]">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= row.review.rating ? 'fill-current' : 'opacity-25'
                            }`}
                          />
                        ))}
                      </div>
                    </td>

                    <td className="py-3 px-3 max-w-md">
                      <p className="font-semibold text-[var(--color-deep)]">{row.review.title}</p>
                      <p className="text-xs text-[var(--color-deep-muted)] line-clamp-2">
                        {row.review.comment}
                      </p>
                      <p className="text-[11px] text-[var(--color-deep-muted)] mt-0.5">
                        By {row.review.author} · {row.review.date}
                      </p>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                          row.review.status === 'approved'
                            ? 'bg-[var(--color-primary-soft)] text-[var(--color-deep)]'
                            : row.review.status === 'rejected'
                            ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                            : 'bg-[var(--color-bg)] text-[var(--color-deep)] border border-[var(--color-border)]'
                        }`}
                      >
                        {row.review.status}
                      </span>
                    </td>

                    {canEdit && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {row.review.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => void handleStatusChange(row, 'approved')}
                              title="Approve review"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-[11px] font-bold cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Approve</span>
                            </button>
                          )}
                          {row.review.status !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => void handleStatusChange(row, 'rejected')}
                              title="Reject review"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--color-accent)] text-[var(--color-accent)] text-[11px] font-bold cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                              <span>Reject</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(row)}
                            aria-label="Delete review"
                            className="p-1.5 rounded-full border border-[var(--color-border)] text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Review"
        message={`Permanently delete "${deleteTarget?.review.title ?? ''}" from ${deleteTarget?.product.name ?? ''}?`}
        confirmLabel="Delete Review"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
